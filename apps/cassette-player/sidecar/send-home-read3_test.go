package main

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"
)

// The third security read of sending home (2026-12-13). Each test fails when its fix is taken out.

// ageFolder gives a folder an old date, so any write into it shows.
func ageFolder(t *testing.T, p string) time.Time {
	t.Helper()
	old := time.Now().Add(-time.Hour).Truncate(time.Second)
	if err := os.Chtimes(p, old, old); err != nil {
		t.Fatal(err)
	}
	return old
}

func dateOf(p string) time.Time {
	st, err := os.Stat(p)
	if err != nil {
		return time.Time{}
	}
	return st.ModTime()
}

// A: choosing where a send waits never writes into the music folder, and is made once a run: asking again a minute
// later writes nothing anywhere.
func TestStagingChoiceNeverWritesIntoTheMusicFolder(t *testing.T) {
	music, _, _ := sendTestMain(t)
	old := ageFolder(t, music)
	root := sendStagingRoot()
	if root == "" {
		t.Fatal("no place for a send")
	}
	if !dateOf(music).Equal(old) {
		t.Fatal("choosing where a send waits wrote into the music folder")
	}
	staged := ageFolder(t, root)
	stagingRoot.Lock()
	stagingRoot.at = time.Now().Add(-2 * time.Minute)
	stagingRoot.Unlock()
	if again := sendStagingRoot(); again != root {
		t.Fatalf("the place changed with nothing new: %q, then %q", root, again)
	}
	if !dateOf(root).Equal(staged) || !dateOf(music).Equal(old) {
		t.Fatal("the choice was made again a minute later: once a run is the rule")
	}
}

// A: the sweeps choose nothing and make nothing: a main computer nobody sends to touches no folder on its timer.
func TestSweepsTouchNothingWhenNobodySends(t *testing.T) {
	music, _, _ := sendTestMain(t)
	old := ageFolder(t, music)
	stop := startSendSweeps(10 * time.Millisecond)
	time.Sleep(80 * time.Millisecond)
	stop()
	for i := 0; i < 3; i++ {
		sweepSends()
	}
	if !dateOf(music).Equal(old) {
		t.Fatal("a sweep wrote into the music folder")
	}
	for _, root := range stagingCandidates(music, sidecarDataDir) {
		if exists(root) {
			t.Fatalf("a sweep made %s with nothing to sweep", root)
		}
	}
}

