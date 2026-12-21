package main

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/cassette/player-sidecar/disccopy"
)

func TestLookupDiscCopyFromFolder(t *testing.T) {
	dir := t.TempDir()
	const id = "annQEEZq4nyybySx7IGHj.fB9I4-"
	s := &disccopy.Shard{Version: disccopy.Version, Copy: "test", Discs: map[string][]disccopy.Release{id: {
		{Release: "r-ten", Title: "Ten tracks", Artist: "A", MediumPos: 1, MediumCount: 1,
			Tracks: make([]disccopy.Track, 10)},
		{Release: "r-two", ReleaseGroup: "g", Title: "LSD", Artist: "LSD", Date: "2019-04-12", MediumPos: 1, MediumCount: 1,
			Tracks: []disccopy.Track{{Title: "Genius", Recording: "rec-1", LengthMs: 1000}, {Title: "Guest", Recording: "rec-2", Artist: "LSD feat. X"}}},
	}}}
	f, err := os.Create(filepath.Join(dir, disccopy.ShardName(disccopy.ShardOf(id))))
	if err != nil {
		t.Fatal(err)
	}
	if err := disccopy.WriteShard(f, s); err != nil {
		t.Fatal(err)
	}
	f.Close()

	oldDir, oldBase := discCopyDir, discCopyBase
	t.Cleanup(func() { discCopyDir, discCopyBase = oldDir, oldBase })

	discCopyDir, discCopyBase = "", ""
	if _, _, err := lookupDiscCopy(id, 2); discCopyNegative(err) != "off" {
		t.Fatalf("unset copy must be off, got %v", err)
	}

	discCopyDir = dir
	best, cands, err := lookupDiscCopy(id, 2)
	if err != nil || len(cands) != 2 {
		t.Fatal(cands, err)
	}
	if best.ReleaseMBID != "r-two" || best.TrackCount != 2 || best.Date != "2019-04-12" {
		t.Fatalf("best must be the track-count match: %+v", best)
	}
	if best.Tracks[0].Position != 1 || best.Tracks[0].Artist != "LSD" || best.Tracks[1].Artist != "LSD feat. X" || best.Tracks[1].RecordingMBID != "rec-2" {
		t.Fatalf("tracks %+v", best.Tracks)
	}
	if _, _, err := lookupDiscCopy("zzzQEEZq4nyybySx7IGHj.fB9I4-", 2); discCopyNegative(err) != "unavailable" && discCopyNegative(err) != "not_found" {
		t.Fatalf("miss: %v", err)
	}
}

func TestDiscCopyAddress(t *testing.T) {
	if discCopyAddress("") != discCopyDefaultBase || discCopyAddress("off") != "" || discCopyAddress("http://x/y/") != "http://x/y" {
		t.Fatal(discCopyAddress(""), discCopyAddress("off"), discCopyAddress("http://x/y/"))
	}
}
