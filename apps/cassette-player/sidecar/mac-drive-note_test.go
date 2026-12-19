package main

import (
	"os"
	"path/filepath"
	"testing"
)

// BUG-1396, card 1552: on an exFAT (or FAT, or network) music drive a Mac writes a 4 KB "._" note beside every song.
// Its name ends like the song's, so a check by ending alone took it for one: the MusicBrainz walk, the change check
// and the "is there music here" look all counted it. None of them may.
func TestMacDriveNoteIsNeverASong(t *testing.T) {
	for _, p := range []string{
		"/Volumes/Music/Cassette/A/B/._01 - Song.flac",
		"A/B/._01 - Song.mp3",
		"._x.m4a",
		"A/._x.aac",
	} {
		if isLibraryAudio(p) || isSupportedAudio(p) || isReadOnlyAudio(p) {
			t.Errorf("%q counted as a song", p)
		}
	}
	for _, p := range []string{"/m/A/B/01 - Song.flac", "/m/A/._B/01.mp3", "/m/A/.x.m4a"} {
		if !isLibraryAudio(p) {
			t.Errorf("%q no longer counted as a song", p)
		}
	}

	root := t.TempDir()
	album := filepath.Join(root, "Artist", "Album")
	if err := os.MkdirAll(album, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(album, "._01 - Song.flac"), make([]byte, 4096), 0o644); err != nil {
		t.Fatal(err)
	}
	if holdsMusic(root) {
		t.Error("a folder holding only a Mac note counted as holding music")
	}

	prev := sidecarMusicDir
	sidecarMusicDir = root
	t.Cleanup(func() { sidecarMusicDir = prev })
	base := musicDirSignature()
	if err := os.WriteFile(filepath.Join(album, "._02 - Song.flac"), make([]byte, 4096), 0o644); err != nil {
		t.Fatal(err)
	}
	if musicDirSignature() != base {
		t.Error("a new Mac note changed the music folder's signature (the watcher would sync for it)")
	}
}
