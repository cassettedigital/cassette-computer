package main

import (
	"os"
	"path/filepath"
	"testing"
)

// BUG-1403, card 1563: the Cassette folder's move looked for a rip, then marked itself moving some lines later, and a
// rip never looked for a move: a rip begun in between remade the old folder and landed its album outside the library.
// Each now marks itself before it looks for the other, so the two never both run.
func TestARipAndAFolderMoveNeverBothRun(t *testing.T) {
	t.Cleanup(func() { moveBusy.Store(false); ripActive.Store(false) })

	// a move marked first: no rip starts, and the rip's mark is taken back
	moveBusy.Store(true)
	if claimRip() {
		t.Fatal("a rip started while the folder was moving")
	}
	if ripActive.Load() {
		t.Fatal("a refused rip stayed marked, and would hold every later rip and move")
	}
	moveBusy.Store(false)

	// a rip marked first: no move starts, and the move's mark is taken back
	ripActive.Store(true)
	if claimMove() {
		t.Fatal("the folder began moving while a disc ripped")
	}
	if folderMoveActive() {
		t.Fatal("a refused move stayed marked, and would hold every later rip and add")
	}
	ripActive.Store(false)

	// neither: each goes
	if !claimRip() {
		t.Fatal("a rip with no move was refused")
	}
	ripActive.Store(false)
	if !claimMove() {
		t.Fatal("a move with no rip was refused")
	}
	moveBusy.Store(false)
}

// The whole-disc rip itself refuses while the folder moves, and makes no album folder anywhere.
func TestARipBegunAsTheFolderMovesMakesNothing(t *testing.T) {
	music := t.TempDir()
	prev := sidecarMusicDir
	sidecarMusicDir = filepath.Join(music, "Cassette")
	prevRip := currentRip.Load()
	t.Cleanup(func() { sidecarMusicDir = prev; moveBusy.Store(false); currentRip.Store(prevRip) })
	moveBusy.Store(true)
	runRipJob(&MatchedRelease{Album: "Album", AlbumArtist: "Artist", TrackCount: 1})
	if _, err := os.Stat(sidecarMusicDir); !os.IsNotExist(err) {
		t.Fatal("a rip refused for a move still made the Cassette folder again")
	}
	if ripActive.Load() {
		t.Fatal("the refused rip stayed marked")
	}
	if p := loadRip(); p.State != "error" {
		t.Fatalf("the rip panel says %q, not why the rip didn't start", p.State)
	}
}
