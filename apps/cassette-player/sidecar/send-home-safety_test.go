package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

// The tests below hold the second security read of 2026-12-13 (round satellite): each names the finding it keeps fixed.

func sumOf(b []byte) string {
	s := sha256.Sum256(b)
	return hex.EncodeToString(s[:])
}

// readyAt asks one main computer's ready door, as askSendReady does theMain's.
func readyAt(l *mainLink) bool {
	_, err := l.sendCall(http.MethodGet, "ready", nil, nil, 5*time.Second)
	return err == nil
}

// A disc drive stand-in: whether a disc is in it.
type standInDrive struct {
	discPlatform
	present bool
}

func (d standInDrive) opticalMediaPresent() (bool, string) { return d.present, "disk9" }
func (d standInDrive) probeDrive() DriveProbe {
	return DriveProbe{DrivePresent: true, DiscPresent: d.present}
}

// until checks cond until it holds or two seconds pass.
func until(cond func() bool) bool {
	for end := time.Now().Add(2 * time.Second); time.Now().Before(end); time.Sleep(10 * time.Millisecond) {
		if cond() {
			return true
		}
	}
	return cond()
}

// Second read, finding 1: a drive winding down says the disc is gone too. The rip waiting to go home stays until the
// drive check says the disc really went.
func TestSpinDownKeepsTheRipHere(t *testing.T) {
	prevData, prevOn, prevOS, prevDA, prevRip := sidecarDataDir, satelliteOn.Load(), discOS, daDisc.Load(), currentRip.Load()
	sidecarDataDir = t.TempDir()
	satelliteOn.Store(true)
	t.Cleanup(func() {
		sidecarDataDir, discOS = prevData, prevOS
		satelliteOn.Store(prevOn)
		daDisc.Store(prevDA)
		currentRip.Store(prevRip)
	})
	song := filepath.Join(sendOutRoot(), "Alvvays", "Blue Rev", "01 - Pharmacist.flac")
	_ = os.MkdirAll(filepath.Dir(song), 0o755)
	_ = os.WriteFile(song, flacBytes(8), 0o644)
	gone := func() *http.Request {
		return httptest.NewRequest(http.MethodPost, "/api/rip/reset", strings.NewReader(`{"present":false}`))
	}

	discOS = standInDrive{present: true}
	daDisc.Store(nil)
	satelliteReset(handleRipReset)(httptest.NewRecorder(), gone())
	if !until(func() bool { d := daDisc.Load(); return d != nil && d.present }) {
		t.Fatal("the drive check never ran")
	}
	if !exists(song) {
		t.Fatal("a drive winding down must keep the rip: the disc is still in it")
	}

	discOS = standInDrive{present: false}
	currentRip.Store(&RipProgress{State: "ripping"})
	satelliteReset(handleRipReset)(httptest.NewRecorder(), gone())
	// the reset's last step publishes the drive as it is now
	if !until(func() bool { p := currentRip.Load(); return p != nil && p.State == "idle" }) {
		t.Fatal("the reset never finished")
	}
	if exists(sendOutRoot()) {
		t.Fatal("a disc really gone takes the rip waiting here with it")
	}
}

