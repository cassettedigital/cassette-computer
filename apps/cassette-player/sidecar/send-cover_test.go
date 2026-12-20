package main

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"

	flacvorbis "github.com/go-flac/flacvorbis/v2"
	flac "github.com/go-flac/go-flac/v2"
)

// BUG-1613 (card #1903): an album sent from another of the account's computers lands with its cover. The founder's
// Trouble Will Find Me, 2026-12-19, arrived as thirteen songs and nothing else.

// writeTaggedFLAC writes a small FLAC naming its album and release, as a rip's songs do (rip_tags.go).
func writeTaggedFLAC(t *testing.T, path, title, releaseMBID string) {
	t.Helper()
	si := flac.MetaDataBlock{Type: flac.StreamInfo, Data: make([]byte, 34)}
	cmt := flacvorbis.New()
	for k, v := range map[string]string{
		"TITLE": title, "ARTIST": "The National", "ALBUMARTIST": "The National", "ALBUM": "Trouble Will Find Me",
		"MUSICBRAINZ_ALBUMID": releaseMBID,
	} {
		if err := cmt.Add(k, v); err != nil {
			t.Fatal(err)
		}
	}
	vc := cmt.Marshal()
	f := &flac.File{Meta: []*flac.MetaDataBlock{&si, &vc}, Frames: bytes.NewReader(flacAudio)}
	var buf bytes.Buffer
	if _, err := f.WriteTo(&buf); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
}

// fillNow runs the main computer's fill for a landed send at once, so a test sees it; it says which folders it was
// handed.
func fillNow(t *testing.T) *[]string {
	t.Helper()
	prev := afterSendLanded
	var mu sync.Mutex
	var handed []string
	afterSendLanded = func(dirs []string) {
		mu.Lock()
		handed = append(handed, dirs...)
		mu.Unlock()
		fillArrivedCovers(dirs)
	}
	t.Cleanup(func() { afterSendLanded = prev })
	return &handed
}

// coverFrom stands in for the cover a release names, and keeps every release it was asked for.
func coverFrom(t *testing.T, pic []byte) *[]*MatchedRelease {
	t.Helper()
	prev := arrivalCoverSource
	var asked []*MatchedRelease
	arrivalCoverSource = func(rel *MatchedRelease) ([]byte, string, bool, bool) {
		asked = append(asked, rel)
		if pic == nil {
			return nil, "", false, true
		}
		return pic, "image/png", true, true
	}
	t.Cleanup(func() { arrivalCoverSource = prev })
	return &asked
}

func folderArtFrom(t *testing.T, since time.Time) {
	t.Helper()
	prev := folderArtSinceNanos.Load()
	folderArtSinceNanos.Store(since.UnixNano())
	t.Cleanup(func() { folderArtSinceNanos.Store(prev) })
}

// The sender's own cover travels: a dropped album folder's picture lands beside its songs, its own name and its own
// bytes (the person's picture at its original, never resized), and it is no song in the count.
func TestSentAlbumLandsWithItsOwnCover(t *testing.T) {
	music, _, link := sendTestMain(t)
	fillNow(t)
	asked := coverFrom(t, pngBytes)
	src := filepath.Join(t.TempDir(), "The National")
	album := filepath.Join(src, "Trouble Will Find Me")
	writeTaggedFLAC(t, filepath.Join(album, "01 - I Should Live In Salt.flac"), "I Should Live In Salt", "rel-1")
	writeTaggedFLAC(t, filepath.Join(album, "02 - Demons.flac"), "Demons", "rel-1")
	if err := os.WriteFile(filepath.Join(album, "Cover.JPG"), jpegBytes, 0o644); err != nil {
		t.Fatal(err)
	}
	files, err := sendFilesFor([]string{src})
	if err != nil || len(files) != 2 {
		t.Fatalf("a drop is its songs: %v %v", files, err)
	}
	var seen []int
	res, err := sendVia(link, files, func(d int) { seen = append(seen, d) })
	if err != nil || res.Landed != 2 || res.Already != 0 || res.Kept != 0 {
		t.Fatalf("send: %+v %v", res, err)
	}
	if len(seen) != 2 || seen[1] != 2 {
		t.Fatalf("progress counts the songs only, heard %v", seen)
	}
	got, err := os.ReadFile(filepath.Join(music, "The National", "Trouble Will Find Me", "Cover.JPG"))
	if err != nil {
		t.Fatalf("the album's own cover must land beside its songs: %v", err)
	}
	if !bytes.Equal(got, jpegBytes) {
		t.Fatal("the sent cover must keep its own bytes")
	}
	if len(*asked) != 0 {
		t.Fatal("an album that brought its cover asks nobody for one")
	}
	if !exists(filepath.Join(album, "Cover.JPG")) {
		t.Fatal("the person's own cover stays where it was")
	}
}

