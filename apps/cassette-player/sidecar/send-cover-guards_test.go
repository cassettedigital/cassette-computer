package main

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The guards on a sent cover (BUG-1613, card #1903, the hostile review of 45b28ae78): each has a test that fails when
// that guard alone is taken away.

func coverEntry(rel string, pic []byte) sendEntry {
	return sendEntry{Path: rel, Size: int64(len(pic)), Sum: sumOf(pic)}
}

// stageSend begins a send of songs (16-byte FLACs) and covers, and uploads every one of them.
func stageSend(t *testing.T, id string, songs []string, covers map[string][]byte) {
	t.Helper()
	entries := make([]sendEntry, 0, len(songs)+len(covers))
	for _, s := range songs {
		entries = append(entries, sendEntry{Path: s, Size: 16, Sum: sum16})
	}
	for rel, pic := range covers {
		entries = append(entries, coverEntry(rel, pic))
	}
	told, err := beginSend(id, entries)
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range songs {
		if err := uploadSend(id, s, bytes.NewReader(flacBytes(8))); err != nil {
			t.Fatal(err)
		}
	}
	for rel, pic := range covers {
		if _, has := told[rel]; has {
			continue
		}
		if err := uploadSend(id, rel, bytes.NewReader(pic)); err != nil {
			t.Fatal(err)
		}
	}
}

// A drop the window takes (2000 songs over two albums) still goes with a cover for each album: covers count against
// neither the songs' file limit nor their bytes.
func TestCoversNeverCountAgainstASendsLimits(t *testing.T) {
	music, _, link := sendTestMain(t)
	fillNow(t)
	prevSync := journalSync
	t.Cleanup(func() { journalSync = prevSync })
	journalSync = func(*os.File) error { return nil } // 2000 flushes of the commit's note are slow, and not the point
	src := t.TempDir()
	for i := 0; i < sendMaxFiles; i++ {
		album := "One"
		if i%2 == 1 {
			album = "Two"
		}
		p := filepath.Join(src, album, fmt.Sprintf("%04d.flac", i))
		_ = os.MkdirAll(filepath.Dir(p), 0o755)
		if err := os.WriteFile(p, flacBytes(8), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	_ = os.WriteFile(filepath.Join(src, "One", "cover.jpg"), jpegBytes, 0o644)
	_ = os.WriteFile(filepath.Join(src, "Two", "cover.png"), pngBytes, 0o644)
	files, err := sendFilesFor([]string{filepath.Join(src, "One"), filepath.Join(src, "Two")})
	if err != nil || len(files) != sendMaxFiles {
		t.Fatalf("the window takes this drop: %d %v", len(files), err)
	}
	res, err := sendVia(link, files, nil)
	if err != nil || res.Landed != sendMaxFiles {
		t.Fatalf("2000 songs and their covers must go: %+v %v", res, err)
	}
	if !exists(filepath.Join(music, "One", "cover.jpg")) || !exists(filepath.Join(music, "Two", "cover.png")) {
		t.Fatal("each album's cover must land")
	}

	// songs at exactly one send's bytes, and a cover beside them
	var entries []sendEntry
	per := sendMaxBytes / 64
	for i := 0; i < 64; i++ {
		entries = append(entries, sendEntry{Path: fmt.Sprintf("Big/%02d.flac", i), Size: per, Sum: sum16})
	}
	entries = append(entries, coverEntry("Big/cover.jpg", jpegBytes))
	if _, err := beginSend("b1b1b1b1b1b1b1b1", entries); err != nil {
		t.Fatalf("a cover never pushes a send past its bytes: %v", err)
	}
}

// Covers past one send's allowance stay behind, and the songs go anyway.
func TestCoversPastTheAllowanceStayBehind(t *testing.T) {
	prev := sendMaxCoverTotal
	t.Cleanup(func() { sendMaxCoverTotal = prev })
	sendMaxCoverTotal = int64(len(jpegBytes))
	src := t.TempDir()
	for _, a := range []string{"A", "B"} {
		writeTaggedFLAC(t, filepath.Join(src, a, "01.flac"), "One", "r")
		_ = os.WriteFile(filepath.Join(src, a, "cover.jpg"), jpegBytes, 0o644)
	}
	songs, _ := sendFilesFor([]string{filepath.Join(src, "A"), filepath.Join(src, "B")})
	if covers := folderCoversFor(songs); len(covers) != 1 {
		t.Fatalf("only what fits the allowance goes, got %+v", covers)
	}
}

// placeSentCover's own check: a cover goes only into a folder this commit made. Here the folder turns up (with no
// picture) between the send's start and its commit.
func TestCoverOnlyIntoAFolderThisCommitMade(t *testing.T) {
	music, _, _ := sendTestMain(t)
	handed := fillNow(t)
	stageSend(t, "d1d1d1d1d1d1d1d1", []string{"Late/01.flac"}, map[string][]byte{"Late/cover.jpg": jpegBytes})
	_ = os.MkdirAll(filepath.Join(music, "Late"), 0o755)
	if res, err := commitSend("d1d1d1d1d1d1d1d1"); err != nil || res.Landed != 1 {
		t.Fatalf("commit: %+v %v", res, err)
	}
	if exists(filepath.Join(music, "Late", "cover.jpg")) {
		t.Fatal("a folder that appeared before the commit isn't the send's: no cover goes in")
	}
	if len(*handed) != 0 {
		t.Fatalf("and nothing is filled there: %v", *handed)
	}
}

// A folder someone else makes in the moment between the commit looking and making answers "exists", and so it isn't
// the send's.
func TestFolderMadeByAnotherInTheSameMomentIsNotTheSends(t *testing.T) {
	music, _, _ := sendTestMain(t)
	handed := fillNow(t)
	prev := mkdirStep
	t.Cleanup(func() { mkdirStep = prev })
	theirs := filepath.Join(music, "Same")
	mkdirStep = func(d string) {
		if filepath.Clean(d) == filepath.Clean(theirs) {
			_ = os.Mkdir(d, 0o755) // Finder, a drop-in, a rip
		}
	}
	stageSend(t, "d2d2d2d2d2d2d2d2", []string{"Same/01.flac"}, map[string][]byte{"Same/cover.jpg": jpegBytes})
	if res, err := commitSend("d2d2d2d2d2d2d2d2"); err != nil || res.Landed != 1 {
		t.Fatalf("commit: %+v %v", res, err)
	}
	if exists(filepath.Join(theirs, "cover.jpg")) || len(*handed) != 0 {
		t.Fatalf("a folder another made is never the send's: cover %v, filled %v", exists(filepath.Join(theirs, "cover.jpg")), *handed)
	}
}

// The begin-time check: a cover for a folder already here is told "kept", and never staged.
func TestBeginKeepsAFolderAlreadyHere(t *testing.T) {
	music, _, _ := sendTestMain(t)
	_ = os.MkdirAll(filepath.Join(music, "Here"), 0o755)
	told, err := beginSend("d3d3d3d3d3d3d3d3", []sendEntry{{Path: "Here/01.flac", Size: 16, Sum: sum16}, coverEntry("Here/cover.jpg", jpegBytes)})
	if err != nil {
		t.Fatal(err)
	}
	if told["Here/cover.jpg"] != "kept" {
		t.Fatalf("the sender is told the folder keeps what it has, got %v", told)
	}
	if _, staged := lookupSend("d3d3d3d3d3d3d3d3").files["Here/cover.jpg"]; staged {
		t.Fatal("a cover for a folder already here is never staged")
	}
}

// The existing-picture check: a picture that turns up in the send's own folder mid-commit stays the only one.
func TestCoverNeverJoinsAPictureAlreadyThere(t *testing.T) {
	music, _, _ := sendTestMain(t)
	prev := commitStep
	t.Cleanup(func() { commitStep = prev })
	theirs := filepath.Join(music, "Pic", "Folder.png")
	commitStep = func(i int) {
		if i == 1 { // the folder is the send's by now: its first song made it
			_ = os.WriteFile(theirs, pngBytes, 0o644)
		}
	}
	stageSend(t, "d4d4d4d4d4d4d4d4", []string{"Pic/01.flac", "Pic/02.flac"}, map[string][]byte{"Pic/cover.jpg": jpegBytes})
	if res, err := commitSend("d4d4d4d4d4d4d4d4"); err != nil || res.Landed != 2 {
		t.Fatalf("commit: %+v %v", res, err)
	}
	if exists(filepath.Join(music, "Pic", "cover.jpg")) {
		t.Fatal("a sent cover never goes in beside a picture already there")
	}
	if got, _ := os.ReadFile(theirs); !bytes.Equal(got, pngBytes) {
		t.Fatal("the picture there is untouched")
	}
}

// The 64 MB check at the start of a send.
func TestBeginRefusesACoverPastItsSize(t *testing.T) {
	_, _, _ = sendTestMain(t)
	_, err := beginSend("d5d5d5d5d5d5d5d5", []sendEntry{{Path: "Huge/01.flac", Size: 16, Sum: sum16},
		{Path: "Huge/cover.jpg", Size: sendMaxCoverBytes + 1, Sum: sum16}})
	if err == nil || !strings.Contains(err.Error(), "cover's size") {
		t.Fatalf("a cover past 64 MB must be refused, got %v", err)
	}
}

// An oversized cover as it arrives: past the cap, it never lands. The sender leaves one behind too.
func TestOversizedCoverNeverLands(t *testing.T) {
	prev := sendMaxCoverBytes
	t.Cleanup(func() { sendMaxCoverBytes = prev })
	sendMaxCoverBytes = int64(len(pngBytes)) - 1
	root := t.TempDir()
	if why := landCoverUnder(root, "A/cover.png", bytes.NewReader(pngBytes)); why == "" {
		t.Fatal("a cover past the cap must be refused as it arrives")
	}
	if exists(filepath.Join(root, "A", "cover.png")) {
		t.Fatal("nothing of it lands")
	}
	src := t.TempDir()
	writeTaggedFLAC(t, filepath.Join(src, "A", "01.flac"), "One", "r")
	_ = os.WriteFile(filepath.Join(src, "A", "cover.png"), pngBytes, 0o644)
	songs, _ := sendFilesFor([]string{filepath.Join(src, "A")})
	if covers := folderCoversFor(songs); len(covers) != 0 {
		t.Fatalf("the sender leaves an oversized cover behind, got %+v", covers)
	}
}

// A cover name that tries to climb out of the music folder is refused at the start and as it lands.
func TestCoverNameNeverClimbsOut(t *testing.T) {
	music, _, _ := sendTestMain(t)
	if _, err := beginSend("d6d6d6d6d6d6d6d6", []sendEntry{{Path: "A/01.flac", Size: 16, Sum: sum16},
		coverEntry("A/../../cover.jpg", jpegBytes)}); err == nil {
		t.Fatal("a cover that climbs out must be refused")
	}
	root := filepath.Join(t.TempDir(), "root")
	_ = os.MkdirAll(root, 0o755)
	if why := landCoverUnder(root, "../out/cover.jpg", bytes.NewReader(jpegBytes)); why == "" {
		t.Fatal("staging must refuse a place outside its folder")
	}
	if exists(filepath.Join(filepath.Dir(root), "out")) || exists(filepath.Join(filepath.Dir(music), "cover.jpg")) {
		t.Fatal("nothing lands outside")
	}
}

// A listed cover whose bytes aren't the picture its name says is refused: a song renamed cover.jpg, a PNG called
// cover.jpg, and bytes that only start like a picture.
func TestNonPictureCoverIsRefused(t *testing.T) {
	_, _, _ = sendTestMain(t)
	for i, body := range [][]byte{flacBytes(8), pngBytes, append([]byte("BM"), bytes.Repeat([]byte{0}, 40)...),
		append([]byte{0xFF, 0xD8, 0xFF}, bytes.Repeat([]byte{1}, 40)...)} {
		id := fmt.Sprintf("e%015d", i)
		if _, err := beginSend(id, []sendEntry{{Path: "A/01.flac", Size: 16, Sum: sum16}, coverEntry("A/cover.jpg", body)}); err != nil {
			t.Fatal(err)
		}
		if err := uploadSend(id, "A/cover.jpg", bytes.NewReader(body)); err == nil {
			t.Fatalf("case %d: not a JPEG, so not a cover.jpg", i)
		}
		_ = abortSend(id)
	}
	src := t.TempDir()
	writeTaggedFLAC(t, filepath.Join(src, "A", "01.flac"), "One", "r")
	_ = os.WriteFile(filepath.Join(src, "A", "cover.jpg"), pngBytes, 0o644)
	songs, _ := sendFilesFor([]string{filepath.Join(src, "A")})
	if covers := folderCoversFor(songs); len(covers) != 0 {
		t.Fatalf("the sender never sends a picture under another kind's name, got %+v", covers)
	}
}

// An album of only M4A files gets no folder art today, so no cover goes with it from either end.
func TestM4AOnlyAlbumCarriesNoCover(t *testing.T) {
	_, _, _ = sendTestMain(t)
	src := t.TempDir()
	_ = os.MkdirAll(filepath.Join(src, "M"), 0o755)
	_ = os.WriteFile(filepath.Join(src, "M", "01.m4a"), []byte("\x00\x00\x00\x20ftypM4A \x00\x00\x00\x00"), 0o644)
	_ = os.WriteFile(filepath.Join(src, "M", "cover.jpg"), jpegBytes, 0o644)
	songs, _ := sendFilesFor([]string{filepath.Join(src, "M")})
	if len(songs) != 1 {
		t.Fatalf("the M4A is a song: %+v", songs)
	}
	if covers := folderCoversFor(songs); len(covers) != 0 {
		t.Fatalf("the sender sends no cover for an M4A album, got %+v", covers)
	}
	told, err := beginSend("d7d7d7d7d7d7d7d7", []sendEntry{{Path: "M/01.m4a", Size: 16, Sum: sum16}, coverEntry("M/cover.jpg", jpegBytes)})
	if err != nil {
		t.Fatal(err)
	}
	if told["M/cover.jpg"] != "kept" {
		t.Fatalf("the main computer takes no cover for an M4A album, got %v", told)
	}
}