// Second read, finding 1: a song counts as ripped only when its file is here. A retry after the rip folder went must
// never send one song as the album.
func TestRetryNeverSendsPartOfARip(t *testing.T) {
	prevData, prevSend := sidecarDataDir, sendRipHome
	sidecarDataDir = t.TempDir()
	t.Cleanup(func() { sidecarDataDir, sendRipHome = prevData, prevSend })
	rel := &MatchedRelease{Album: "Blue Rev", AlbumArtist: "Alvvays", Tracks: []RippedTrackMeta{{Position: 1, Title: "Pharmacist"}, {Position: 2, Title: "Easy On Your Own"}, {Position: 3, Title: "After the Earthquake"}}}
	dir := filepath.Join(sendOutRoot(), "Alvvays", "Blue Rev")
	_ = os.MkdirAll(dir, 0o755)
	// the folder went with the first rip; the retry put back song 2 only
	_ = os.WriteFile(landedPath(dir, rel, rel.Tracks[1]), flacBytes(8), 0o644)
	prog := &RipProgress{TrackCount: 3, LandedDir: dir, Tracks: []TrackRipStatus{{Position: 1, State: "done"}, {Position: 2, State: "done"}, {Position: 3, State: "done"}}}
	sent := false
	sendRipHome = func(string) (sendResult, error) { sent = true; return sendResult{Landed: 1}, nil }
	finalizeSentRip(prog, rel)
	if sent {
		t.Fatal("one song of three must never go as the album")
	}
	if prog.State != "incomplete" || prog.CompletedTracks != 1 {
		t.Fatalf("state %q with %d songs, want incomplete with 1", prog.State, prog.CompletedTracks)
	}
	if !exists(landedPath(dir, rel, rel.Tracks[1])) {
		t.Fatal("the song that is here stays for the next retry")
	}
}

// Second read, finding 2: a main computer with no record of a send after a commit that got no answer (its hub stopped,
// crashed, updated or lost its drive mid-commit) may have moved songs in. That is "not sure", never "nothing landed".
func TestMainForgetsTheSendMidCommit(t *testing.T) {
	_, _, link := sendTestMain(t)
	sendCommitWait, sendOutcomeStep = 200*time.Millisecond, 50*time.Millisecond
	commitStep = func(i int) {
		if i == 1 {
			// the main computer's hub goes: everything it knew about the send goes with it
			sendBatches.Lock()
			sendBatches.m = map[string]*sendBatch{}
			sendBatches.Unlock()
			time.Sleep(500 * time.Millisecond)
		}
	}
	files := srcFiles(t, map[string][]byte{"Gone/01.flac": flacBytes(64), "Gone/02.flac": flacBytes(64), "Gone/03.flac": flacBytes(64)})
	_, err := sendVia(link, files, nil)
	if !errors.Is(err, errSendUnsure) {
		t.Fatalf("a send the main computer forgot mid-commit: %v, want errSendUnsure", err)
	}
}

// Second read, finding 3: the send key crosses only the encrypted gateway whose key the cloud pinned; never plain, never
// encrypted but unchecked.
func TestSendKeyOnlyOverThePinnedGateway(t *testing.T) {
	_, _, _ = sendTestMain(t)
	seen := 0
	look := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get(sendKeyHeader) != "" {
			seen++
		}
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	plain := httptest.NewServer(look)
	defer plain.Close()
	unchecked := httptest.NewTLSServer(look)
	defer unchecked.Close()
	for _, l := range []*mainLink{
		{base: plain.URL, user: "cassette", pass: "secret", client: plain.Client()},
		{base: plain.URL, user: "cassette", pass: "secret", client: plain.Client(), pinned: true},
		{base: unchecked.URL, user: "cassette", pass: "secret", client: unchecked.Client()},
	} {
		if _, err := l.sendCall(http.MethodGet, "ready", nil, nil, time.Second); err == nil {
			t.Errorf("%s (pinned %v) must be refused", l.base, l.pinned)
		}
		if readyAt(l) {
			t.Errorf("%s (pinned %v) must never be ready", l.base, l.pinned)
		}
	}
	if seen != 0 {
		t.Fatalf("the send key reached an unchecked address %d times", seen)
	}
}