// A: a commit that found its place on another drive after all (it copied) has the place chosen again, that one last.
func TestACrossDriveCommitChoosesThePlaceAgain(t *testing.T) {
	music, _, _ := sendTestMain(t)
	first := sendStagingRoot()
	song := flacBytes(8)
	id := "c0c0c0c0c0c0c0c0"
	if _, err := beginSend(id, []sendEntry{{Path: "X/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, "X/01.flac", bytes.NewReader(song)); err != nil {
		t.Fatal(err)
	}
	prev := linkFile
	t.Cleanup(func() { linkFile = prev })
	linkFile = func(o, n string) error {
		if strings.HasPrefix(o, first) {
			return &os.LinkError{Op: "link", Old: o, New: n, Err: syscall.EXDEV}
		}
		return prev(o, n)
	}
	if res, err := commitSend(id); err != nil || res.Landed != 1 {
		t.Fatalf("a commit across drives copies and lands: %+v %v", res, err)
	}
	if got, _ := os.ReadFile(filepath.Join(music, "X", "01.flac")); !bytes.Equal(got, song) {
		t.Fatal("the song must land whole")
	}
	if next := sendStagingRoot(); next == first || next == "" {
		t.Fatalf("after a commit across drives the place is chosen again, that one last: %q then %q", first, next)
	}
}

// B: a move of the Cassette folder never starts while a commit runs.
func TestFolderMoveWaitsForACommit(t *testing.T) {
	music, _, _ := sendTestMain(t)
	prevState := liveState
	liveState = &SidecarState{}
	t.Cleanup(func() { liveState = prevState; moveBusy.Store(false) })
	a, b := flacBytes(8), flacBytes(9)
	id := "c1c1c1c1c1c1c1c1"
	if _, err := beginSend(id, []sendEntry{{Path: "M/01.flac", Size: int64(len(a)), Sum: sumOf(a)}, {Path: "M/02.flac", Size: int64(len(b)), Sum: sumOf(b)}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend(id, "M/01.flac", bytes.NewReader(a))
	_ = uploadSend(id, "M/02.flac", bytes.NewReader(b))
	reached, release := make(chan struct{}), make(chan struct{})
	commitStep = func(i int) {
		if i == 1 {
			close(reached)
			<-release
		}
	}
	done := make(chan error, 1)
	go func() { _, err := commitSend(id); done <- err }()
	<-reached
	// a place the move can't use, so a move that wrongly starts fails at once instead of moving the folder
	shut := t.TempDir()
	if err := os.Chmod(shut, 0o555); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(shut, 0o755) })
	rec := httptest.NewRecorder()
	handleLibraryFoldersMove(rec, httptest.NewRequest(http.MethodPost, "/api/library/folders/move", strings.NewReader(`{"path":"`+filepath.Join(shut, "Moved")+`"}`)))
	started := rec.Code == http.StatusOK
	close(release)
	if err := <-done; err != nil {
		t.Fatalf("commit: %v", err)
	}
	if started {
		t.Fatal("the Cassette folder's move started while a commit was landing songs")
	}
	if rec.Code != http.StatusConflict || folderMoveActive() {
		t.Fatalf("the move must say no and not start: %d %s", rec.Code, rec.Body.String())
	}
	if !exists(filepath.Join(music, "M", "02.flac")) {
		t.Fatal("the commit must finish")
	}
}

// B: a commit that starts once a move has begun hears the folder is moving, and lands nothing.
func TestCommitHearsTheFolderMove(t *testing.T) {
	music, _, _ := sendTestMain(t)
	song := flacBytes(8)
	id := "c2c2c2c2c2c2c2c2"
	if _, err := beginSend(id, []sendEntry{{Path: "N/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend(id, "N/01.flac", bytes.NewReader(song))
	moveBusy.Store(true)
	t.Cleanup(func() { moveBusy.Store(false) })
	if _, err := commitSend(id); err == nil {
		t.Fatal("a commit during a move of the Cassette folder must say no")
	}
	if exists(filepath.Join(music, "N")) {
		t.Fatal("a commit during a move landed songs")
	}
	if st, _ := sendOutcome(id); st != "staged" {
		t.Fatalf("a commit that never started leaves the send as it was: %q", st)
	}
}

// B: making a song's folders never makes the music folder itself, which a move or an unplugged drive just took away.
func TestFoldersNeverMakeTheMusicFolderAgain(t *testing.T) {
	root := filepath.Join(t.TempDir(), "Cassette")
	dest := filepath.Join(root, "Artist", "Album", "01.flac")
	if err := ensureDirUnder(root, dest); err == nil {
		t.Fatal("a missing music folder must stop the song")
	}
	if exists(root) {
		t.Fatal("the missing music folder was made again")
	}
	prev := sidecarMusicDir
	sidecarMusicDir = root
	t.Cleanup(func() { sidecarMusicDir = prev })
	if reason := landUpload("Artist/Album/01.flac", bytes.NewReader(flacBytes(64))); reason == "" || exists(root) {
		t.Fatalf("the drop-in door made the missing music folder again (%q)", reason)
	}
	// a music folder that is a whole drive still gets its song's folders
	if got := missingDirs(string(filepath.Separator), filepath.Join(string(filepath.Separator), "no-such-x7", "Album")); len(got) != 2 {
		t.Fatalf("a drive's own folder as the music folder: %v", got)
	}
}

// C: begin counts the sends coming in without a race on their state (run with -race).
func TestBeginCountsSendsWithoutARace(t *testing.T) {
	_, _, _ = sendTestMain(t)
	song := flacBytes(8)
	if _, err := beginSend("abababababababab", []sendEntry{{Path: "A/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend("abababababababab", "A/01.flac", bytes.NewReader(song)); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	wg.Add(2)
	go func() { defer wg.Done(); _, _ = commitSend("abababababababab") }()
	go func() {
		defer wg.Done()
		_, _ = beginSend("cdcdcdcdcdcdcdcd", []sendEntry{{Path: "B/01.flac", Size: int64(len(song)), Sum: sumOf(song)}})
	}()
	wg.Wait()
}

// D: every song comes with its sum, and an upload whose bytes aren't it is refused as it lands.
func TestUploadMustBeTheListedSong(t *testing.T) {
	music, _, _ := sendTestMain(t)
	if _, err := beginSend("c3c3c3c3c3c3c3c3", []sendEntry{{Path: "A/01.flac", Size: 16}}); err == nil {
		t.Fatal("a song listed without its sum must be refused")
	}
	listed, sent := flacBytes(8), append(flacBytes(7), 9)
	id := "efefefefefefefef"
	if _, err := beginSend(id, []sendEntry{{Path: "A/01.flac", Size: int64(len(listed)), Sum: sumOf(listed)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, "A/01.flac", bytes.NewReader(sent)); err == nil {
		t.Fatal("bytes that aren't the listed song must be refused")
	}
	if err := uploadSend(id, "A/01.flac", bytes.NewReader(listed)); err != nil {
		t.Fatalf("the listed song, sent again, is taken: %v", err)
	}
	if res, err := commitSend(id); err != nil || res.Landed != 1 {
		t.Fatalf("commit: %+v %v", res, err)
	}
	if got, _ := os.ReadFile(filepath.Join(music, "A", "01.flac")); !bytes.Equal(got, listed) {
		t.Fatal("what landed isn't the listed song")
	}
}

// F: a song uploaded twice counts once toward what has arrived, and its first, checked copy stays.
func TestARepeatUploadCountsOnce(t *testing.T) {
	_, _, _ = sendTestMain(t)
	a, b := flacBytes(100), flacBytes(101)
	id := "1a1a1a1a1a1a1a1a"
	if _, err := beginSend(id, []sendEntry{{Path: "A/01.flac", Size: int64(len(a)), Sum: sumOf(a)}, {Path: "A/02.flac", Size: int64(len(b)), Sum: sumOf(b)}}); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if err := uploadSend(id, "A/01.flac", bytes.NewReader(a)); err != nil {
			t.Fatal(err)
		}
	}
	bt := lookupSend(id)
	if owed := bt.need - bt.staged.Load(); owed != int64(len(b)) {
		t.Fatalf("02 hasn't arrived, so the send still needs its %d bytes of room; it says %d", len(b), owed)
	}
	if err := uploadSend(id, "A/01.flac", bytes.NewReader(append(flacBytes(99), 7))); err != nil {
		t.Fatalf("a repeat is taken as said: %v", err)
	}
	if got, _ := os.ReadFile(filepath.Join(bt.staging, "A", "01.flac")); !bytes.Equal(got, a) {
		t.Fatal("a repeat replaced the song that was checked")
	}
}

// Info 1: what a stopped hub left goes before the Wi-Fi gateway opens, and the start's sweep makes nothing.
func TestSendsFromAStoppedHubGoBeforeTheGateway(t *testing.T) {
	src, err := os.ReadFile("main.go")
	if err != nil {
		t.Fatal(err)
	}
	sweep, gate := bytes.Index(src, []byte("sweepStagingAtStart()")), bytes.Index(src, []byte("startLANGateway("))
	if sweep < 0 || gate < 0 || sweep > gate {
		t.Fatal("the start's sweep of sends must come before the Wi-Fi gateway opens")
	}
	music, _, _ := sendTestMain(t)
	roots := stagingCandidates(music, sidecarDataDir)
	for _, root := range roots {
		_ = os.MkdirAll(filepath.Join(root, "0123456789abcdef", "A"), 0o755)
	}
	sweepStagingAtStart()
	for _, root := range roots {
		if exists(filepath.Join(root, "0123456789abcdef")) {
			t.Fatalf("a send a stopped hub left in %s stayed", root)
		}
	}
	_ = os.RemoveAll(roots[0])
	sweepStagingAtStart()
	if exists(roots[0]) {
		t.Fatal("the start's sweep made a place")
	}
}

// Info 2: the receiving computer never follows the main computer's answer to another address: Go would carry the send
// key there, even over plain http.
func TestSendKeyNeverFollowsARedirect(t *testing.T) {
	_, _, _ = sendTestMain(t)
	var leaked sync.Map
	elsewhere := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get(sendKeyHeader) != "" {
			leaked.Store("key", true)
		}
	}))
	t.Cleanup(elsewhere.Close)
	turn := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, elsewhere.URL+"/x", http.StatusTemporaryRedirect)
	}))
	t.Cleanup(turn.Close)
	l := &mainLink{base: turn.URL, user: "cassette", pass: "secret", client: pinnedClient(pinOf(turn), 0), pinned: true}
	_, _ = l.sendCall(http.MethodGet, "ready", nil, nil, 5*time.Second)
	if _, ok := leaked.Load("key"); ok {
		t.Fatal("the send key followed a redirect to another address")
	}
}

// Info 3: a copy a stopped hub left on its way into an album goes at the next start.
func TestACopyLeftByAStopGoesAtStart(t *testing.T) {
	music, _, _ := sendTestMain(t)
	album := filepath.Join(music, "Artist", "Album")
	_ = os.MkdirAll(album, 0o755)
	part := filepath.Join(album, sendPartPrefix+"00aa00aa00aa00aa"+sendPartExt)
	note, err := noteSendPart(part)
	if err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(part, flacBytes(32), 0o644)
	// a note whose album's drive is away waits for its drive
	awayNote, _ := noteSendPart(filepath.Join(t.TempDir(), "gone", sendPartPrefix+"11bb11bb11bb11bb"+sendPartExt))
	sweepStagingAtStart()
	if exists(part) {
		t.Fatal("a copy a stopped hub left in an album stayed")
	}
	if exists(note) {
		t.Fatal("its note stayed")
	}
	if !exists(awayNote) {
		t.Fatal("a note whose drive is away must wait for it")
	}
	if !exists(album) {
		t.Fatal("nothing but the copy goes")
	}
}

// Info 4: an album's folder is one lock however its letters are spelled (é as one letter, or e and its accent).
func TestOneAlbumOneLockHoweverItIsSpelled(t *testing.T) {
	composed := filepath.Join("/m", "Beyoncé", "Album", "01.flac")
	decomposed := filepath.Join("/m", "Beyoncé", "Album", "01.flac")
	if sendFolderKey(composed) != sendFolderKey(decomposed) {
		t.Fatal("two spellings of one folder took two locks")
	}
}

// Info 5: a commit that stops with a panic leaves no folder shut until the hub restarts.
func TestAPanicMidCommitFreesTheFolders(t *testing.T) {
	_, _, _ = sendTestMain(t)
	song := flacBytes(8)
	id := "c4c4c4c4c4c4c4c4"
	if _, err := beginSend(id, []sendEntry{{Path: "P/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend(id, "P/01.flac", bytes.NewReader(song))
	commitStep = func(int) { panic("stopped") }
	func() {
		defer func() { _ = recover() }()
		_, _ = commitSend(id)
	}()
	commitStep = func(int) {}
	freed := make(chan struct{})
	go func() {
		unlock := lockSendFolders(lookupSend(id).folders)
		unlock()
		close(freed)
	}()
	select {
	case <-freed:
	case <-time.After(2 * time.Second):
		t.Fatal("the album stayed shut after a commit stopped with a panic")
	}
	if !musicGate.TryLock() {
		t.Fatal("a commit that stopped kept the Cassette folder from moving")
	}
	musicGate.Unlock()
}
