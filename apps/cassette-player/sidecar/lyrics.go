package main

// Find lyrics (founder, 2026-12-18): on the person's tap, their own hub asks LRCLIB for each song's
// words and saves a small file beside the song, "Song.lrc" when the words come timed and "Song.txt"
// when they don't. Navidrome already reads .lrc, then .txt, then words inside the song
// (conf lyricspriority), and serves them to the phones, so nothing else has to change for the words
// to show. Our servers never see them: lyrics live in the person's files (the cloud copy was retired,
// scripts/lib/data-floors.ts).
//
// Two scopes, both started only by a tap:
//   rip      the album the last rip landed (RipProgress.LandedDir), once it is done
//   library  every song in the library
// and one song at a time from a phone's song menu (lanLyricsPath, board #1840), the same rules.
//
// What it never does (the founder, 2026-12-18, board #1829, CASSETTE_FILE_WRITEBACK.md "Lyrics beside a
// song"): touch the song file, replace lyrics that are already there (a .lrc or .txt beside the song, or
// words inside it), or write into a folder Cassette plays where it is (a NAS, a drive, an old iTunes
// folder). M4A files get a lyrics file beside them like any other song: it never touches the M4A. It
// keeps a record of every file it added (lyrics-added.json), so a later "remove the lyrics Cassette
// added" takes exactly those away.
//
// LRCLIB's rules (https://lrclib.net/docs.md): name the app in User-Agent, one request at a time with a
// short pause, honor Retry-After with a little jitter. A song LRCLIB didn't have is remembered for a
// month, so pressing the button again doesn't ask about it again; LRCLIB fills gaps over time.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math/rand"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	lrclibBase = "https://lrclib.net"
	// lyricsDurationSlack: save only when LRCLIB's length is this close to the song's.
	lyricsDurationSlack = 2.0
	// lyricsMissAge: how long a song LRCLIB didn't have is left alone before it is asked about again.
	lyricsMissAge   = 30 * 24 * time.Hour
	lyricsStateFile = "lyrics-added.json"
)

var lyricsHTTP = &http.Client{Timeout: 20 * time.Second}

// lyricsPause sits between requests: LRCLIB asks for 200 to 500 ms on a library scan and allows a
// named client about 90 a minute, so 650 ms plus the request itself stays well under it. A var so
// tests can shorten it.
var lyricsPause = 650 * time.Millisecond

// lrclibBaseURL is a var so tests can point it at a local server.
var lrclibBaseURL = lrclibBase

func lyricsUserAgent() string {
	return "Cassette/" + buildVersion + " (https://cassette.digital)"
}

// ─── What a run reports ──────────────────────────────────────────────────────────────────────────

// LyricsRun is GET /api/lyrics/status. Counts are songs.
type LyricsRun struct {
	State string `json:"state"` // idle | running | stopping | done | stopped | error
	Scope string `json:"scope,omitempty"`
	// Album and AlbumArtist name the rip a rip-scope run is for, so the disc page knows the line is its own.
	Album       string `json:"album,omitempty"`
	AlbumArtist string `json:"albumArtist,omitempty"`
	Dir         string `json:"dir,omitempty"`
	Total       int    `json:"total"`
	Checked     int    `json:"checked"`
	Added       int    `json:"added"`  // a file saved this run
	Timed       int    `json:"timed"`  // of Added, how many came with timing (.lrc)
	Had         int    `json:"had"`    // already had lyrics, left alone
	Missed      int    `json:"missed"` // LRCLIB had nothing that matched (or it's instrumental)
	// Skipped: songs in a folder Cassette plays where it is, where nothing is ever written. The screen
	// says so in one line.
	Skipped int `json:"skipped"`
	// Passed: songs that are a link or not a plain file, where a file beside them could land outside
	// the music folder; left alone, and not counted as a read folder.
	Passed     int       `json:"passed"`
	Message    string    `json:"message,omitempty"`
	StartedAt  time.Time `json:"startedAt,omitempty"`
	FinishedAt time.Time `json:"finishedAt,omitempty"`
}

var (
	lyricsMu     sync.Mutex
	lyricsRun    = LyricsRun{State: "idle"}
	lyricsCancel context.CancelFunc
)

func lyricsSnapshot() LyricsRun {
	lyricsMu.Lock()
	defer lyricsMu.Unlock()
	return lyricsRun
}