// Second read, finding 4: on every kind of drive a song moves in without ever replacing one, whole: a hard link; a
// rename the drive refuses onto a song (exFAT has no hard links); a claim then a rename onto it (exFAT on a Mac has
// neither).
func TestMoveNeverReplacesOnAnyDrive(t *testing.T) {
	noLinks := func(string, string) error { return &os.LinkError{Op: "link", Err: syscall.ENOTSUP} }
	noExclusiveRename := func(string, string) error { return errNoReplaceUnsupported }
	prevLink, prevRename := linkFile, renameNoReplace
	t.Cleanup(func() { linkFile, renameNoReplace = prevLink, prevRename })
	for _, d := range []struct {
		name         string
		link, rename func(string, string) error
	}{
		{"hard links", prevLink, prevRename},
		{"no hard links (exFAT)", noLinks, prevRename},
		{"neither (exFAT on a Mac)", noLinks, noExclusiveRename},
	} {
		linkFile, renameNoReplace = d.link, d.rename
		dir := t.TempDir()
		src, dst := filepath.Join(dir, "staged.flac"), filepath.Join(dir, "01.flac")
		_ = os.WriteFile(src, flacBytes(64), 0o644)
		_ = os.WriteFile(dst, []byte("theirs"), 0o644)
		existed, err := moveNoReplace(src, dst)
		if err != nil || !existed {
			t.Fatalf("%s: onto a song: existed %v, %v", d.name, existed, err)
		}
		if got, _ := os.ReadFile(dst); string(got) != "theirs" {
			t.Fatalf("%s: a song already there was replaced", d.name)
		}
		if !exists(src) {
			t.Fatalf("%s: the staged song must stay when it didn't move", d.name)
		}
		_ = os.Remove(dst)
		existed, err = moveNoReplace(src, dst)
		if err != nil || existed {
			t.Fatalf("%s: into an empty place: existed %v, %v", d.name, existed, err)
		}
		if got, _ := os.ReadFile(dst); !bytes.Equal(got, flacBytes(64)) {
			t.Fatalf("%s: the song must arrive whole", d.name)
		}
		if exists(src) {
			t.Fatalf("%s: a moved song leaves staging", d.name)
		}
	}
}

// Second read, finding 4: a copy's hidden name is no kind of music, so no scan reads half a song.
func TestCopyNameIsNoMusic(t *testing.T) {
	if isLibraryAudio("/m/A/" + sendPartPrefix + "123" + sendPartExt) {
		t.Fatal("a copy on its way in must not read as a song")
	}
	if !strings.HasPrefix(sendPartPrefix, ".") {
		t.Fatal("a copy on its way in is hidden")
	}
}

// Second read, finding 5: the send doors wait while the music folder moves, and refuse while its drive is away; nothing
// is made under the drive's name on this computer's own disk.
func TestSendDoorsNeedTheMusicFolder(t *testing.T) {
	music, _, link := sendTestMain(t)
	if !readyAt(link) {
		t.Fatal("ready with the music folder here")
	}
	moveBusy.Store(true)
	if readyAt(link) {
		moveBusy.Store(false)
		t.Fatal("a moving music folder must not take sends")
	}
	moveBusy.Store(false)
	// the drive goes after ready chose where sends wait
	_ = os.RemoveAll(music)
	body := strings.NewReader(`[{"path":"A/01.flac","size":16}]`)
	if _, err := link.sendCall(http.MethodPost, "begin", url.Values{"id": {"abababababababab"}}, body, time.Second); err == nil {
		t.Fatal("a music folder whose drive is away must refuse a send")
	}
	if exists(music) {
		t.Fatal("nothing may be made where the drive was")
	}
}

// Second read, finding 6: sends never wait inside the music folder (a Cassette folder that is a whole drive has its
// "beside" inside it), so nothing reads half a send as songs.
func TestStagingNeverInsideTheMusicFolder(t *testing.T) {
	music, _, _ := sendTestMain(t)
	sidecarDataDir = filepath.Join(music, "Cassette data")
	_ = os.MkdirAll(sidecarDataDir, 0o755)
	resetSendState()
	root := sendStagingRoot()
	if root == "" {
		t.Fatal("beside the music folder still works")
	}
	if pathWithin(realPath(music), realPath(root)) {
		t.Fatalf("sends wait inside the music folder: %s", root)
	}
	if !pathWithin(realPath("/"), realPath("/.cassette-incoming")) {
		t.Fatal("a whole drive's own folder is inside it")
	}
}

