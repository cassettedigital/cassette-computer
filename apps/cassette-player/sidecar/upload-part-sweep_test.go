package main

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// stopAt hands over a song's first bytes, then looks at what the hub has on disk mid-upload, then fails as a hub
// that stopped would leave it.
type stopAt struct {
	head    []byte
	sent    bool
	onStall func()
}

func (s *stopAt) Read(p []byte) (int, error) {
	if !s.sent {
		s.sent = true
		return copy(p, s.head), nil
	}
	s.onStall()
	return 0, errors.New("stopped")
}

// BUG-1398, card 1557: a song dropped in is written to a hidden ".upload-*.part" in its album folder, then moved into
// place. A hub that stopped mid-upload left that file in the person's album for good. Now a note of it is written
// first, and the next start takes it away; an upload that ends, well or not, leaves neither file nor note.
func TestAnUploadLeftByAStopGoesAtStart(t *testing.T) {
	music, _, _ := sendTestMain(t)
	album := filepath.Join(music, "Artist", "Album")
	song := append([]byte("fLaC"), bytes.Repeat([]byte("a"), 200)...)

	var partMid, noteMid, namedMid string
	reason := landUploadUnder(music, "Artist/Album/01 - Song.flac", &stopAt{head: song, onStall: func() {
		parts, _ := filepath.Glob(filepath.Join(album, uploadPartPrefix+"*"+sendPartExt))
		notes, _ := filepath.Glob(filepath.Join(sendPartsDir(), sendPartNote+"*"))
		if len(parts) == 1 && len(notes) == 1 {
			partMid, noteMid = parts[0], notes[0]
			raw, _ := os.ReadFile(noteMid)
			namedMid = string(raw)
		}
	}})
	if reason == "" {
		t.Fatal("a stopped upload landed")
	}
	if partMid == "" {
		t.Fatal("mid-upload there was no hidden part with its note beside it")
	}
	if namedMid != partMid {
		t.Fatalf("the note names %q, not the part %q", namedMid, partMid)
	}
	if exists(partMid) || exists(noteMid) {
		t.Fatal("an upload that failed left its part or its note")
	}

	// A hub killed mid-upload runs nothing after: the part and its note stay, until the next start.
	f, note, err := createUploadPart(music, album)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = f.Write(song)
	_ = f.Close()
	sweepStagingAtStart()
	if exists(f.Name()) || exists(note) {
		t.Fatal("the part a stopped hub left in an album stayed after the next start")
	}

	// A song that lands leaves nothing behind.
	if reason := landUploadUnder(music, "Artist/Album/02 - Song.flac", bytes.NewReader(song)); reason != "" {
		t.Fatal(reason)
	}
	left, _ := os.ReadDir(album)
	for _, e := range left {
		if strings.HasPrefix(e.Name(), ".") {
			t.Fatalf("a landed upload left %q", e.Name())
		}
	}
	if notes, _ := filepath.Glob(filepath.Join(sendPartsDir(), sendPartNote+"*")); len(notes) != 0 {
		t.Fatalf("a landed upload left its note: %v", notes)
	}
}