func lyricsUpdate(f func(r *LyricsRun)) {
	lyricsMu.Lock()
	f(&lyricsRun)
	lyricsMu.Unlock()
}

// ─── The record of what it added, and what LRCLIB didn't have ────────────────────────────────────

type lyricsAdded struct {
	Kind     string    `json:"kind"` // lrc | txt
	LrclibID int64     `json:"lrclibId,omitempty"`
	At       time.Time `json:"at"`
}

type lyricsLedger struct {
	// Added is keyed by the lyrics file's own path: exactly the files a later remove may take away.
	Added map[string]lyricsAdded `json:"added"`
	// Misses is keyed by lyricsMissKey: a song LRCLIB had nothing for, and when it said so.
	Misses map[string]time.Time `json:"misses"`
}

var ledgerMu sync.Mutex

func lyricsLedgerPath() string { return filepath.Join(sidecarDataDir, lyricsStateFile) }

func loadLyricsLedger() *lyricsLedger {
	l := &lyricsLedger{Added: map[string]lyricsAdded{}, Misses: map[string]time.Time{}}
	b, err := os.ReadFile(lyricsLedgerPath())
	if err != nil {
		return l
	}
	if json.Unmarshal(b, l) != nil {
		return &lyricsLedger{Added: map[string]lyricsAdded{}, Misses: map[string]time.Time{}}
	}
	if l.Added == nil {
		l.Added = map[string]lyricsAdded{}
	}
	if l.Misses == nil {
		l.Misses = map[string]time.Time{}
	}
	return l
}

// save writes the record through a temp file in the hub's own data folder (never the music folder).
func (l *lyricsLedger) save() error {
	ledgerMu.Lock()
	defer ledgerMu.Unlock()
	b, err := json.MarshalIndent(l, "", " ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(sidecarDataDir, 0o755); err != nil {
		return err
	}
	tmp := lyricsLedgerPath() + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, lyricsLedgerPath())
}

func lyricsMissKey(s lyricsSong) string {
	norm := func(v string) string { return strings.ToLower(strings.Join(strings.Fields(v), " ")) }
	return norm(s.Artist) + "\x1f" + norm(s.Title) + "\x1f" + norm(s.Album) + "\x1f" + strconv.Itoa(s.Duration)
}

// ─── One song ────────────────────────────────────────────────────────────────────────────────────

type lyricsSong struct {
	ID       string // Navidrome's id, to ask whether it already shows words
	Path     string // absolute path of the song file
	Artist   string
	Title    string
	Album    string
	Duration int // seconds
}

// lyricsSidecars are the two files Navidrome reads beside a song, in the order it reads them.
func lyricsSidecars(audio string) (lrc, txt string) {
	base := strings.TrimSuffix(audio, filepath.Ext(audio))
	return base + ".lrc", base + ".txt"
}

func fileExists(p string) bool {
	_, err := os.Lstat(p)
	return err == nil
}

// lyricsAudio: the songs a lyrics file may sit beside, any kind the library plays.
var lyricsAudio = map[string]bool{
	".flac": true, ".mp3": true, ".m4a": true, ".aac": true, ".alac": true, ".ogg": true, ".oga": true,
	".opus": true, ".wav": true, ".aif": true, ".aiff": true, ".wma": true, ".ape": true, ".wv": true,
	".mpc": true, ".dsf": true,
}

// lyricsWhere: whether a lyrics file may be written beside this song. "read" is a folder Cassette plays
// where it is (never written, the founder's promise); "passed" is a link, a file that isn't plain, or not
// a song at all; "" is yes. The song's own permissions don't matter: the song is never written.
func lyricsWhere(audio string) string {
	if inLinkedFolder(audio) {
		return "read"
	}
	if !lyricsAudio[strings.ToLower(filepath.Ext(audio))] {
		return "passed"
	}
	fi, err := os.Lstat(audio)
	if err != nil || !fi.Mode().IsRegular() {
		return "passed"
	}
	return ""
}

// lrclibRecord is the part of LRCLIB's answer we read.
type lrclibRecord struct {
	ID           int64   `json:"id"`
	Duration     float64 `json:"duration"`
	Instrumental bool    `json:"instrumental"`
	PlainLyrics  *string `json:"plainLyrics"`
	SyncedLyrics *string `json:"syncedLyrics"`
}

