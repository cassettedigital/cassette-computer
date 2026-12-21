// disccopy-check replays discs a hub has already named against a copy made by
// disccopy-build: does the copy know the disc, and does it offer the release the
// person ended up with? Reads files only: no network, no database.
//
// Input is JSON lines with mb_disc_id, release_mbid, track_count, album and
// album_artist (a hub's disc_identity.jsonl, or rows exported from the shared pool).
//
//	go run ./cmd/disccopy-check --copy <dir> --discs disc_identity.jsonl [--show-misses]
package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"

	"github.com/cassette/player-sidecar/disccopy"
)

type disc struct {
	DiscID      string   `json:"mb_disc_id"`
	Release     string   `json:"release_mbid"`
	TrackCount  int      `json:"track_count"`
	Album       string   `json:"album"`
	AlbumArtist string   `json:"album_artist"`
	ConfirmedBy string   `json:"confirmed_via"`
	Sources     []string `json:"sources"`
}

func main() {
	copyDir := flag.String("copy", "", "folder holding the copy")
	discsPath := flag.String("discs", "", "JSON lines of named discs")
	showMisses := flag.Bool("show-misses", false, "list discs the copy doesn't know")
	flag.Parse()
	f, err := os.Open(*discsPath)
	if err != nil {
		log.Fatal(err)
	}
	defer f.Close()

	// Last line per disc wins (a hub appends a newer answer for the same disc).
	byID := map[string]disc{}
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 1<<20), 16<<20)
	for sc.Scan() {
		var d disc
		if json.Unmarshal(sc.Bytes(), &d) == nil && d.DiscID != "" {
			byID[d.DiscID] = d
		}
	}
	shards := map[int]*disccopy.Shard{}
	load := func(n int) *disccopy.Shard {
		if s, ok := shards[n]; ok {
			return s
		}
		sf, err := os.Open(filepath.Join(*copyDir, disccopy.ShardName(n)))
		if err != nil {
			log.Fatal(err)
		}
		s, err := disccopy.ReadShard(sf)
		sf.Close()
		if err != nil {
			log.Fatal(err)
		}
		shards[n] = s
		return s
	}

	counts := map[string]int{}
	var misses, others []string
	for _, d := range byID {
		counts["discs"]++
		n := disccopy.ShardOf(d.DiscID)
		if n < 0 {
			counts["not_a_musicbrainz_disc_id"]++
			continue
		}
		rels := load(n).Discs[d.DiscID]
		if len(rels) == 0 {
			counts["copy_does_not_know_disc"]++
			misses = append(misses, fmt.Sprintf("%s  %s - %s (%d tracks)", d.DiscID, d.AlbumArtist, d.Album, d.TrackCount))
			continue
		}
		counts["copy_knows_disc"]++
		bestIdx := 0
		for i, r := range rels {
			if len(r.Tracks) == d.TrackCount {
				bestIdx = i
				break
			}
		}
		if len(rels[bestIdx].Tracks) == d.TrackCount {
			counts["track_count_matches"]++
		}
		if d.Release == "" {
			counts["hub_had_no_release"]++
			continue
		}
		offered := false
		for _, r := range rels {
			if r.Release == d.Release {
				offered = true
			}
		}
		switch {
		case rels[bestIdx].Release == d.Release:
			counts["first_pick_is_the_hubs_release"]++
		case offered:
			counts["hubs_release_offered_not_first"]++
		default:
			counts["hubs_release_not_offered"]++
			others = append(others, fmt.Sprintf("%s  hub: %s - %s [%s]  copy: %s - %s [%s]", d.DiscID, d.AlbumArtist, d.Album, d.Release,
				rels[bestIdx].Artist, rels[bestIdx].Title, rels[bestIdx].Release))
		}
	}
	keys := make([]string, 0, len(counts))
	for k := range counts {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		fmt.Printf("%-34s %d\n", k, counts[k])
	}
	if *showMisses {
		sort.Strings(misses)
		sort.Strings(others)
		fmt.Println("\n-- discs the copy doesn't know --")
		for _, m := range misses {
			fmt.Println(m)
		}
		fmt.Println("\n-- copy names a different release than the hub kept --")
		for _, o := range others {
			fmt.Println(o)
		}
	}
}
