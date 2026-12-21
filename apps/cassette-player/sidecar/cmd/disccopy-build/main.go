// disccopy-build makes Cassette's own copy of MusicBrainz's CD fingerprints (board
// card #1891) from the tables of MusicBrainz's core dump (mbdump.tar.bz2, CC0).
//
// It reads only these tables, unpacked from the dump into one folder:
//
//	cdtoc medium_cdtoc medium release release_group release_country
//	release_unknown_country track recording artist_credit
//
// and writes disccopy.ShardCount gzip'd JSON files plus a stamp. Reads files and
// writes files: no network, no database.
//
// Usage (from apps/cassette-player/sidecar):
//
//	tar -xjf mbdump.tar.bz2 -C <dir> mbdump/cdtoc mbdump/medium_cdtoc ...   # see unpackTables
//	go run ./cmd/disccopy-build --tables <dir>/mbdump --copy 20261216-002810 --out <dir>/copy
package main

import (
	"bufio"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/cassette/player-sidecar/disccopy"
)

// columns is how many columns each table has in dump schema 31 (MusicBrainz's
// admin/sql/CreateTables.sql). A table with another count stops the run: a column
// moved and every index below would read the wrong field.
var columns = map[string]int{
	"cdtoc":                   7,
	"medium_cdtoc":            5,
	"medium":                  9,
	"release":                 14,
	"release_group":           8,
	"release_country":         5,
	"release_unknown_country": 4,
	"track":                   12,
	"recording":               9,
	"artist_credit":           7,
}

var tablesDir string

func main() {
	flag.StringVar(&tablesDir, "tables", "", "folder holding the unpacked dump tables (…/mbdump)")
	copyName := flag.String("copy", "", "the dump's name, e.g. 20261216-002810")
	out := flag.String("out", "", "folder to write the copy into")
	flag.Parse()
	if tablesDir == "" || *copyName == "" || *out == "" {
		flag.Usage()
		os.Exit(2)
	}
	start := time.Now()
	// Keep the heap near what's live: the build holds millions of small records.
	debug.SetGCPercent(40)
	b := newBuild()
	b.run()
	stats, err := b.write(*out, *copyName)
	if err != nil {
		log.Fatal(err)
	}
	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	stats["seconds"] = int(time.Since(start).Seconds())
	stats["peak_heap_mb"] = int(ms.HeapSys >> 20)
	j, _ := json.MarshalIndent(stats, "", "  ")
	fmt.Println(string(j))
}

// ── reading the dump's COPY text files ───────────────────────────────────────

// eachRow calls fn with the fields of every row of a table, checking the column count.
func eachRow(table string, fn func(f []string)) {
	path := filepath.Join(tablesDir, table)
	file, err := os.Open(path)
	if err != nil {
		log.Fatalf("%s: %v", table, err)
	}
	defer file.Close()
	sc := bufio.NewScanner(file)
	sc.Buffer(make([]byte, 1<<20), 64<<20)
	want := columns[table]
	n := 0
	t0 := time.Now()
	for sc.Scan() {
		f := strings.Split(sc.Text(), "\t")
		if len(f) != want {
			log.Fatalf("%s row %d has %d columns, expected %d (did the dump's schema change?)", table, n+1, len(f), want)
		}
		fn(f)
		n++
	}
	if err := sc.Err(); err != nil {
		log.Fatalf("%s: %v", table, err)
	}
	log.Printf("read %-24s %10d rows in %s", table, n, time.Since(t0).Round(time.Second))
}