var errLrclibStop = errors.New("stopped")

// lrclibGet asks LRCLIB for one song. nil, nil is "LRCLIB has nothing for it". A 429 or 503 waits the
// time LRCLIB names (plus up to 30% jitter) and asks again; anything else unexpected is an error the
// run reports without saving a miss.
func lrclibGet(ctx context.Context, s lyricsSong) (*lrclibRecord, error) {
	q := url.Values{"artist_name": {s.Artist}, "track_name": {s.Title}}
	if strings.TrimSpace(s.Album) != "" {
		q.Set("album_name", s.Album)
	}
	if s.Duration >= 1 && s.Duration <= 3600 {
		q.Set("duration", strconv.Itoa(s.Duration))
	}
	for attempt := 0; attempt < 6; attempt++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, lrclibBaseURL+"/api/get?"+q.Encode(), nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("User-Agent", lyricsUserAgent())
		resp, err := lyricsHTTP.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return nil, errLrclibStop
			}
			return nil, err
		}
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		resp.Body.Close()
		switch resp.StatusCode {
		case http.StatusOK:
			var rec lrclibRecord
			if err := json.Unmarshal(body, &rec); err != nil {
				return nil, fmt.Errorf("LRCLIB answered something unreadable: %w", err)
			}
			return &rec, nil
		case http.StatusNotFound:
			return nil, nil
		case http.StatusTooManyRequests, http.StatusServiceUnavailable:
			wait := retryAfter(resp.Header.Get("Retry-After"))
			if err := sleepCtx(ctx, wait+time.Duration(rand.Int63n(int64(wait)*3/10+1))); err != nil {
				return nil, errLrclibStop
			}
			continue
		default:
			return nil, fmt.Errorf("LRCLIB answered %d", resp.StatusCode)
		}
	}
	return nil, errors.New("LRCLIB kept asking us to wait")
}

func retryAfter(v string) time.Duration {
	if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil && n > 0 {
		return time.Duration(n) * time.Second
	}
	if t, err := http.ParseTime(v); err == nil {
		if d := time.Until(t); d > 0 {
			return d
		}
	}
	return 5 * time.Second
}

