package main

import (
	"bytes"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// The navigator's short check of the fourth read's fixes (2026-12-13): its probes, kept.

func writeSong(t *testing.T, p string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte("the person's song"), 0o644); err != nil {
		t.Fatal(err)
	}
}

// 1. Removing a send's folder never follows a link: not one already there, and not a folder swapped for one while the
// removal runs. Before, each name was removed by its path, and a folder swapped for a link to the music folder mid-way
// took the person's song with it.
func TestARemovalNeverFollowsAFolderSwappedForALink(t *testing.T) {
	base := t.TempDir()
	music := filepath.Join(base, "Music")
	song := filepath.Join(music, "b.flac")
	writeSong(t, song)
	staging := filepath.Join(base, "incoming", "efefefefefefefef")
	writeSong(t, filepath.Join(staging, "A", "a.flac"))
	writeSong(t, filepath.Join(staging, "A", "b.flac"))
	if err := os.Symlink(music, filepath.Join(staging, "already")); err != nil {
		t.Skipf("this computer can't make links: %v", err)
	}
	prev := removeName
	t.Cleanup(func() { removeName = prev })
	swapped := false
	removeName = func(dir *os.Root, name string) error {
		if !swapped && name == "a.flac" {
			swapped = true
			if err := os.Rename(filepath.Join(staging, "A"), filepath.Join(base, "A.moved")); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(music, filepath.Join(staging, "A")); err != nil {
				t.Fatal(err)
			}
		}
		return dir.Remove(name)
	}
	_ = removeTree(staging)
	if !swapped {
		t.Fatal("the folder was never swapped")
	}
	if _, err := os.Stat(song); err != nil {
		t.Fatalf("a removal followed a link into the music folder: its song is gone (%v)", err)
	}
	if _, err := os.Lstat(staging); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("the send's folder must still go, links and all: %v", err)
	}
}

// 1. A folder that is something else by the time it is opened (here, another folder) is left as it is.
func TestAFolderSwappedAfterItWasLookedAtIsLeft(t *testing.T) {
	base := t.TempDir()
	writeSong(t, filepath.Join(base, "send", "a.flac"))
	writeSong(t, filepath.Join(base, "other", "b.flac"))
	dir, err := os.OpenRoot(base)
	if err != nil {
		t.Fatal(err)
	}
	defer dir.Close()
	looked, err := dir.Lstat("other") // as if "send" was looked at, then swapped
	if err != nil {
		t.Fatal(err)
	}
	if err := emptyFolderIn(dir, "send", looked); !errors.Is(err, errFolderSwapped) {
		t.Fatalf("a folder that isn't the one looked at must be left: %v", err)
	}
	for _, p := range []string{filepath.Join(base, "send", "a.flac"), filepath.Join(base, "other", "b.flac")} {
		if _, err := os.Stat(p); err != nil {
			t.Fatalf("%s must stay: %v", p, err)
		}
	}
}

// 2. Two names that differ only in case are one place on a Mac or Windows drive, so a send can't list both (a drop
// from a receiving computer on Linux can carry them). Before, begin took both, the second upload took the first's
// place in staging, and the commit refused the send.
func TestBeginRefusesTwoNamesThatDifferOnlyInCase(t *testing.T) {
	_, _, _ = sendTestMain(t)
	a, b := flacBytes(8), flacBytes(9)
	_, err := beginSend("1a1a1a1a1a1a1a1a", []sendEntry{
		{Path: "Artist/Album/01 Song.flac", Size: int64(len(a)), Sum: sumOf(a)},
		{Path: "Artist/album/01 song.flac", Size: int64(len(b)), Sum: sumOf(b)},
	})
	if err == nil || !strings.Contains(err.Error(), "listed twice") {
		t.Fatalf("two names that differ only in case must be refused at begin: %v", err)
	}
}