// A sent cover never goes into a folder the main computer already had, and never replaces a picture.
func TestSentCoverNeverEntersAFolderAlreadyThere(t *testing.T) {
	music, _, link := sendTestMain(t)
	handed := fillNow(t)
	asked := coverFrom(t, pngBytes)
	folderArtFrom(t, time.Now().Add(-time.Hour))
	old := filepath.Join(music, "Old")
	if err := os.MkdirAll(old, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(old, "01.flac"), flacBytes(8), 0o644); err != nil {
		t.Fatal(err)
	}
	src := t.TempDir()
	writeTaggedFLAC(t, filepath.Join(src, "Old", "02.flac"), "Two", "rel-old")
	if err := os.WriteFile(filepath.Join(src, "Old", "cover.jpg"), jpegBytes, 0o644); err != nil {
		t.Fatal(err)
	}
	files, _ := sendFilesFor([]string{filepath.Join(src, "Old")})
	res, err := sendVia(link, files, nil)
	if err != nil || res.Landed != 1 {
		t.Fatalf("send: %+v %v", res, err)
	}
	if hasFolderCover(old) {
		t.Fatal("a folder that was already here keeps exactly what it had")
	}
	if len(*handed) != 0 || len(*asked) != 0 {
		t.Fatalf("nothing is filled in a folder that was already here: %v %v", *handed, *asked)
	}

	// a folder that turns up, with a picture of its own, between the send's start and its commit keeps that picture
	if _, err := beginSend("c0c0c0c0c0c0c0c0", []sendEntry{
		{Path: "New/01.flac", Size: 16, Sum: sum16}, {Path: "New/cover.jpg", Size: int64(len(jpegBytes)), Sum: sumOf(jpegBytes)},
	}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend("c0c0c0c0c0c0c0c0", "New/01.flac", bytes.NewReader(flacBytes(8))); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend("c0c0c0c0c0c0c0c0", "New/cover.jpg", bytes.NewReader(jpegBytes)); err != nil {
		t.Fatal(err)
	}
	_ = os.MkdirAll(filepath.Join(music, "New"), 0o755)
	_ = os.WriteFile(filepath.Join(music, "New", "Folder.png"), pngBytes, 0o644)
	if res, err := commitSend("c0c0c0c0c0c0c0c0"); err != nil || res.Landed != 1 {
		t.Fatalf("commit: %+v %v", res, err)
	}
	if exists(filepath.Join(music, "New", "cover.jpg")) {
		t.Fatal("a folder that was there by the commit keeps the picture it has")
	}
	if got, _ := os.ReadFile(filepath.Join(music, "New", "Folder.png")); !bytes.Equal(got, pngBytes) {
		t.Fatal("the person's picture is never touched")
	}
	if len(*handed) != 0 || len(*asked) != 0 {
		t.Fatalf("nothing is filled there either: %v %v", *handed, *asked)
	}
	if left, _ := os.ReadDir(sendStagingRoot()); len(left) != 0 {
		t.Fatalf("a cover that wasn't placed goes with the staging: %v", left)
	}
}

func readAllString(r *http.Request) (string, error) {
	b, err := io.ReadAll(r.Body)
	return string(b), err
}

func nopCloser(s string) io.ReadCloser { return io.NopCloser(strings.NewReader(s)) }

// A main computer from before covers is sent songs only, and takes them as it always did.
func TestOlderMainComputerIsSentSongsOnly(t *testing.T) {
	music, _, _ := sendTestMain(t)
	nd := fakeNavidrome(t)
	older := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/send/ready" {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"ok":true,"version":"0.5.62"}`))
			return
		}
		// what an older main computer refused: anything listed that isn't a song
		if r.URL.Path == "/api/send/begin" {
			body, _ := readAllString(r)
			if bytes.Contains([]byte(body), []byte(".jpg")) {
				w.WriteHeader(http.StatusBadRequest)
				_, _ = w.Write([]byte(`{"ok":false,"error":"not music"}`))
				return
			}
			r.Body = nopCloser(body)
		}
		lanSendDoor(nd, w, r)
	}))
	t.Cleanup(older.Close)
	link := &mainLink{base: older.URL, user: "cassette", pass: "secret", client: pinnedClient(pinOf(older), 0), pinned: true}
	src := t.TempDir()
	writeTaggedFLAC(t, filepath.Join(src, "A", "01.flac"), "One", "rel-a")
	_ = os.WriteFile(filepath.Join(src, "A", "cover.jpg"), jpegBytes, 0o644)
	files, _ := sendFilesFor([]string{filepath.Join(src, "A")})
	res, err := sendVia(link, files, nil)
	if err != nil || res.Landed != 1 {
		t.Fatalf("an older main computer still takes the songs: %+v %v", res, err)
	}
	if exists(filepath.Join(music, "A", "cover.jpg")) {
		t.Fatal("no cover is sent to a main computer that didn't say it takes one")
	}
}