func sleepCtx(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

// lyricsChoice: which file LRCLIB's answer becomes, and its words. "" is nothing to save: no answer,
// an instrumental, a length more than lyricsDurationSlack away, or empty words.
func lyricsChoice(rec *lrclibRecord, duration int) (kind, words string) {
	if rec == nil || rec.Instrumental {
		return "", ""
	}
	if duration > 0 && rec.Duration > 0 {
		if d := rec.Duration - float64(duration); d > lyricsDurationSlack || d < -lyricsDurationSlack {
			return "", ""
		}
	}
	if rec.SyncedLyrics != nil && strings.TrimSpace(*rec.SyncedLyrics) != "" {
		return "lrc", *rec.SyncedLyrics
	}
	if rec.PlainLyrics != nil && strings.TrimSpace(*rec.PlainLyrics) != "" {
		return "txt", *rec.PlainLyrics
	}
	return "", ""
}

// writeLyricsFile saves words to dst only if nothing is there. The temp file sits beside dst and is
// linked into place, which fails if a file appeared meanwhile; a drive that can't link (exFAT, some
// shares) checks once more and renames instead.
func writeLyricsFile(dst, words string) error {
	if inLinkedFolder(dst) {
		return fmt.Errorf("%w: %s is in a folder Cassette only reads", errSongHeld, dst)
	}
	if fileExists(dst) {
		return os.ErrExist
	}
	if !strings.HasSuffix(words, "\n") {
		words += "\n"
	}
	tmp, err := os.CreateTemp(filepath.Dir(dst), filepath.Base(dst)+".cassette.tmp.*")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	defer os.Remove(tmpName)
	if _, err := io.WriteString(tmp, words); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Chmod(0o644); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if err := os.Link(tmpName, dst); err == nil {
		return nil
	} else if errors.Is(err, os.ErrExist) {
		return os.ErrExist
	}
	if fileExists(dst) {
		return os.ErrExist
	}
	return os.Rename(tmpName, dst)
}

// ─── Already has words? ──────────────────────────────────────────────────────────────────────────

// hasLyricsBeside: a .lrc or .txt beside the song, whatever its case.
func hasLyricsBeside(audio string) bool {
	lrc, txt := lyricsSidecars(audio)
	if fileExists(lrc) || fileExists(txt) {
		return true
	}
	dir := filepath.Dir(audio)
	stem := strings.ToLower(strings.TrimSuffix(filepath.Base(audio), filepath.Ext(audio)))
	entries, err := os.ReadDir(dir)
	if err != nil {
		return false
	}
	for _, e := range entries {
		n := strings.ToLower(e.Name())
		if n == stem+".lrc" || n == stem+".txt" {
			return true
		}
	}
	return false
}

// navidromeHasLyrics asks the hub's own Navidrome whether it already shows words for the song (words
// inside the file, a plugin, anything). ok is false when Navidrome couldn't say.
var navidromeHasLyrics = func(id string) (has bool, ok bool) {
	if id == "" {
		return false, false
	}
	params := url.Values{
		"u": {navidromeAdminUser}, "p": {navidromeAdmin}, "v": {"1.16.1"},
		"c": {librarySyncClientName}, "f": {"json"}, "id": {id},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, navidromeBase+"/rest/getLyricsBySongId?"+params.Encode(), nil)
	if err != nil {
		return false, false
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return false, false
	}
	defer resp.Body.Close()
	var out struct {
		R struct {
			Status     string `json:"status"`
			LyricsList struct {
				StructuredLyrics []struct {
					Line []struct {
						Value string `json:"value"`
					} `json:"line"`
				} `json:"structuredLyrics"`
			} `json:"lyricsList"`
		} `json:"subsonic-response"`
	}
	if json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(&out) != nil || out.R.Status != "ok" {
		return false, false
	}
	for _, sl := range out.R.LyricsList.StructuredLyrics {
		for _, ln := range sl.Line {
			if strings.TrimSpace(ln.Value) != "" {
				return true, true
			}
		}
	}
	return false, true
}

// ─── A run ───────────────────────────────────────────────────────────────────────────────────────

// lyricsSongs lists the songs a run walks: the whole library, or the ones inside dir.
var lyricsSongs = func(dir string) ([]lyricsSong, error) {
	all, err := fetchAllSubsonicSongs()
	if err != nil {
		return nil, err
	}
	out := make([]lyricsSong, 0, len(all))
	for _, t := range all {
		if t.Path == "" || !filepath.IsAbs(t.Path) {
			continue
		}
		if dir != "" && !pathWithin(dir, t.Path) {
			continue
		}
		out = append(out, lyricsSong{ID: t.SubsonicTrackID, Path: t.Path, Artist: t.ArtistName, Title: t.TrackTitle, Album: t.AlbumName, Duration: t.DurationSeconds})
	}
	return out, nil
}

// lyricsOutcome is what one song came to.
type lyricsOutcome int

const (
	lyricsHad lyricsOutcome = iota
	lyricsSkipped
	lyricsPassed
	lyricsMissed
	lyricsAddedLRC
	lyricsAddedTXT
)

// findLyricsFor does one song. asked says it reached LRCLIB (so the run pauses before the next ask).
// A nil error is the normal path; an error means LRCLIB couldn't be asked (the run reports it and stops).
func findLyricsFor(ctx context.Context, s lyricsSong, ledger *lyricsLedger, now time.Time) (out lyricsOutcome, asked bool, err error) {
	switch lyricsWhere(s.Path) {
	case "read":
		return lyricsSkipped, false, nil
	case "passed":
		return lyricsPassed, false, nil
	}
	if hasLyricsBeside(s.Path) {
		return lyricsHad, false, nil
	}
	if has, ok := navidromeHasLyrics(s.ID); ok && has {
		return lyricsHad, false, nil
	}
	key := lyricsMissKey(s)
	if at, seen := ledger.Misses[key]; seen && now.Sub(at) < lyricsMissAge {
		return lyricsMissed, false, nil
	}
	if strings.TrimSpace(s.Artist) == "" || strings.TrimSpace(s.Title) == "" {
		return lyricsMissed, false, nil
	}
	rec, err := lrclibGet(ctx, s)
	if err != nil {
		return lyricsMissed, true, err
	}
	kind, words := lyricsChoice(rec, s.Duration)
	if kind == "" {
		ledger.Misses[key] = now
		return lyricsMissed, true, nil
	}
	lrc, txt := lyricsSidecars(s.Path)
	dst := txt
	if kind == "lrc" {
		dst = lrc
	}
	// The folder can't move or go away while a file is being written into it.
	musicGate.RLock()
	defer musicGate.RUnlock()
	if folderMoveActive() || !musicFolderHere() {
		return lyricsSkipped, true, errors.New("the Cassette folder is moving or away")
	}
	if err := writeLyricsFile(dst, words); err != nil {
		if errors.Is(err, os.ErrExist) {
			return lyricsHad, true, nil
		}
		if errors.Is(err, errSongHeld) {
			return lyricsSkipped, true, nil
		}
		log.Printf("lyrics: could not save beside %s: %v", s.Path, err)
		return lyricsPassed, true, nil
	}
	ledger.Added[dst] = lyricsAdded{Kind: kind, LrclibID: rec.ID, At: now}
	delete(ledger.Misses, key)
	if kind == "lrc" {
		return lyricsAddedLRC, true, nil
	}
	return lyricsAddedTXT, true, nil
}

// runLyrics walks the songs one at a time. It saves its record every 25 songs and at the end, so a
// quit mid-run keeps what it found.
func runLyrics(ctx context.Context, songs []lyricsSong) {
	ledger := loadLyricsLedger()
	asked := false
	for i, s := range songs {
		if ctx.Err() != nil {
			break
		}
		if asked {
			if sleepCtx(ctx, lyricsPause) != nil {
				break
			}
		}
		out, reached, err := findLyricsFor(ctx, s, ledger, time.Now())
		asked = reached
		if err != nil {
			if errors.Is(err, errLrclibStop) {
				break
			}
			_ = ledger.save()
			lyricsUpdate(func(r *LyricsRun) {
				r.State, r.Message, r.FinishedAt = "error", lyricsErrorWords(err), time.Now()
			})
			return
		}
		lyricsUpdate(func(r *LyricsRun) {
			r.Checked++
			switch out {
			case lyricsHad:
				r.Had++
			case lyricsSkipped:
				r.Skipped++
			case lyricsPassed:
				r.Passed++
			case lyricsMissed:
				r.Missed++
			case lyricsAddedLRC:
				r.Added++
				r.Timed++
			case lyricsAddedTXT:
				r.Added++
			}
		})
		if i%25 == 24 {
			_ = ledger.save()
		}
	}
	_ = ledger.save()
	lyricsUpdate(func(r *LyricsRun) {
		r.FinishedAt = time.Now()
		if ctx.Err() != nil {
			r.State = "stopped"
		} else {
			r.State = "done"
		}
	})
}

func lyricsErrorWords(err error) string {
	if strings.Contains(err.Error(), "moving or away") {
		return "The Cassette folder moved or went away, so Find lyrics stopped. Press it again to carry on."
	}
	return "LRCLIB couldn't be reached, so Find lyrics stopped. Press it again to carry on."
}

// startLyrics begins a run for scope. It refuses while another run is going or a disc is ripping.
func startLyrics(scope string) (LyricsRun, error) {
	var dir, album, artist string
	switch scope {
	case "library":
	case "rip":
		p := currentRip.Load()
		if p == nil || p.LandedDir == "" || (p.State != "done" && p.State != "incomplete") {
			return LyricsRun{}, errors.New("There's no finished rip to find lyrics for.")
		}
		dir, album, artist = p.LandedDir, p.Album, p.AlbumArtist
	default:
		return LyricsRun{}, errors.New("unknown scope")
	}
	if ripActive.Load() {
		return LyricsRun{}, errors.New("A disc is ripping. Find lyrics when it's done.")
	}
	lyricsMu.Lock()
	if lyricsRun.State == "running" || lyricsRun.State == "stopping" || lyricsOneGoing {
		lyricsMu.Unlock()
		return LyricsRun{}, errors.New("Find lyrics is already going.")
	}
	ctx, cancel := context.WithCancel(context.Background())
	lyricsCancel = cancel
	lyricsRun = LyricsRun{State: "running", Scope: scope, Album: album, AlbumArtist: artist, Dir: dir, StartedAt: time.Now()}
	snap := lyricsRun
	lyricsMu.Unlock()

	goSafe("lyrics", func() {
		songs, err := lyricsSongs(dir)
		if err != nil {
			lyricsUpdate(func(r *LyricsRun) {
				r.State, r.Message, r.FinishedAt = "error", "Couldn't read the library. Try again in a moment.", time.Now()
			})
			return
		}
		lyricsUpdate(func(r *LyricsRun) { r.Total = len(songs) })
		runLyrics(ctx, songs)
	})
	return snap, nil
}

func stopLyrics() LyricsRun {
	lyricsMu.Lock()
	defer lyricsMu.Unlock()
	if lyricsRun.State == "running" && lyricsCancel != nil {
		lyricsCancel()
		lyricsRun.State = "stopping"
	}
	return lyricsRun
}

// ─── Routes ──────────────────────────────────────────────────────────────────────────────────────

// handleLyricsStatus is GET /api/lyrics/status.
func handleLyricsStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(lyricsSnapshot())
}

