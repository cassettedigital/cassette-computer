package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/cassette/player-sidecar/disccopy"
)

func writeTable(t *testing.T, dir, name string, rows ...string) {
	t.Helper()
	if err := os.WriteFile(filepath.Join(dir, name), []byte(strings.Join(rows, "\n")+"\n"), 0o644); err != nil {
		t.Fatal(err)
	}
}

const disc = "annQEEZq4nyybySx7IGHj.fB9I4-"

// A two-disc release whose second medium carries the disc ID, with a pregap, a data
// track, a guest artist, an escaped title and two release events.
func TestBuildOneDisc(t *testing.T) {
	dir := t.TempDir()
	tablesDir = dir
	writeTable(t, dir, "cdtoc", "7\t"+disc+"\tab0c1d0e\t3\t160000\t{150,9000,20000}\t2020-01-01")
	writeTable(t, dir, "medium_cdtoc", "1\t21\t7\t0\t2020-01-01")
	writeTable(t, dir, "medium",
		"20\t5\t1\t1\t\\N\t0\t2020-01-01\t2\tm-1",
		"21\t5\t2\t1\tDemos\t0\t2020-01-01\t3\tm-2",
		"30\t6\t1\t1\t\\N\t0\t2020-01-01\t9\tm-3")
	writeTable(t, dir, "release",
		"5\t11111111-1111-1111-1111-111111111111\tLSD\t40\t8\t1\t\\N\t\\N\t\\N\t\\N\t\t0\t-1\t2020-01-01",
		"6\t22222222-2222-2222-2222-222222222222\tOther\t40\t8\t1\t\\N\t\\N\t\\N\t\\N\t\t0\t-1\t2020-01-01")
	writeTable(t, dir, "release_group", "8\t33333333-3333-3333-3333-333333333333\tLSD\t40\t1\t\t0\t2020-01-01")
	writeTable(t, dir, "release_country", "5\t222\t2019\t4\t12", "5\t81\t2019\t\\N\t\\N")
	writeTable(t, dir, "release_unknown_country", "5\t2020\t1\t1")
	writeTable(t, dir, "track",
		"100\tt0\t500\t21\t0\t0\tHidden\t40\t1000\t0\t2020-01-01\tf",
		"102\tt2\t502\t21\t2\t2\tTab\\there\t41\t\\N\t0\t2020-01-01\tf",
		"101\tt1\t501\t21\t1\t1\tGenius\t40\t120000\t0\t2020-01-01\tf",
		"103\tt3\t503\t21\t3\t3\tVideo\t40\t5000\t0\t2020-01-01\tt",
		"104\tt4\t504\t20\t1\t1\tOther disc\t40\t5000\t0\t2020-01-01\tf")
	writeTable(t, dir, "recording",
		"501\t44444444-4444-4444-4444-444444444401\tGenius\t40\t120000\t\t0\t2020-01-01\tf",
		"502\t44444444-4444-4444-4444-444444444402\tTab here\t41\t98765\t\t0\t2020-01-01\tf",
		"504\t44444444-4444-4444-4444-444444444404\tOther\t40\t5000\t\t0\t2020-01-01\tf")
	writeTable(t, dir, "artist_credit",
		"40\tLSD\t3\t1\t2020-01-01\t0\tac-1",
		"41\tLSD feat. Guest\t4\t1\t2020-01-01\t0\tac-2")

	b := newBuild()
	b.run()
	out := filepath.Join(dir, "copy")
	stats, err := b.write(out, "20261216-002810")
	if err != nil {
		t.Fatal(err)
	}
	if stats["discs_written"] != 1 || stats["release_entries"] != 1 {
		t.Fatalf("stats %v", stats)
	}
	f, err := os.Open(filepath.Join(out, disccopy.ShardName(disccopy.ShardOf(disc))))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	s, err := disccopy.ReadShard(f)
	if err != nil {
		t.Fatal(err)
	}
	rels := s.Discs[disc]
	if len(rels) != 1 {
		t.Fatalf("releases %v", rels)
	}
	r := rels[0]
	if r.Release != "11111111-1111-1111-1111-111111111111" || r.ReleaseGroup != "33333333-3333-3333-3333-333333333333" ||
		r.Title != "LSD" || r.Artist != "LSD" || r.Date != "2019-04-12" || r.MediumPos != 2 || r.MediumCount != 2 || r.MediumTitle != "Demos" {
		t.Fatalf("release %+v", r)
	}
	if len(r.Tracks) != 2 {
		t.Fatalf("tracks %+v (pregap and data track must be left out)", r.Tracks)
	}
	if r.Tracks[0].Title != "Genius" || r.Tracks[0].Artist != "" || r.Tracks[0].LengthMs != 120000 ||
		r.Tracks[0].Recording != "44444444-4444-4444-4444-444444444401" {
		t.Fatalf("track 1 %+v", r.Tracks[0])
	}
	if r.Tracks[1].Title != "Tab\there" || r.Tracks[1].Artist != "LSD feat. Guest" || r.Tracks[1].LengthMs != 98765 {
		t.Fatalf("track 2 %+v (escape, guest artist, recording length fallback)", r.Tracks[1])
	}
}

func TestReleaseDateEarliestFirst(t *testing.T) {
	_, a := releaseDate(1999, 4, 12)
	_, b := releaseDate(1999, 0, 0)
	_, c := releaseDate(1998, 12, 31)
	if !(c < a && a < b) {
		t.Fatalf("keys %d %d %d", a, b, c)
	}
}