// Second read, finding 7: the room check counts every send coming in, and a drive that won't say its room takes none.
func TestRoomCountsSendsComingIn(t *testing.T) {
	_, _, _ = sendTestMain(t)
	sendFreeBytes = func(string) int64 { return 3 << 30 }
	half := func(dir string) []sendEntry {
		return []sendEntry{{Path: dir + "/01.flac", Size: 350 << 20, Sum: sum16}, {Path: dir + "/02.flac", Size: 350 << 20, Sum: sum16}}
	}
	if _, err := beginSend("acacacacacacac01", half("One")); err != nil {
		t.Fatalf("the first send fits: %v", err)
	}
	if _, err := beginSend("acacacacacacac02", half("Two")); err == nil {
		t.Fatal("two sends that together leave less than the floor must not both begin")
	}
	resetSendState()
	sendFreeBytes = func(string) int64 { return -1 }
	if _, err := beginSend("acacacacacacac03", []sendEntry{{Path: "Three/01.flac", Size: 16, Sum: sum16}}); err == nil {
		t.Fatal("a drive that won't say its room must take nothing")
	}
}

// Second read, finding 8: sends nobody committed go on a timer, not only when the next one asks.
func TestSweepsRunOnATimer(t *testing.T) {
	_, _, _ = sendTestMain(t)
	if _, err := beginSend("adadadadadadadad", []sendEntry{{Path: "Old/01.flac", Size: 16, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	lookupSend("adadadadadadadad").touched = time.Now().Add(-2 * sendStagingFor)
	stop := startSendSweeps(20 * time.Millisecond)
	defer stop()
	if !until(func() bool { return lookupSend("adadadadadadadad") == nil }) {
		t.Fatal("a send nobody is sending must go without anyone asking")
	}
}

// Second read, finding 9: one commit per album folder at a time. A send that counted a song as already there never
// hears "sent" if another send's take-back removed it.
func TestOverlappingSendsOfOneAlbum(t *testing.T) {
	music, _, _ := sendTestMain(t)
	song := flacBytes(8)
	// a file where send A needs a folder, so A fails after its first song landed, and takes it back
	_ = os.WriteFile(filepath.Join(music, "Z"), []byte("theirs"), 0o644)
	if _, err := beginSend("aeaeaeaeaeaeae01", []sendEntry{{Path: "A/01.flac", Size: int64(len(song)), Sum: sumOf(song)}, {Path: "Z/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend("aeaeaeaeaeaeae01", "A/01.flac", bytes.NewReader(song))
	_ = uploadSend("aeaeaeaeaeaeae01", "Z/01.flac", bytes.NewReader(song))
	reached, release := make(chan struct{}), make(chan struct{})
	commitStep = func(i int) {
		if i == 1 {
			close(reached)
			<-release
		}
	}
	aDone := make(chan error, 1)
	go func() { _, err := commitSend("aeaeaeaeaeaeae01"); aDone <- err }()
	<-reached
	// send B, of the same song, begins while A's first song is in: it is already there
	skip, err := beginSend("aeaeaeaeaeaeae02", []sendEntry{{Path: "A/01.flac", Size: int64(len(song)), Sum: sumOf(song)}})
	if err != nil || skip["A/01.flac"] != "same" {
		t.Fatalf("B sees the song already there: %v %v", skip, err)
	}
	bDone := make(chan struct {
		res sendResult
		err error
	}, 1)
	go func() {
		r, err := commitSend("aeaeaeaeaeaeae02")
		bDone <- struct {
			res sendResult
			err error
		}{r, err}
	}()
	time.Sleep(100 * time.Millisecond)
	close(release)
	if err := <-aDone; err == nil {
		t.Fatal("A can't place its second song and must fail")
	}
	b := <-bDone
	if b.err == nil && !exists(filepath.Join(music, "A", "01.flac")) {
		t.Fatalf("B ended well (%+v) and its song is not there: that computer would let its copy go", b.res)
	}
}

// Second read, finding 10: a song is "already there" only when its bytes are the send's; a song of the same size with
// other bytes is the main computer's own copy, kept.
func TestSameSizeIsNotTheSameSong(t *testing.T) {
	music, _, _ := sendTestMain(t)
	theirs, ours := flacBytes(8), append(flacBytes(7), 2)
	_ = os.MkdirAll(filepath.Join(music, "S"), 0o755)
	_ = os.WriteFile(filepath.Join(music, "S", "01.flac"), theirs, 0o644)
	for _, c := range []struct {
		id, sum, want string
	}{
		{"afafafafafafaf01", sumOf(ours), "differs"},
		{"afafafafafafaf03", sumOf(theirs), "same"},
	} {
		resetSendState()
		skip, err := beginSend(c.id, []sendEntry{{Path: "S/01.flac", Size: int64(len(ours)), Sum: c.sum}})
		if err != nil || skip["S/01.flac"] != c.want {
			t.Fatalf("sum %q: %v %v, want %s", c.sum, skip, err, c.want)
		}
	}
}

// Second read, finding 11: a link inside the music folder that points out of it gets nothing made where it points.
func TestLinkOutOfTheMusicFolderMakesNothing(t *testing.T) {
	music, _, _ := sendTestMain(t)
	outside := t.TempDir()
	if _, err := beginSend("b0b0b0b0b0b0b0b0", []sendEntry{{Path: "Out/New/01.flac", Size: 16, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend("b0b0b0b0b0b0b0b0", "Out/New/01.flac", bytes.NewReader(flacBytes(8)))
	// the link appears after the send began
	if err := os.Symlink(outside, filepath.Join(music, "Out")); err != nil {
		t.Skip("no links here:", err)
	}
	if _, err := commitSend("b0b0b0b0b0b0b0b0"); err == nil {
		t.Fatal("a send through a link out of the music folder must fail")
	}
	if exists(filepath.Join(outside, "New")) {
		t.Fatal("a folder was made outside the music folder")
	}
	resetSendState()
	if _, err := beginSend("b0b0b0b0b0b0b0b1", []sendEntry{{Path: "Out/Other/01.flac", Size: 16, Sum: sum16}}); err == nil {
		t.Fatal("a send through a link out of the music folder is refused at the start")
	}
}

// Second read, finding 13: a move that fails mid-commit takes back every song this commit put in.
func TestMoveErrorTakesBackWhatMoved(t *testing.T) {
	music, _, _ := sendTestMain(t)
	broken := func(real func(string, string) error) func(string, string) error {
		return func(src, dst string) error {
			if strings.HasSuffix(dst, "02.flac") {
				return &os.LinkError{Op: "move", Old: src, New: dst, Err: syscall.EIO}
			}
			return real(src, dst)
		}
	}
	if _, err := beginSend("b1b1b1b1b1b1b1b1", []sendEntry{{Path: "M/01.flac", Size: 16, Sum: sum16}, {Path: "M/02.flac", Size: 16, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	for _, rel := range []string{"M/01.flac", "M/02.flac"} {
		if err := uploadSend("b1b1b1b1b1b1b1b1", rel, bytes.NewReader(flacBytes(8))); err != nil {
			t.Fatal(err)
		}
	}
	// the second song's move fails once the first has moved in
	linkFile, renameNoReplace = broken(linkFile), broken(renameNoReplace)
	_, err := commitSend("b1b1b1b1b1b1b1b1")
	if err == nil || !strings.Contains(err.Error(), "02.flac") {
		t.Fatalf("a commit whose move failed must fail at that move: %v", err)
	}
	if exists(filepath.Join(music, "M", "01.flac")) || exists(filepath.Join(music, "M")) {
		t.Fatal("what moved before the error must be taken back, with the folder it made")
	}
}

// Second read, finding 13: the drop-in door never replaces a song already there.
func TestDropInDoorNeverReplaces(t *testing.T) {
	root := t.TempDir()
	_ = os.MkdirAll(filepath.Join(root, "D"), 0o755)
	_ = os.WriteFile(filepath.Join(root, "D", "01.flac"), []byte("theirs"), 0o644)
	_ = landUploadUnder(root, "D/01.flac", bytes.NewReader(flacBytes(200)))
	if got, _ := os.ReadFile(filepath.Join(root, "D", "01.flac")); string(got) != "theirs" {
		t.Fatal("a drop-in replaced a song already there")
	}
}

// Second read, finding 13: a copy's error carries no login.
func TestCopyErrorsCarryNoLogin(t *testing.T) {
	gone := httptest.NewServer(http.NotFoundHandler())
	gone.Close()
	l := &mainLink{base: gone.URL, user: "cassette", pass: "secret", client: gone.Client()}
	_, _, err := l.fetchTo("download", url.Values{"id": {"x"}}, filepath.Join(t.TempDir(), "01.flac"), 0)
	if err == nil {
		t.Fatal("a closed main computer can't answer")
	}
	for _, leak := range []string{"t=", "s=", "u=cassette"} {
		if strings.Contains(err.Error(), leak) {
			t.Fatalf("the error carries the login (%s): %v", leak, err)
		}
	}
}

// The real run, 2026-12-13: on an exFAT drive the Mac writes "._" notes beside every folder and file the hub makes
// while a send waits. They aren't part of the send and never move into the music folder; a send never lists a hidden
// file.
func TestMacNotesAreNoPartOfASend(t *testing.T) {
	music, _, _ := sendTestMain(t)
	id := "b2b2b2b2b2b2b2b2"
	if _, err := beginSend(id, []sendEntry{{Path: "Alvvays/01.flac", Size: 16, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, "Alvvays/01.flac", bytes.NewReader(flacBytes(8))); err != nil {
		t.Fatal(err)
	}
	staging := lookupSend(id).staging
	_ = os.WriteFile(filepath.Join(staging, "._Alvvays"), make([]byte, 4096), 0o644)
	_ = os.WriteFile(filepath.Join(staging, "Alvvays", "._01.flac"), make([]byte, 4096), 0o644)
	_ = os.WriteFile(filepath.Join(staging, ".DS_Store"), []byte("x"), 0o644)
	res, err := commitSend(id)
	if err != nil || res.Landed != 1 {
		t.Fatalf("the Mac's notes stopped the send: %+v %v", res, err)
	}
	if exists(filepath.Join(music, "Alvvays", "._01.flac")) || exists(filepath.Join(music, "._Alvvays")) {
		t.Fatal("the Mac's notes must not move into the music folder")
	}
	resetSendState()
	if _, err := beginSend("b2b2b2b2b2b2b2b3", []sendEntry{{Path: "Alvvays/._02.flac", Size: 16, Sum: sum16}}); err == nil {
		t.Fatal("a send never lists a hidden file")
	}
	rip := t.TempDir()
	_ = os.MkdirAll(filepath.Join(rip, "A"), 0o755)
	_ = os.WriteFile(filepath.Join(rip, "A", "01.flac"), flacBytes(8), 0o644)
	_ = os.WriteFile(filepath.Join(rip, "A", "._01.flac"), make([]byte, 4096), 0o644)
	if files := treeFiles(rip); len(files) != 1 || files[0].rel != "A/01.flac" {
		t.Fatalf("a rip's send leaves the Mac's notes out: %+v", files)
	}
}

// The real run, 2026-12-13: the main computer's music drive pulled mid-commit. The song that moved in is on that drive
// and can't be taken back, so the main computer can't say nothing landed: the receiving computer hears "not sure" and
// keeps its own copy. Nothing is made where the drive was.
func TestPulledDriveMidCommitIsNotSure(t *testing.T) {
	music, _, link := sendTestMain(t)
	sendCommitWait, sendOutcomeStep = 5*time.Second, 50*time.Millisecond
	commitStep = func(i int) {
		if i == 1 {
			_ = os.RemoveAll(music) // the drive goes, with the first song on it
		}
	}
	files := srcFiles(t, map[string][]byte{"Dragon/01.flac": flacBytes(64), "Dragon/02.flac": flacBytes(64), "Dragon/03.flac": flacBytes(64)})
	_, err := sendVia(link, files, nil)
	if !errors.Is(err, errSendUnsure) {
		t.Fatalf("a drive pulled mid-commit: %v, want errSendUnsure", err)
	}
	if exists(music) {
		t.Fatal("nothing may be made where the drive was")
	}
}