// handleLyricsFind is POST /api/lyrics/find {"scope":"rip"|"library"}.
func handleLyricsFind(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Scope string `json:"scope"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&body); err != nil {
		writePlaybackJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "invalid JSON body"})
		return
	}
	run, err := startLyrics(body.Scope)
	if err != nil {
		writePlaybackJSON(w, http.StatusConflict, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	writePlaybackJSON(w, http.StatusAccepted, map[string]any{"ok": true, "run": run})
}

// handleLyricsStop is POST /api/lyrics/stop.
func handleLyricsStop(w http.ResponseWriter, r *http.Request) {
	writePlaybackJSON(w, http.StatusOK, map[string]any{"ok": true, "run": stopLyrics()})
}

// ─── One song, asked from a phone ────────────────────────────────────────────────────────────────

// lanLyricsPath is the second request to the hub itself a phone may make over the Wi-Fi (lan-tls.go):
// "find lyrics for this song" (the founder, 2026-12-18, board #1840). It is the computer's library
// button for one song, with the same rules (#1829): only on the person's tap, a file beside the song,
// never replacing words, never in a folder Cassette plays where it is.
const lanLyricsPath = "/api/lyrics/song"

// lyricsOneAsk waits this long for LRCLIB's answer, retries included, before the phone hears "try later":
// inside the phones' own 30-second wait for an answer.
const lyricsOneAsk = 25 * time.Second

// lyricsOneGoing is true while a phone's ask is being answered: one at a time, and never beside a run,
// because both keep the same record (lyrics-added.json).
var lyricsOneGoing bool

// lyricsSongByID reads one song from the hub's Navidrome, with its true path (librarySyncClientName).
var lyricsSongByID = func(ctx context.Context, id string) (lyricsSong, error) {
	params := url.Values{
		"u": {navidromeAdminUser}, "p": {navidromeAdmin}, "v": {"1.16.1"},
		"c": {librarySyncClientName}, "f": {"json"}, "id": {id},
	}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, navidromeBase+"/rest/getSong?"+params.Encode(), nil)
	if err != nil {
		return lyricsSong{}, err
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return lyricsSong{}, err
	}
	defer resp.Body.Close()
	var out struct {
		R struct {
			Status string       `json:"status"`
			Song   subsonicSong `json:"song"`
		} `json:"subsonic-response"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&out); err != nil {
		return lyricsSong{}, err
	}
	if out.R.Status != "ok" || out.R.Song.ID == "" {
		return lyricsSong{}, errLyricsNoSong
	}
	s := out.R.Song
	return lyricsSong{ID: s.ID, Path: s.Path, Artist: s.Artist, Title: s.Title, Album: s.Album, Duration: s.Duration}, nil
}

