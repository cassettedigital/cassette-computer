package main

import (
	"bytes"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	"golang.org/x/text/unicode/norm"
)

// The fourth security read of round satellite (2026-12-13): its probes, kept.

// renameToDecomposed gives the folder or file at dir/name its decomposed spelling, as Mac OS Extended stores every
// name, through a third name (a drive that treats both spellings as one name may refuse the direct rename).
func renameToDecomposed(t *testing.T, dir, name string) {
	t.Helper()
	tmp := filepath.Join(dir, "tmp-decomposing")
	if err := os.Rename(filepath.Join(dir, norm.NFC.String(name)), tmp); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(tmp, filepath.Join(dir, norm.NFD.String(name))); err != nil {
		t.Fatal(err)
	}
}

// 1: an accented album lands on a main computer whose drive stores names decomposed, though the send listed them
// composed (as a rip's are). Before, the commit refused it and the receiving computer let its rip go.
func TestAnAccentedAlbumLandsWhereNamesAreStoredDecomposed(t *testing.T) {
	music, _, _ := sendTestMain(t)
	a, b := flacBytes(8), flacBytes(9)
	r1 := norm.NFC.String("Sigur Rós/Ágætis byrjun/01 Intro.flac")
	r2 := norm.NFC.String("Sigur Rós/Ágætis byrjun/02 Svefn-g-englar é.flac")
	id := "a4a4a4a4a4a4a4a4"
	if _, err := beginSend(id, []sendEntry{{Path: r1, Size: int64(len(a)), Sum: sumOf(a)}, {Path: r2, Size: int64(len(b)), Sum: sumOf(b)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, r1, bytes.NewReader(a)); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, r2, bytes.NewReader(b)); err != nil {
		t.Fatal(err)
	}
	staging := lookupSend(id).staging
	album := filepath.Join(staging, norm.NFC.String("Sigur Rós"), norm.NFC.String("Ágætis byrjun"))
	renameToDecomposed(t, album, "02 Svefn-g-englar é.flac")
	renameToDecomposed(t, filepath.Join(staging, norm.NFC.String("Sigur Rós")), "Ágætis byrjun")
	renameToDecomposed(t, staging, "Sigur Rós")
	res, err := commitSend(id)
	if err != nil {
		t.Fatalf("an accented album sent to a drive that stores names decomposed must land: %v", err)
	}
	if res.Landed != 2 {
		t.Fatalf("landed %d, want 2", res.Landed)
	}
	for rel, want := range map[string][]byte{r1: a, r2: b} {
		got, err := os.ReadFile(filepath.Join(music, filepath.FromSlash(rel)))
		if err != nil || !bytes.Equal(got, want) {
			t.Fatalf("%s isn't whole where it was listed: %v", rel, err)
		}
	}
}

// 1: two listed names that are one name composed are one place on a Mac drive, so a send can't list both.
func TestBeginRefusesOneNameSpelledTwoWays(t *testing.T) {
	_, _, _ = sendTestMain(t)
	song := flacBytes(8)
	composed, decomposed := norm.NFC.String("Björk/Debut/01.flac"), norm.NFD.String("Björk/Debut/01.flac")
	if composed == decomposed {
		t.Fatal("the two spellings must differ for this test")
	}
	_, err := beginSend("a5a5a5a5a5a5a5a5", []sendEntry{{Path: composed, Size: int64(len(song)), Sum: sumOf(song)}, {Path: decomposed, Size: int64(len(song)), Sum: sumOf(song)}})
	if err == nil || !strings.Contains(err.Error(), "listed twice") {
		t.Fatalf("one name in two spellings must be refused at begin: %v", err)
	}
}

// 1: a staging folder holding both spellings of one listed name never lands either twice.
func TestOneSongArrivingInTwoSpellingsIsRefused(t *testing.T) {
	_, _, _ = sendTestMain(t)
	song := flacBytes(8)
	rel := norm.NFC.String("Björk/Debut/01 Human Behaviour.flac")
	id := "a6a6a6a6a6a6a6a6"
	if _, err := beginSend(id, []sendEntry{{Path: rel, Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, rel, bytes.NewReader(song)); err != nil {
		t.Fatal(err)
	}
	staging := lookupSend(id).staging
	other := filepath.Join(staging, norm.NFD.String("Björk"), "Debut", "01 Human Behaviour.flac")
	if err := os.MkdirAll(filepath.Dir(other), 0o755); err != nil {
		t.Fatal(err)
	}
	if exists(other) {
		t.Skip("this drive treats both spellings as one name")
	}
	if err := os.WriteFile(other, song, 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := commitSend(id); err == nil {
		t.Fatal("a song that arrived in two spellings must be refused, not landed twice")
	}
}

// 2: a copy across drives whose placing fails and whose removal fails (its drive going) keeps its note, so the next
// start takes it away.
func TestAPulledDriveKeepsTheCopysNote(t *testing.T) {
	music, _, _ := sendTestMain(t)
	album := filepath.Join(music, "A")
	if err := os.MkdirAll(album, 0o755); err != nil {
		t.Fatal(err)
	}
	src := filepath.Join(t.TempDir(), "s.flac")
	if err := os.WriteFile(src, flacBytes(8), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(album, 0o755) })
	calls := 0
	linkFile = func(o, n string) error {
		calls++
		if calls == 1 {
			return &os.LinkError{Op: "link", Old: o, New: n, Err: syscall.EXDEV}
		}
		// the drive goes: the album folder can't be written any more
		_ = os.Chmod(album, 0o555)
		return &os.LinkError{Op: "link", Old: o, New: n, Err: syscall.EIO}
	}
	if _, err := moveNoReplace(src, filepath.Join(album, "01.flac")); err == nil {
		t.Fatal("the move must fail")
	}
	_ = os.Chmod(album, 0o755)
	var parts []string
	entries, _ := os.ReadDir(album)
	for _, e := range entries {
		if strings.HasPrefix(e.Name(), sendPartPrefix) {
			parts = append(parts, e.Name())
		}
	}
	notes, _ := os.ReadDir(sendPartsDir())
	if len(parts) == 0 {
		t.Fatal("this test needs the copy to stay")
	}
	if len(notes) != len(parts) {
		t.Fatalf("a copy that stayed must keep its note: copies %v, notes %d", parts, len(notes))
	}
	sweepSendParts()
	if entries, _ := os.ReadDir(album); len(entries) != 0 {
		t.Fatalf("the next start must take the copy away: %v", entries)
	}
}

// 2: a copy that can't even be made because its album's folder is away keeps its note: the folder may be a drive
// that comes back with a copy in it.
func TestACopyWhoseFolderIsAwayKeepsItsNote(t *testing.T) {
	_, _, _ = sendTestMain(t)
	src := filepath.Join(t.TempDir(), "s.flac")
	if err := os.WriteFile(src, flacBytes(8), 0o644); err != nil {
		t.Fatal(err)
	}
	away := filepath.Join(t.TempDir(), "Volumes", "Gone", "Music", "A", "01.flac")
	if _, _, err := copyBeside(src, away); err == nil {
		t.Fatal("a copy into a folder that isn't there must fail")
	}
	if notes, _ := os.ReadDir(sendPartsDir()); len(notes) != 1 {
		t.Fatalf("its note must stay while the folder is away: %d notes", len(notes))
	}
}

// 2: dropSendPart forgets a note only once its copy is surely gone.
func TestACopysNoteGoesOnlyWithTheCopy(t *testing.T) {
	_, _, _ = sendTestMain(t)
	dir := t.TempDir()
	note := func(name string) string {
		n, err := noteSendPart(name)
		if err != nil {
			t.Fatal(err)
		}
		return n
	}
	// removed: the note goes
	part := filepath.Join(dir, sendPartPrefix+"aa"+sendPartExt)
	_ = os.WriteFile(part, []byte("x"), 0o644)
	n := note(part)
	dropSendPart(part, n)
	if exists(part) || exists(n) {
		t.Fatal("a copy removed takes its note with it")
	}
	// not there, its folder here: the note goes
	n = note(part)
	dropSendPart(part, n)
	if exists(n) {
		t.Fatal("a copy that isn't there, in a folder that is, takes its note with it")
	}
	// its folder away: the note stays
	gone := filepath.Join(dir, "gone", sendPartPrefix+"bb"+sendPartExt)
	n = note(gone)
	dropSendPart(gone, n)
	if !exists(n) {
		t.Fatal("a copy whose folder is away keeps its note")
	}
	// it won't go: the note stays
	shut := filepath.Join(dir, "shut")
	_ = os.Mkdir(shut, 0o755)
	stuck := filepath.Join(shut, sendPartPrefix+"cc"+sendPartExt)
	_ = os.WriteFile(stuck, []byte("x"), 0o644)
	_ = os.Chmod(shut, 0o555)
	t.Cleanup(func() { _ = os.Chmod(shut, 0o755) })
	n = note(stuck)
	dropSendPart(stuck, n)
	if !exists(stuck) {
		t.Skip("this computer removed a file from a folder it can't write (running as root?)")
	}
	if !exists(n) {
		t.Fatal("a copy that won't go keeps its note")
	}
}

// 3: a send that begins after the sweep read the list of sends, and stages before it looks in the place, is never
// thrown away.
func TestASweepNeverTakesASendThatBeganDuringIt(t *testing.T) {
	_, _, _ = sendTestMain(t)
	song := flacBytes(8)
	first := "a2a2a2a2a2a2a2a2"
	if _, err := beginSend(first, []sendEntry{{Path: "Y/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(first, "Y/01.flac", bytes.NewReader(song)); err != nil {
		t.Fatal(err)
	}
	// hold the staging choice's lock, so the sweep stops between reading the list of sends and looking in the place
	stagingRoot.Lock()
	var wg sync.WaitGroup
	wg.Add(1)
	go func() { defer wg.Done(); sweepSends() }()
	time.Sleep(50 * time.Millisecond)
	// a send begins and stages in between, as beginSend and uploadSend would (both need the lock held here)
	id := "b3b3b3b3b3b3b3b3"
	root := stagingRoot.root
	nb := &sendBatch{staging: filepath.Join(root, id), files: map[string]int64{"Z/01.flac": int64(len(song))}, skip: map[string]string{},
		sums: map[string]string{"Z/01.flac": sumOf(song)}, folders: []string{sendFolderKey(filepath.Join(sidecarMusicDir, "Z", "01.flac"))},
		need: int64(len(song)), arrived: map[string]bool{}, touched: time.Now()}
	nb.set("staged")
	sendBatches.Lock()
	sendBatches.m[id] = nb
	sendBatches.Unlock()
	staged := filepath.Join(root, id, "Z", "01.flac")
	if err := os.MkdirAll(filepath.Dir(staged), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(staged, song, 0o644); err != nil {
		t.Fatal(err)
	}
	nb.arrived["Z/01.flac"] = true
	nb.staged.Add(int64(len(song)))
	stagingRoot.Unlock()
	wg.Wait()
	if !exists(staged) {
		t.Fatal("the sweep threw away a send that began after it read the list of sends")
	}
	if res, err := commitSend(id); err != nil || res.Landed != 1 {
		t.Fatalf("that send must land: %+v %v", res, err)
	}
}

// 4: the sweeps touch only names the hub makes in a place a send waits: a send's folder (its id), the Mac's note
// beside it, an old place test.
func TestSweepsTouchOnlyWhatTheyMake(t *testing.T) {
	_, _, _ = sendTestMain(t)
	root := t.TempDir()
	id := "d1d1d1d1d1d1d1d1"
	keep := []string{"Cassette/A/01.flac", "notes.txt", "deadbeef", ".DS_Store", "._Cassette"}
	gone := []string{id + "/X/01.flac", "._" + id, ".probe-1234"}
	for _, rel := range append(append([]string{}, keep...), gone...) {
		p := filepath.Join(root, filepath.FromSlash(rel))
		_ = os.MkdirAll(filepath.Dir(p), 0o755)
		if err := os.WriteFile(p, []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	old := time.Now().Add(-2 * time.Minute)
	_ = os.Chtimes(filepath.Join(root, ".probe-1234"), old, old)
	if sweepStaging(root, nil) {
		t.Fatal("a place with things the hub didn't make isn't empty")
	}
	for _, rel := range keep {
		if !exists(filepath.Join(root, filepath.FromSlash(rel))) {
			t.Fatalf("the sweep took %s, which the hub never makes", rel)
		}
	}
	for _, rel := range gone {
		if exists(filepath.Join(root, strings.Split(rel, "/")[0])) {
			t.Fatalf("the sweep must take %s", rel)
		}
	}
}

// 4: a Cassette folder inside a place a send may wait is never a place a send waits, and the start sweep leaves it.
func TestAMusicFolderInsideAPlaceIsNeverSwept(t *testing.T) {
	_, _, _ = sendTestMain(t)
	data := sidecarDataDir
	music := filepath.Join(data, "incoming", "Cassette")
	song := filepath.Join(music, "A", "01.flac")
	if err := os.MkdirAll(filepath.Dir(song), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(song, flacBytes(8), 0o644); err != nil {
		t.Fatal(err)
	}
	sidecarMusicDir = music
	for _, root := range stagingCandidates(filepath.Clean(music), filepath.Clean(data)) {
		if pathWithin(realPath(root), realPath(music)) {
			t.Fatalf("%s holds the music folder, so it is never a place a send waits", root)
		}
	}
	sweepStagingAtStart()
	if !exists(song) {
		t.Fatal("the start sweep took a song from the music folder")
	}
}

// 4: a Cassette folder that is the folder of copy notes keeps every song at its top.
func TestTheNotesSweepTakesOnlyItsNotes(t *testing.T) {
	_, _, _ = sendTestMain(t)
	music := sendPartsDir()
	if err := os.MkdirAll(music, 0o755); err != nil {
		t.Fatal(err)
	}
	sidecarMusicDir = music
	song := filepath.Join(music, "lone.flac")
	if err := os.WriteFile(song, flacBytes(8), 0o644); err != nil {
		t.Fatal(err)
	}
	sweepStagingAtStart()
	if !exists(song) {
		t.Fatal("the notes sweep took a song that isn't a note")
	}
}

// 4: the Cassette folder never moves into the hub's own data folder, or onto it. Each place is one a move that wrongly
// starts can't use (a folder it can't write), so it fails at once instead of moving the test's music folder.
func TestTheMoveRefusesTheDataFolder(t *testing.T) {
	_, _, _ = sendTestMain(t)
	prevState := liveState
	liveState = &SidecarState{}
	t.Cleanup(func() { liveState = prevState; moveBusy.Store(false) })
	// inside the data folder
	shut := filepath.Join(sidecarDataDir, "shut")
	if err := os.Mkdir(shut, 0o555); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(shut, 0o755) })
	// the data folder itself: an empty one named Cassette, chosen through the folder that holds it
	holder := t.TempDir()
	data := filepath.Join(holder, "Cassette")
	if err := os.Mkdir(data, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(holder, 0o555); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(holder, 0o755) })
	for _, c := range []struct{ data, to string }{{sidecarDataDir, filepath.Join(shut, "Music")}, {data, holder}} {
		sidecarDataDir = c.data
		rec := httptest.NewRecorder()
		handleLibraryFoldersMove(rec, httptest.NewRequest(http.MethodPost, "/api/library/folders/move", strings.NewReader(`{"path":"`+c.to+`"}`)))
		for i := 0; i < 50 && folderMoveActive(); i++ {
			time.Sleep(20 * time.Millisecond) // a move that wrongly started fails at once
		}
		if rec.Code == http.StatusOK {
			t.Fatalf("a move to %s (the data folder %s) must say no: %s", c.to, c.data, rec.Body.String())
		}
		if !strings.Contains(rec.Body.String(), "keeps its own files") {
			t.Fatalf("a move to %s must say why: %d %s", c.to, rec.Code, rec.Body.String())
		}
	}
}

// exFATRemoval stands in for macOS's exFAT, seen on the real run's drive: a name the hub made composed is listed
// decomposed, found by either spelling, and removed only by the composed one.
func exFATRemoval(t *testing.T) {
	if runtime.GOOS != "darwin" {
		// The spelling rule is macOS's exFAT driver's; Linux removes a name by the bytes it lists, so the case
		// this stands in for never arises there, and the stand-in would refuse what Linux's disk allows.
		t.Skip("macOS's exFAT spelling rule")
	}
	prev := removeName
	t.Cleanup(func() { removeName = prev })
	removeName = func(dir *os.Root, name string) error {
		if !norm.NFC.IsNormalString(name) {
			return &fs.PathError{Op: "remove", Path: name, Err: syscall.ENOENT}
		}
		return dir.Remove(name)
	}
}

// stageAccented begins and stages an accented album, its names then listed decomposed as macOS's exFAT lists them.
func stageAccented(t *testing.T, id, album string) *sendBatch {
	t.Helper()
	a, b := flacBytes(8), flacBytes(9)
	r1, r2 := norm.NFC.String("Sigur Rós/"+album+"/01 Glósóli.flac"), norm.NFC.String("Sigur Rós/"+album+"/02 Hoppípolla.flac")
	if _, err := beginSend(id, []sendEntry{{Path: r1, Size: int64(len(a)), Sum: sumOf(a)}, {Path: r2, Size: int64(len(b)), Sum: sumOf(b)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, r1, bytes.NewReader(a)); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, r2, bytes.NewReader(b)); err != nil {
		t.Fatal(err)
	}
	bt := lookupSend(id)
	artist := filepath.Join(bt.staging, norm.NFC.String("Sigur Rós"))
	renameToDecomposed(t, filepath.Join(artist, norm.NFC.String(album)), "01 Glósóli.flac")
	renameToDecomposed(t, filepath.Join(artist, norm.NFC.String(album)), "02 Hoppípolla.flac")
	renameToDecomposed(t, bt.staging, "Sigur Rós")
	return bt
}

// leftUnder counts everything under root, folders too.
func leftUnder(root string) (n int) {
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err == nil && p != root {
			n++
		}
		return nil
	})
	return n
}

// 1, on exFAT: an accented send leaves nothing where it waited, landed or stopped. Before, its folder (and the songs
// of one that stopped) stayed on the person's music drive for good: nothing could remove them by their listed names.
func TestAnAccentedSendLeavesNothingWhereItWaited(t *testing.T) {
	music, _, _ := sendTestMain(t)
	exFATRemoval(t)
	landed := stageAccented(t, "e1e1e1e1e1e1e1e1", "Takk")
	if res, err := commitSend("e1e1e1e1e1e1e1e1"); err != nil || res.Landed != 2 {
		t.Fatalf("the accented album must land: %+v %v", res, err)
	}
	if exists(landed.staging) {
		t.Fatalf("a landed send left %d things where it waited", leftUnder(landed.staging)+1)
	}
	if !exists(filepath.Join(music, norm.NFC.String("Sigur Rós/Takk/02 Hoppípolla.flac"))) {
		t.Fatal("the album must be in the music folder")
	}
	// one that stopped mid-send: the hub's next start takes it away
	stopped := stageAccented(t, "e2e2e2e2e2e2e2e2", "Kveikur")
	sendBatches.Lock()
	sendBatches.m = map[string]*sendBatch{}
	sendBatches.Unlock()
	sweepStagingAtStart()
	if exists(stopped.staging) {
		t.Fatalf("the start left %d things of a stopped accented send where it waited", leftUnder(stopped.staging)+1)
	}
	// one taken back
	aborted := stageAccented(t, "e3e3e3e3e3e3e3e3", "Valtari")
	if err := abortSend("e3e3e3e3e3e3e3e3"); err != nil {
		t.Fatal(err)
	}
	if exists(aborted.staging) {
		t.Fatalf("a send taken back left %d things where it waited", leftUnder(aborted.staging)+1)
	}
}
