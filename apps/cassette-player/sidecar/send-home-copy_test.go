//go:build !windows

package main

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
)

// Second read, finding 4: a song copied in from another drive is never half a song under its own name. While it copies
// it is a hidden file beside it, no kind of music; the name only ever holds the whole song. (A pipe stands in for the
// other drive, so the test can look mid-copy.)
func TestCopyFromAnotherDriveIsNeverHalfASong(t *testing.T) {
	from, to := t.TempDir(), t.TempDir()
	src, dst := filepath.Join(from, "staged.flac"), filepath.Join(to, "01.flac")
	prevData := sidecarDataDir
	sidecarDataDir = t.TempDir()
	t.Cleanup(func() { sidecarDataDir = prevData })
	if err := syscall.Mkfifo(src, 0o644); err != nil {
		t.Skip("no pipes here:", err)
	}
	prevLink := linkFile
	t.Cleanup(func() { linkFile = prevLink })
	linkFile = func(o, n string) error {
		if strings.HasPrefix(o, from) {
			return &os.LinkError{Op: "link", Old: o, New: n, Err: syscall.EXDEV}
		}
		return prevLink(o, n)
	}
	moved := make(chan error, 1)
	go func() { _, err := moveNoReplace(src, dst); moved <- err }()
	w, err := os.OpenFile(src, os.O_WRONLY, 0)
	if err != nil {
		t.Fatal(err)
	}
	song := flacBytes(4096)
	_, _ = w.Write(song[:2048])
	var part string
	if !until(func() bool {
		m, _ := filepath.Glob(filepath.Join(to, sendPartPrefix+"*"+sendPartExt))
		if len(m) != 1 {
			return false
		}
		part = m[0]
		st, err := os.Stat(part)
		return err == nil && st.Size() == 2048
	}) {
		_ = w.Close()
		t.Fatal("half a song must sit under a hidden name beside its place")
	}
	if exists(dst) {
		_ = w.Close()
		t.Fatal("half a song is under the song's own name")
	}
	if isLibraryAudio(part) {
		t.Fatal("the hidden name reads as a song")
	}
	// a note names the copy while it is under way, so a hub that stops now takes it away at its next start
	noted := false
	notes, _ := os.ReadDir(sendPartsDir())
	for _, n := range notes {
		if raw, _ := os.ReadFile(filepath.Join(sendPartsDir(), n.Name())); string(raw) == part {
			noted = true
		}
	}
	if !noted {
		_ = w.Close()
		t.Fatal("a copy under way has no note for the next start")
	}
	_, _ = w.Write(song[2048:])
	_ = w.Close()
	if err := <-moved; err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(dst); !bytes.Equal(got, song) {
		t.Fatal("the song must arrive whole")
	}
	if m, _ := filepath.Glob(filepath.Join(to, sendPartPrefix+"*")); len(m) != 0 {
		t.Fatalf("the hidden copy must go: %v", m)
	}
	if notes, _ := os.ReadDir(sendPartsDir()); len(notes) != 0 {
		t.Fatalf("a placed copy's note must go: %v", notes)
	}
}