var errLyricsNoSong = errors.New("no such song")

// lyricsOneAnswer is what the phone hears. Result is one of: added (Kind lrc or txt), had (words were
// already there), missed (LRCLIB has nothing), kept (a folder Cassette plays where it is), passed (a
// file that can't take one), busy, away, spare, unreachable, nosong.
type lyricsOneAnswer struct {
	OK      bool   `json:"ok"`
	Result  string `json:"result"`
	Kind    string `json:"kind,omitempty"`
	Message string `json:"message,omitempty"`
}

// findLyricsForOne answers a phone's ask for one song, by its Navidrome id.
func findLyricsForOne(ctx context.Context, id string) (int, lyricsOneAnswer) {
	if asSpare() {
		name := notMain()
		if name == "" {
			name = "your main computer"
		}
		return http.StatusConflict, lyricsOneAnswer{Result: "spare", Message: "Your library lives on " + name + "."}
	}
	if folderMoveActive() || !musicFolderHere() {
		return http.StatusConflict, lyricsOneAnswer{Result: "away", Message: "The Cassette folder isn't there right now. Try again in a while."}
	}
	lyricsMu.Lock()
	if lyricsOneGoing || lyricsRun.State == "running" || lyricsRun.State == "stopping" {
		lyricsMu.Unlock()
		return http.StatusConflict, lyricsOneAnswer{Result: "busy", Message: "Your computer is finding lyrics already. Try again when it's done."}
	}
	lyricsOneGoing = true
	lyricsMu.Unlock()
	defer func() {
		lyricsMu.Lock()
		lyricsOneGoing = false
		lyricsMu.Unlock()
	}()

	ctx, cancel := context.WithTimeout(ctx, lyricsOneAsk)
	defer cancel()
	s, err := lyricsSongByID(ctx, id)
	if err != nil {
		if errors.Is(err, errLyricsNoSong) {
			return http.StatusNotFound, lyricsOneAnswer{Result: "nosong", Message: "Your computer doesn't have this song."}
		}
		return http.StatusBadGateway, lyricsOneAnswer{Result: "unreachable", Message: "Your computer couldn't read this song. Try again in a while."}
	}
	if s.Path == "" || !filepath.IsAbs(s.Path) {
		return http.StatusOK, lyricsOneAnswer{OK: true, Result: "passed"}
	}
	ledger := loadLyricsLedger()
	out, _, err := findLyricsFor(ctx, s, ledger, time.Now())
	if err != nil {
		if strings.Contains(err.Error(), "moving or away") {
			return http.StatusConflict, lyricsOneAnswer{Result: "away", Message: "The Cassette folder isn't there right now. Try again in a while."}
		}
		return http.StatusBadGateway, lyricsOneAnswer{Result: "unreachable", Message: "LRCLIB couldn't be reached. Try again in a while."}
	}
	if err := ledger.save(); err != nil {
		log.Printf("lyrics: could not save the record: %v", err)
	}
	switch out {
	case lyricsAddedLRC:
		return http.StatusOK, lyricsOneAnswer{OK: true, Result: "added", Kind: "lrc"}
	case lyricsAddedTXT:
		return http.StatusOK, lyricsOneAnswer{OK: true, Result: "added", Kind: "txt"}
	case lyricsHad:
		return http.StatusOK, lyricsOneAnswer{OK: true, Result: "had"}
	case lyricsSkipped:
		return http.StatusOK, lyricsOneAnswer{OK: true, Result: "kept"}
	case lyricsPassed:
		return http.StatusOK, lyricsOneAnswer{OK: true, Result: "passed"}
	default:
		return http.StatusOK, lyricsOneAnswer{OK: true, Result: "missed"}
	}
}

// lanLyricsDoor is lanLyricsPath on the phones' gateway: POST, encrypted, signed with the phone's music
// sign-in (lanSignedIn), ?id=<the song's id>.
func lanLyricsDoor(navidrome *url.URL, w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	answer := func(code int, a lyricsOneAnswer) {
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(a)
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		answer(http.StatusMethodNotAllowed, lyricsOneAnswer{Result: "refused", Message: "POST only"})
		return
	}
	if r.TLS == nil {
		answer(http.StatusForbidden, lyricsOneAnswer{Result: "refused", Message: "encrypted only"})
		return
	}
	id := r.URL.Query().Get("id")
	if id == "" || len(id) > 128 {
		answer(http.StatusBadRequest, lyricsOneAnswer{Result: "refused", Message: "which song?"})
		return
	}
	if !lanSignedIn(r.Context(), navidrome, r.URL.Query()) {
		answer(http.StatusUnauthorized, lyricsOneAnswer{Result: "refused", Message: "sign in to this computer's music first"})
		return
	}
	code, a := findLyricsForOne(r.Context(), id)
	log.Printf("lyrics: a phone asked for one song's words: %s", a.Result)
	answer(code, a)
}