// Where the sender had no cover, the main computer fills the folder as the new arrival it is: by the release the
// songs name, asked the way a rip asks for its disc's. The founder's case: songs with MUSICBRAINZ_ALBUMID, no picture.
func TestArrivedAlbumWithNoCoverIsFilledByItsRelease(t *testing.T) {
	if runtime.GOOS != "darwin" {
		t.Skip("folder creation times are read on macOS only")
	}
	music, _, link := sendTestMain(t)
	handed := fillNow(t)
	asked := coverFrom(t, pngBytes)
	folderArtFrom(t, time.Now().Add(-time.Minute))
	src := t.TempDir()
	const release = "c9390a60-56c7-42bb-892f-f4e5a3eb93a2"
	writeTaggedFLAC(t, filepath.Join(src, "The National", "Trouble Will Find Me", "01 - I Should Live In Salt.flac"), "I Should Live In Salt", release)
	writeTaggedFLAC(t, filepath.Join(src, "The National", "Trouble Will Find Me", "02 - Demons.flac"), "Demons", release)
	res, err := sendVia(link, treeFiles(src), nil)
	if err != nil || res.Landed != 2 {
		t.Fatalf("send: %+v %v", res, err)
	}
	dir := filepath.Join(music, "The National", "Trouble Will Find Me")
	if len(*handed) != 1 || filepath.Clean((*handed)[0]) != filepath.Clean(dir) {
		t.Fatalf("the album folder the send made is the one to fill, got %v", *handed)
	}
	if len(*asked) != 1 || (*asked)[0].ReleaseMBID != release || (*asked)[0].Album != "Trouble Will Find Me" || (*asked)[0].AlbumArtist != "The National" {
		t.Fatalf("the cover is asked by the songs' own release, got %+v", *asked)
	}
	if !hasFolderCover(dir) {
		t.Fatal("an album that arrived with no cover must get one")
	}

	// a folder the forward rule doesn't reach (here before the hub started watching) gets nothing
	folderArtFrom(t, time.Now().Add(time.Hour))
	again := filepath.Join(music, "Later", "Album")
	writeTaggedFLAC(t, filepath.Join(again, "01.flac"), "One", release)
	if fillArrivedCover(again) || hasFolderCover(again) {
		t.Fatal("folder art reaches only folders that arrived after the hub started watching")
	}
}

// A sent cover a stopped commit left is taken back at the next start, as its songs are; a picture with other bytes stays.
func TestJournalTakesBackASentCover(t *testing.T) {
	music, _, _ := sendTestMain(t)
	dir := filepath.Join(music, "J")
	_ = os.MkdirAll(dir, 0o755)
	ours := filepath.Join(dir, "cover.jpg")
	_ = os.WriteFile(ours, jpegBytes, 0o644)
	other := filepath.Join(music, "K", "cover.png")
	_ = os.MkdirAll(filepath.Dir(other), 0o755)
	_ = os.WriteFile(other, pngBytes, 0o644)
	writeJournal(t, "", journalLine{Music: music}, journalLine{Dir: dir},
		journalLine{Cover: ours, Size: int64(len(jpegBytes)), Sum: sumOf(jpegBytes)},
		journalLine{Cover: other, Size: int64(len(jpegBytes)), Sum: sumOf(jpegBytes)})
	takeBackHalfLanded()
	if exists(ours) || exists(dir) {
		t.Fatal("the commit's own cover goes, and then its empty folder")
	}
	if !exists(other) {
		t.Fatal("a picture with other bytes isn't the commit's to take back")
	}
}

// A rip on a receiving computer puts its disc's own cover beside the songs it sends, only in its own rip folder.
func TestSentRipCarriesTheDiscCover(t *testing.T) {
	_, _, _ = sendTestMain(t)
	prev := ripCoverSource
	t.Cleanup(func() { ripCoverSource = prev })
	ripCoverSource = func(*MatchedRelease) ([]byte, string, bool, bool) { return jpegBytes, "image/jpeg", true, true }
	rel := &MatchedRelease{ReleaseMBID: "r", Album: "Trouble Will Find Me", AlbumArtist: "The National"}
	dir := filepath.Join(sendOutRoot(), "The National", "Trouble Will Find Me")
	writeTaggedFLAC(t, filepath.Join(dir, "01.flac"), "One", "r")
	sentRipCover(dir, rel)
	if !hasFolderCover(dir) {
		t.Fatal("the rip folder must hold the disc's cover before it is sent")
	}
	covers := folderCoversFor(treeFiles(sendOutRoot()))
	if len(covers) != 1 || covers[0].rel != "The National/Trouble Will Find Me/cover.jpg" {
		t.Fatalf("the cover goes along with the rip's send, got %+v", covers)
	}
	elsewhere := filepath.Join(t.TempDir(), "Album")
	writeTaggedFLAC(t, filepath.Join(elsewhere, "01.flac"), "One", "r")
	sentRipCover(elsewhere, rel)
	if hasFolderCover(elsewhere) {
		t.Fatal("nothing is written outside the rip folder")
	}
}