// text undoes Postgres COPY escaping; "\N" (null) becomes "". The result is its own
// copy: a field sliced from a row would keep the whole row alive (millions of tracks).
func text(s string) string {
	if s == `\N` {
		return ""
	}
	if !strings.Contains(s, `\`) {
		return strings.Clone(s)
	}
	var sb strings.Builder
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c != '\\' || i+1 == len(s) {
			sb.WriteByte(c)
			continue
		}
		i++
		switch s[i] {
		case 't':
			sb.WriteByte('\t')
		case 'n':
			sb.WriteByte('\n')
		case 'r':
			sb.WriteByte('\r')
		case 'b':
			sb.WriteByte('\b')
		case 'f':
			sb.WriteByte('\f')
		case 'v':
			sb.WriteByte('\v')
		default:
			sb.WriteByte(s[i])
		}
	}
	return sb.String()
}

func num(s string) int32 {
	if s == `\N` || s == "" {
		return 0
	}
	v, err := strconv.ParseInt(s, 10, 32)
	if err != nil {
		log.Fatalf("not a number: %q", s)
	}
	return int32(v)
}

// uuidBytes packs a dashed UUID into 16 bytes (memory: millions of recordings).
func uuidBytes(s string) (u [16]byte) {
	h := strings.ReplaceAll(s, "-", "")
	if _, err := hex.Decode(u[:], []byte(h)); err != nil || len(h) != 32 {
		log.Fatalf("not a UUID: %q", s)
	}
	return u
}

func uuidString(u [16]byte) string {
	h := hex.EncodeToString(u[:])
	return h[0:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:32]
}

// ── the build ────────────────────────────────────────────────────────────────

type mediumInfo struct {
	release  int32
	position int32
	name     string
	tracks   []trackInfo
}

type trackInfo struct {
	position     int32
	name         string
	recording    int32
	artistCredit int32
	length       int32
}

type releaseInfo struct {
	gid          string
	name         string
	artistCredit int32
	group        int32
	media        int32 // every medium of the release, not only the ones with disc IDs
	date         string
	dateKey      int64
}

type recordingInfo struct {
	gid    [16]byte
	length int32
}

type build struct {
	discIDs      []string          // cdtoc index -> disc ID
	cdtocIndex   map[int32]int32   // cdtoc id -> index
	mediumDiscs  map[int32][]int32 // medium id -> cdtoc indexes
	media        map[int32]*mediumInfo
	releases     map[int32]*releaseInfo
	groups       map[int32]string
	recordings   map[int32]recordingInfo
	credits      map[int32]string
	creditWanted map[int32]bool
}

func newBuild() *build {
	return &build{
		cdtocIndex:   map[int32]int32{},
		mediumDiscs:  map[int32][]int32{},
		media:        map[int32]*mediumInfo{},
		releases:     map[int32]*releaseInfo{},
		groups:       map[int32]string{},
		recordings:   map[int32]recordingInfo{},
		credits:      map[int32]string{},
		creditWanted: map[int32]bool{},
	}
}

func (b *build) run() {
	eachRow("cdtoc", func(f []string) {
		b.cdtocIndex[num(f[0])] = int32(len(b.discIDs))
		b.discIDs = append(b.discIDs, strings.Clone(f[1]))
	})
	eachRow("medium_cdtoc", func(f []string) {
		idx, ok := b.cdtocIndex[num(f[2])]
		if !ok {
			return
		}
		m := num(f[1])
		b.mediumDiscs[m] = append(b.mediumDiscs[m], idx)
	})
	// Media: keep the ones carrying a disc ID; count every medium per release.
	mediaPerRelease := map[int32]int32{}
	eachRow("medium", func(f []string) {
		rel := num(f[1])
		mediaPerRelease[rel]++
		id := num(f[0])
		if _, ok := b.mediumDiscs[id]; ok {
			b.media[id] = &mediumInfo{release: rel, position: num(f[2]), name: text(f[4])}
			if b.releases[rel] == nil {
				b.releases[rel] = &releaseInfo{}
			}
		}
	})
	for id, r := range b.releases {
		r.media = mediaPerRelease[id]
	}
	mediaPerRelease = nil
	eachRow("release", func(f []string) {
		r := b.releases[num(f[0])]
		if r == nil {
			return
		}
		r.gid, r.name, r.artistCredit, r.group = strings.Clone(f[1]), text(f[2]), num(f[3]), num(f[4])
		b.creditWanted[r.artistCredit] = true
		b.groups[r.group] = ""
	})
	eachRow("release_group", func(f []string) {
		id := num(f[0])
		if _, ok := b.groups[id]; ok {
			b.groups[id] = strings.Clone(f[1])
		}
	})
	dated := func(rel, y, m, d string) {
		r := b.releases[num(rel)]
		if r == nil || y == `\N` {
			return
		}
		date, key := releaseDate(num(y), num(m), num(d))
		if r.date == "" || key < r.dateKey {
			r.date, r.dateKey = date, key
		}
	}
	eachRow("release_country", func(f []string) { dated(f[0], f[2], f[3], f[4]) })
	eachRow("release_unknown_country", func(f []string) { dated(f[0], f[1], f[2], f[3]) })
	// Tracks of the kept media. Pregap (position 0) and data tracks are left out, as
	// the web service leaves them out of a medium's "tracks".
	eachRow("track", func(f []string) {
		m := b.media[num(f[3])]
		if m == nil || f[11] == "t" {
			return
		}
		pos := num(f[4])
		if pos <= 0 {
			return
		}
		rec, ac := num(f[2]), num(f[7])
		m.tracks = append(m.tracks, trackInfo{position: pos, name: text(f[6]), recording: rec, artistCredit: ac, length: num(f[8])})
		b.recordings[rec] = recordingInfo{}
		b.creditWanted[ac] = true
	})
	eachRow("recording", func(f []string) {
		id := num(f[0])
		if _, ok := b.recordings[id]; ok {
			b.recordings[id] = recordingInfo{gid: uuidBytes(f[1]), length: num(f[4])}
		}
	})
	eachRow("artist_credit", func(f []string) {
		id := num(f[0])
		if b.creditWanted[id] {
			b.credits[id] = text(f[1])
		}
	})
	b.creditWanted = nil
}

// releaseDate formats MusicBrainz's partial date the way the web service does and
// gives a sort key that puts the earliest first (an unknown month or day sorts last
// within its year, so "1999-04-12" beats "1999").
func releaseDate(y, m, d int32) (string, int64) {
	key := int64(y)*10000 + 1300*boolInt(m == 0) + int64(m)*100 + 32*boolInt(d == 0) + int64(d)
	switch {
	case m == 0:
		return fmt.Sprintf("%04d", y), key
	case d == 0:
		return fmt.Sprintf("%04d-%02d", y, m), key
	default:
		return fmt.Sprintf("%04d-%02d-%02d", y, m, d), key
	}
}

func boolInt(b bool) int64 {
	if b {
		return 1
	}
	return 0
}

// releaseFor turns one kept medium into the format's Release.
func (b *build) releaseFor(m *mediumInfo) (disccopy.Release, bool) {
	r := b.releases[m.release]
	if r == nil || r.gid == "" || len(m.tracks) == 0 {
		return disccopy.Release{}, false
	}
	sort.Slice(m.tracks, func(i, j int) bool { return m.tracks[i].position < m.tracks[j].position })
	artist := b.credits[r.artistCredit]
	out := disccopy.Release{
		Release:      r.gid,
		ReleaseGroup: b.groups[r.group],
		Title:        r.name,
		Artist:       artist,
		Date:         r.date,
		MediumPos:    int(m.position),
		MediumCount:  int(r.media),
		MediumTitle:  m.name,
	}
	for _, t := range m.tracks {
		rec := b.recordings[t.recording]
		length := t.length
		if length == 0 {
			length = rec.length
		}
		tr := disccopy.Track{Title: t.name, Recording: uuidString(rec.gid), LengthMs: int(length)}
		if a := b.credits[t.artistCredit]; a != artist {
			tr.Artist = a
		}
		out.Tracks = append(out.Tracks, tr)
	}
	return out, true
}

func (b *build) write(out, copyName string) (map[string]any, error) {
	if err := os.MkdirAll(out, 0o755); err != nil {
		return nil, err
	}
	// disc index -> kept media, in medium id order.
	discMedia := make([][]int32, len(b.discIDs))
	mediumIDs := make([]int32, 0, len(b.media))
	for id := range b.media {
		mediumIDs = append(mediumIDs, id)
	}
	sort.Slice(mediumIDs, func(i, j int) bool {
		ri, rj := b.media[mediumIDs[i]].release, b.media[mediumIDs[j]].release
		if ri != rj {
			return ri < rj
		}
		return mediumIDs[i] < mediumIDs[j]
	})
	for _, id := range mediumIDs {
		for _, idx := range b.mediumDiscs[id] {
			discMedia[idx] = append(discMedia[idx], id)
		}
	}
	// Which discs go in which file; then each file is made, written and let go in
	// turn, so only one file's answers are ever held at once.
	shardDiscs := make([][]int32, disccopy.ShardCount)
	skippedID := 0
	for idx := range discMedia {
		if len(discMedia[idx]) == 0 {
			continue
		}
		s := disccopy.ShardOf(b.discIDs[idx])
		if s < 0 {
			skippedID++
			continue
		}
		shardDiscs[s] = append(shardDiscs[s], int32(idx))
	}
	discs, entries := 0, 0
	var total, biggest int64
	smallest := int64(1 << 62)
	for i, idxs := range shardDiscs {
		s := &disccopy.Shard{Version: disccopy.Version, Copy: copyName, Discs: make(map[string][]disccopy.Release, len(idxs))}
		for _, idx := range idxs {
			var rels []disccopy.Release
			for _, id := range discMedia[idx] {
				if rel, ok := b.releaseFor(b.media[id]); ok {
					rels = append(rels, rel)
				}
			}
			if len(rels) == 0 {
				continue
			}
			s.Discs[b.discIDs[idx]] = rels
			discs++
			entries += len(rels)
		}
		path := filepath.Join(out, disccopy.ShardName(i))
		f, err := os.Create(path)
		if err != nil {
			return nil, err
		}
		if err := disccopy.WriteShard(f, s); err != nil {
			f.Close()
			return nil, err
		}
		st, _ := f.Stat()
		f.Close()
		total += st.Size()
		if st.Size() > biggest {
			biggest = st.Size()
		}
		if st.Size() < smallest {
			smallest = st.Size()
		}
	}
	stamp, _ := json.Marshal(disccopy.Stamp{Version: disccopy.Version, Copy: copyName, Discs: discs, Shards: disccopy.ShardCount})
	if err := os.WriteFile(filepath.Join(out, disccopy.StampName), stamp, 0o644); err != nil {
		return nil, err
	}
	return map[string]any{
		"copy":                 copyName,
		"disc_ids_in_dump":     len(b.discIDs),
		"discs_written":        discs,
		"release_entries":      entries,
		"bad_disc_ids":         skippedID,
		"total_bytes":          total,
		"bytes_per_disc":       total / int64(max(discs, 1)),
		"biggest_shard_bytes":  biggest,
		"smallest_shard_bytes": smallest,
	}, nil
}
