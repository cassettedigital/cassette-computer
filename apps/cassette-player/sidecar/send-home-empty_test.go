package main

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

// BUG-1397, card #1556: an empty file at a song's place (the claim a hub that stopped mid-place leaves on exFAT on a
// Mac) is never the main computer's own copy. Begin refuses the send, so the receiving computer keeps its own; the
// empty file is left as it was.
func TestBeginRefusesAnEmptyFileAtASongsPlace(t *testing.T) {
	music, _, link := sendTestMain(t)
	claim := filepath.Join(music, "Claimed", "01.flac")
	_ = os.MkdirAll(filepath.Dir(claim), 0o755)
	if err := os.WriteFile(claim, nil, 0o644); err != nil {
		t.Fatal(err)
	}
	song := flacBytes(8)
	if _, err := beginSend("1556155615561556", []sendEntry{{Path: "Claimed/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err == nil {
		t.Fatal("begin must refuse a send whose song's place holds an empty file")
	}
	// through the doors, as a receiving computer sends: an error, never "kept"
	files := srcFiles(t, map[string][]byte{"Claimed/01.flac": song})
	if res, err := sendVia(link, files, nil); err == nil {
		t.Fatalf("a send onto an empty claim must not count as sent: %+v", res)
	}
	if st, err := os.Stat(claim); err != nil || st.Size() != 0 {
		t.Fatal("the empty file must be left as it was")
	}
}

// The same when the empty file appears after begin: the commit stops, takes back what it moved, and leaves the empty
// file as it was.
func TestCommitStopsAtAnEmptyFileThatAppeared(t *testing.T) {
	music, _, _ := sendTestMain(t)
	song := flacBytes(8)
	id := "1556000000000000"
	entries := []sendEntry{{Path: "Late/01.flac", Size: int64(len(song)), Sum: sumOf(song)}, {Path: "Late/02.flac", Size: int64(len(song)), Sum: sumOf(song)}}
	if _, err := beginSend(id, entries); err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		if err := uploadSend(id, e.Path, bytes.NewReader(song)); err != nil {
			t.Fatal(err)
		}
	}
	claim := filepath.Join(music, "Late", "02.flac")
	commitStep = func(i int) {
		if i == 1 {
			_ = os.WriteFile(claim, nil, 0o644)
		}
	}
	if _, err := commitSend(id); err == nil {
		t.Fatal("a commit that meets an empty file at a song's place must fail")
	}
	if exists(filepath.Join(music, "Late", "01.flac")) {
		t.Fatal("what the commit moved in must be taken back")
	}
	if st, err := os.Stat(claim); err != nil || st.Size() != 0 {
		t.Fatal("the empty file must be left as it was")
	}
}

// commitStaged's own check of what begin said the music folder has: an empty file there now stops the send.
func TestCommitStagedRefusesAnEmptySkip(t *testing.T) {
	music, staging := t.TempDir(), t.TempDir()
	claim := filepath.Join(music, "A", "01.flac")
	_ = os.MkdirAll(filepath.Dir(claim), 0o755)
	_ = os.WriteFile(claim, nil, 0o644)
	_, err := commitStaged(staging, music, map[string]int64{}, map[string]string{"A/01.flac": "differs"}, map[string]string{"A/01.flac": sum16})
	if !errors.Is(err, errEmptySong) {
		t.Fatalf("want errEmptySong, got %v", err)
	}
}