// 3. The Cassette folder never moves to where sends wait (an empty or not yet made ".cassette-incoming" beside it),
// so a send's folder never ends up inside the music folder.
func TestTheMoveRefusesWhereSendsWait(t *testing.T) {
	_, _, _ = sendTestMain(t)
	prevState := liveState
	liveState = &SidecarState{}
	t.Cleanup(func() { liveState = prevState; moveBusy.Store(false) })
	holder := t.TempDir()
	sidecarMusicDir = filepath.Join(holder, "Music")
	writeSong(t, filepath.Join(sidecarMusicDir, "a.flac"))
	made := filepath.Join(t.TempDir(), "elsewhere")
	if err := os.Mkdir(made, 0o755); err != nil {
		t.Fatal(err)
	}
	stagingUsed(made) // a place a send waited this run
	for _, c := range []struct {
		to   string
		made bool
	}{{filepath.Join(holder, ".cassette-incoming"), false}, {filepath.Join(holder, ".cassette-incoming"), true}, {filepath.Join(made, "Music"), true}} {
		if c.made {
			_ = os.Mkdir(filepath.Dir(c.to), 0o755)
			_ = os.Mkdir(c.to, 0o755)
		}
		// a move that wrongly starts fails at once: nothing can be made or moved beside the music folder
		for _, d := range []string{holder, made} {
			if err := os.Chmod(d, 0o555); err != nil {
				t.Fatal(err)
			}
		}
		rec := httptest.NewRecorder()
		handleLibraryFoldersMove(rec, httptest.NewRequest(http.MethodPost, "/api/library/folders/move", strings.NewReader(`{"path":"`+c.to+`"}`)))
		for i := 0; i < 50 && folderMoveActive(); i++ {
			time.Sleep(20 * time.Millisecond)
		}
		for _, d := range []string{holder, made} {
			_ = os.Chmod(d, 0o755)
		}
		if rec.Code == http.StatusOK {
			t.Fatalf("a move to %s (made: %v) must say no: %s", c.to, c.made, rec.Body.String())
		}
		if !strings.Contains(rec.Body.String(), "your other computers waits") {
			t.Fatalf("a move to %s (made: %v) must say why: %d %s", c.to, c.made, rec.Code, rec.Body.String())
		}
	}
}

// 3. When the music folder holds a send's folder anyway (moved over it after the send began), nothing more arrives
// there and nothing lands from there; what is there stays as it is.
func TestASendNeverLandsFromInsideTheMusicFolder(t *testing.T) {
	_, _, _ = sendTestMain(t)
	a, b, c := flacBytes(7), flacBytes(8), flacBytes(9)
	whole, half := "2b2b2b2b2b2b2b2b", "3c3c3c3c3c3c3c3c"
	r0, r1, r2 := "Artist/Whole/01 All.flac", "Artist/Half/01 One.flac", "Artist/Half/02 Two.flac"
	if _, err := beginSend(whole, []sendEntry{{Path: r0, Size: int64(len(a)), Sum: sumOf(a)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(whole, r0, bytes.NewReader(a)); err != nil {
		t.Fatal(err)
	}
	if _, err := beginSend(half, []sendEntry{{Path: r1, Size: int64(len(b)), Sum: sumOf(b)}, {Path: r2, Size: int64(len(c)), Sum: sumOf(c)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(half, r1, bytes.NewReader(b)); err != nil {
		t.Fatal(err)
	}
	wholeAt, halfAt := lookupSend(whole).staging, lookupSend(half).staging
	sidecarMusicDir = filepath.Dir(wholeAt) // the person moved the Cassette folder over where sends wait
	if err := uploadSend(half, r2, bytes.NewReader(c)); err == nil || !strings.Contains(err.Error(), errWaitsInMusic.Error()) {
		t.Fatalf("nothing may arrive inside the music folder: %v", err)
	}
	if _, err := os.Stat(filepath.Join(halfAt, filepath.FromSlash(r2))); err == nil {
		t.Fatal("a song arrived inside the music folder")
	}
	if _, err := commitSend(whole); err == nil || !strings.Contains(err.Error(), errWaitsInMusic.Error()) {
		t.Fatalf("a whole send may not land from inside the music folder: %v", err)
	}
	if _, err := os.Stat(filepath.Join(sidecarMusicDir, filepath.FromSlash(r0))); err == nil {
		t.Fatal("a song landed from inside the music folder")
	}
	for _, p := range []string{filepath.Join(wholeAt, filepath.FromSlash(r0)), filepath.Join(halfAt, filepath.FromSlash(r1))} {
		if _, err := os.Stat(p); err != nil {
			t.Fatalf("what was in the music folder must stay as it is: %v", err)
		}
	}
}
