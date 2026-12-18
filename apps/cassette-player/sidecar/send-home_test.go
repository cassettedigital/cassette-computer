package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// The tests below hold the security read of 2026-12-13 (round satellite part 2): each names the finding it keeps fixed.

func fakeNavidrome(t *testing.T) *url.URL {
	t.Helper()
	nd := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("u") != "cassette" {
			_, _ = w.Write([]byte(`{"subsonic-response":{"status":"failed"}}`))
			return
		}
		_, _ = w.Write([]byte(`{"subsonic-response":{"status":"ok"}}`))
	}))
	t.Cleanup(nd.Close)
	u, _ := url.Parse(nd.URL)
	return u
}

const (
	sendTestComputer = "11111111-2222-4333-8444-555555555555"
	sendTestKey      = "the-cloud-made-this-key-for-that-computer"
)

// sendTestMain is a main computer with its music and data folders in temp folders (one drive, so staging is the data
// folder), the cloud naming one receiving computer and its key, and this test process as that computer.
func sendTestMain(t *testing.T) (music string, main *httptest.Server, link *mainLink) {
	t.Helper()
	prev := struct {
		music, data, id string
		ask             func() (map[string]string, error)
		key             func() string
		free            func(string) int64
		step            func(int)
		commitWait      time.Duration
		outcomeStep     time.Duration
		receiversFor    time.Duration
		link            func(string, string) error
		rename          func(string, string) error
	}{sidecarMusicDir, sidecarDataDir, computerID, receiversAsk, satSendKey, sendFreeBytes, commitStep, sendCommitWait, sendOutcomeStep, sendReceiversFor, linkFile, renameNoReplace}
	music, sidecarDataDir = t.TempDir(), t.TempDir()
	sidecarMusicDir = music
	computerID = sendTestComputer
	receiversAsk = func() (map[string]string, error) { return map[string]string{sendTestComputer: sendTestKey}, nil }
	satSendKey = func() string { return sendTestKey }
	sendFreeBytes = func(string) int64 { return 1 << 40 }
	resetSendState()
	t.Cleanup(func() {
		sidecarMusicDir, sidecarDataDir, computerID = prev.music, prev.data, prev.id
		receiversAsk, satSendKey, sendFreeBytes, commitStep = prev.ask, prev.key, prev.free, prev.step
		sendCommitWait, sendOutcomeStep, sendReceiversFor = prev.commitWait, prev.outcomeStep, prev.receiversFor
		linkFile, renameNoReplace = prev.link, prev.rename
		resetSendState()
	})
	nd := fakeNavidrome(t)
	main = httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { lanSendDoor(nd, w, r) }))
	t.Cleanup(main.Close)
	return music, main, &mainLink{base: main.URL, user: "cassette", pass: "secret", client: pinnedClient(pinOf(main), 0), pinned: true}
}

// pinOf is a test server's key pin, as the cloud hands a receiving computer its main computer's.
func pinOf(s *httptest.Server) string {
	sum := sha256.Sum256(s.Certificate().RawSubjectPublicKeyInfo)
	return base64.StdEncoding.EncodeToString(sum[:])
}

func resetSendState() {
	receivers.Lock()
	receivers.keys, receivers.at, receivers.asked, receivers.asking = nil, time.Time{}, time.Time{}, false
	receivers.Unlock()
	sendBatches.Lock()
	sendBatches.m = map[string]*sendBatch{}
	sendBatches.Unlock()
	forgetStagingChoice()
}

// forgetStagingChoice: the next send chooses its place again, as a new run of the hub does.
func forgetStagingChoice() {
	stagingRoot.Lock()
	stagingRoot.root, stagingRoot.music, stagingRoot.data, stagingRoot.decided = "", "", "", false
	stagingRoot.at, stagingRoot.crossed, stagingRoot.used = time.Time{}, nil, nil
	stagingRoot.Unlock()
}

// sum16 is the sum of flacBytes(8), the 16-byte song most of these tests send.
var sum16 = sumOf(flacBytes(8))

func flacBytes(n int) []byte {
	return append([]byte("fLaC\x00\x00\x00\x22"), bytes.Repeat([]byte{1}, n)...)
}

// srcFiles writes files under a temp folder and returns them as a send.
func srcFiles(t *testing.T, files map[string][]byte) []sendFile {
	t.Helper()
	root := t.TempDir()
	var out []sendFile
	for rel, data := range files {
		p := filepath.Join(root, filepath.FromSlash(rel))
		_ = os.MkdirAll(filepath.Dir(p), 0o755)
		if err := os.WriteFile(p, data, 0o644); err != nil {
			t.Fatal(err)
		}
		out = append(out, sendFile{src: p, rel: rel, size: int64(len(data))})
	}
	return out
}

func exists(p string) bool { _, err := os.Stat(p); return err == nil }

// Finding 2: the sender's own key, not the computer id it writes itself.
func TestSendNeedsTheComputersOwnKey(t *testing.T) {
	_, main, link := sendTestMain(t)
	if _, err := link.sendCall(http.MethodGet, "ready", nil, nil, 0); err != nil {
		t.Fatalf("one of the account's computers, with its key: %v", err)
	}
	call := func(id, key, user string) int {
		req, _ := http.NewRequest(http.MethodGet, (&mainLink{base: main.URL, user: user, pass: "x"}).sendURL("ready", nil), nil)
		if id != "" {
			req.Header.Set(sendComputerHeader, id)
		}
		if key != "" {
			req.Header.Set(sendKeyHeader, key)
		}
		resp, err := main.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		return resp.StatusCode
	}
	// the header alone, which the sender writes itself, was enough before
	if got := call(sendTestComputer, "", "cassette"); got != http.StatusForbidden {
		t.Fatalf("a computer id with no key: %d, want 403", got)
	}
	if got := call(sendTestComputer, "a guess", "cassette"); got != http.StatusForbidden {
		t.Fatalf("a wrong key: %d, want 403", got)
	}
	if got := call("99999999-2222-4333-8444-555555555555", sendTestKey, "cassette"); got != http.StatusForbidden {
		t.Fatalf("someone else's key under another id: %d, want 403", got)
	}
	if got := call(sendTestComputer, sendTestKey, "someone"); got != http.StatusUnauthorized {
		t.Fatalf("no music sign-in: %d, want 401", got)
	}
	rec := httptest.NewRecorder()
	lanSendDoor(fakeNavidrome(t), rec, httptest.NewRequest(http.MethodGet, "/api/send/ready", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("plain http: %d, want 403", rec.Code)
	}
}

// Finding 1: a whole send lands, its staging on the music folder's drive and outside the music folder; the person's
// files are only read.
func TestSendLandsWhole(t *testing.T) {
	music, _, link := sendTestMain(t)
	files := srcFiles(t, map[string][]byte{"Blue Rev/01 Pharmacist.flac": flacBytes(64), "Blue Rev/02 Easy On Your Own.flac": flacBytes(80)})
	var seen []int
	res, err := sendVia(link, files, func(d int) { seen = append(seen, d) })
	if err != nil || res.Landed != 2 {
		t.Fatalf("send: %+v %v", res, err)
	}
	for _, f := range files {
		if !exists(filepath.Join(music, filepath.FromSlash(f.rel))) {
			t.Fatalf("%s didn't land", f.rel)
		}
		if !exists(f.src) {
			t.Fatal("the person's own file must stay where it was")
		}
	}
	if len(seen) != 2 {
		t.Fatalf("progress heard %v", seen)
	}
	root := sendStagingRoot()
	if root == "" || strings.HasPrefix(root, filepath.Clean(music)+string(filepath.Separator)) {
		t.Fatalf("staging must be outside the music folder and usable: %q", root)
	}
	if !onDriveOf(root, music) {
		t.Fatal("staging must be on the music folder's own drive")
	}
	if left, _ := os.ReadDir(root); len(left) != 0 {
		t.Fatalf("staging left behind: %v", left)
	}
}

// Finding 1: the main computer commits only what the send listed: nothing more, nothing less.
func TestCommitOnlyWhatWasListed(t *testing.T) {
	music, _, _ := sendTestMain(t)
	stage := func(id string) {
		if _, err := beginSend(id, []sendEntry{{Path: "A/01.flac", Size: 16, Sum: sum16}, {Path: "A/02.flac", Size: 16, Sum: sum16}}); err != nil {
			t.Fatal(err)
		}
		if err := uploadSend(id, "A/01.flac", bytes.NewReader(flacBytes(8))); err != nil {
			t.Fatal(err)
		}
	}
	// missing a listed file
	stage("aaaaaaaaaaaaaaaa")
	if _, err := commitSend("aaaaaaaaaaaaaaaa"); err == nil {
		t.Fatal("a send missing a listed file must not commit")
	}
	if exists(filepath.Join(music, "A")) {
		t.Fatal("nothing of a refused commit may reach the music folder")
	}
	// an extra file that was never listed
	stage("bbbbbbbbbbbbbbbb")
	_ = uploadSend("bbbbbbbbbbbbbbbb", "A/02.flac", bytes.NewReader(flacBytes(8)))
	b := lookupSend("bbbbbbbbbbbbbbbb")
	_ = os.WriteFile(filepath.Join(b.staging, "A", "03.flac"), flacBytes(8), 0o644)
	if _, err := commitSend("bbbbbbbbbbbbbbbb"); err == nil || !strings.Contains(err.Error(), "wasn't in the send") {
		t.Fatalf("an unlisted file must stop the commit, got %v", err)
	}
	if exists(filepath.Join(music, "A")) {
		t.Fatal("nothing of a refused commit may reach the music folder")
	}
	// a file at another size than listed is refused as it lands
	if _, err := beginSend("cccccccccccccccc", []sendEntry{{Path: "C/01.flac", Size: 100, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend("cccccccccccccccc", "C/01.flac", bytes.NewReader(flacBytes(8))); err == nil {
		t.Fatal("a file that isn't its listed size must be refused")
	}
	// a place that wasn't listed is refused as it lands
	if err := uploadSend("cccccccccccccccc", "C/99.flac", bytes.NewReader(flacBytes(92))); err == nil {
		t.Fatal("an unlisted place must be refused")
	}
}

// Finding 1: any error mid-commit takes back what already moved.
func TestCommitErrorTakesEverythingBack(t *testing.T) {
	music, _, _ := sendTestMain(t)
	// a file where the send needs a folder
	if err := os.WriteFile(filepath.Join(music, "B"), []byte("theirs"), 0o644); err != nil {
		t.Fatal(err)
	}
	// (begin checks places one by one; "B/01.flac" isn't there, so it is expected to arrive)
	id := "dddddddddddddddd"
	if _, err := beginSend(id, []sendEntry{{Path: "A/01.flac", Size: 16, Sum: sum16}, {Path: "A/02.flac", Size: 16, Sum: sum16}, {Path: "B/01.flac", Size: 16, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	for _, rel := range []string{"A/01.flac", "A/02.flac", "B/01.flac"} {
		if err := uploadSend(id, rel, bytes.NewReader(flacBytes(8))); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := commitSend(id); err == nil {
		t.Fatal("a commit that can't place a file must fail")
	}
	if exists(filepath.Join(music, "A")) {
		t.Fatal("A/01 and A/02 must be taken back when B can't land")
	}
	if got, _ := os.ReadFile(filepath.Join(music, "B")); string(got) != "theirs" {
		t.Fatal("the music folder's own file must stay as it was")
	}
	if st, _ := sendOutcome(id); st != "failed" {
		t.Fatalf("outcome %q, want failed", st)
	}
}

// Finding 1: an abort can't throw staging away while the commit is moving files.
func TestAbortWaitsForTheCommit(t *testing.T) {
	music, _, _ := sendTestMain(t)
	id := "eeeeeeeeeeeeeeee"
	if _, err := beginSend(id, []sendEntry{{Path: "A/01.flac", Size: 16, Sum: sum16}, {Path: "A/02.flac", Size: 16, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend(id, "A/01.flac", bytes.NewReader(flacBytes(8)))
	_ = uploadSend(id, "A/02.flac", bytes.NewReader(flacBytes(8)))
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
	if err := abortSend(id); err == nil {
		t.Fatal("an abort during a commit must be refused")
	}
	if st, _ := sendOutcome(id); st != "busy" {
		t.Fatalf("outcome during the commit: %q, want busy", st)
	}
	close(release)
	if err := <-done; err != nil {
		t.Fatalf("commit: %v", err)
	}
	if !exists(filepath.Join(music, "A", "01.flac")) || !exists(filepath.Join(music, "A", "02.flac")) {
		t.Fatal("the whole send must land once the commit finishes")
	}
}

// Finding 1: a commit whose answer is lost is asked about, never called off while it may be running.
func TestLostCommitAnswerIsAskedAbout(t *testing.T) {
	music, _, link := sendTestMain(t)
	sendCommitWait, sendOutcomeStep = 200*time.Millisecond, 50*time.Millisecond
	commitStep = func(i int) {
		if i == 0 {
			time.Sleep(600 * time.Millisecond)
		}
	}
	files := srcFiles(t, map[string][]byte{"Big/01.flac": flacBytes(64), "Big/02.flac": flacBytes(64), "Big/03.flac": flacBytes(64)})
	res, err := sendVia(link, files, nil)
	if err != nil || res.Landed != 3 {
		t.Fatalf("a slow commit must still count as sent once it lands: %+v %v", res, err)
	}
	for _, f := range files {
		if !exists(filepath.Join(music, filepath.FromSlash(f.rel))) {
			t.Fatalf("%s must land: the commit was never called off", f.rel)
		}
	}
}

// Finding 3: one send's limits, the main computer's room, sends at once, and what it already has.
func TestSendLimitsAndWhatTheMainHas(t *testing.T) {
	music, _, link := sendTestMain(t)
	many := make([]sendEntry, sendMaxFiles+1)
	for i := range many {
		many[i] = sendEntry{Path: fmt.Sprintf("A/%04d.flac", i), Size: 16, Sum: sum16}
	}
	if _, err := beginSend("ffffffffffffff01", many); err == nil {
		t.Fatal("more files than one send takes must be refused")
	}
	big := make([]sendEntry, 60)
	for i := range big {
		big[i] = sendEntry{Path: fmt.Sprintf("B/%02d.flac", i), Size: maxUploadBytesPerFile, Sum: sum16}
	}
	if _, err := beginSend("ffffffffffffff02", big); err == nil {
		t.Fatal("more bytes than one send takes must be refused")
	}
	sendFreeBytes = func(string) int64 { return 1 << 30 }
	if _, err := beginSend("ffffffffffffff03", []sendEntry{{Path: "C/01.flac", Size: 16, Sum: sum16}}); err == nil {
		t.Fatal("a drive without its floor of room must refuse")
	}
	sendFreeBytes = func(string) int64 { return 1 << 40 }
	for i, id := range []string{"ffffffffffffff04", "ffffffffffffff05", "ffffffffffffff06"} {
		_, err := beginSend(id, []sendEntry{{Path: fmt.Sprintf("D%d/01.flac", i), Size: 16, Sum: sum16}})
		if i < sendMaxActive && err != nil {
			t.Fatalf("send %d: %v", i, err)
		}
		if i == sendMaxActive && err == nil {
			t.Fatal("more sends at once than the main computer takes must be refused")
		}
	}
	resetSendState()
	// what the main computer already has isn't sent again; its own different copy is kept, and counted as kept
	_ = os.MkdirAll(filepath.Join(music, "E"), 0o755)
	_ = os.WriteFile(filepath.Join(music, "E", "01.flac"), flacBytes(56), 0o644)
	_ = os.WriteFile(filepath.Join(music, "E", "02.flac"), []byte("their own, different"), 0o644)
	files := srcFiles(t, map[string][]byte{"E/01.flac": flacBytes(56), "E/02.flac": flacBytes(56), "E/03.flac": flacBytes(56)})
	res, err := sendVia(link, files, nil)
	if err != nil || res.Landed != 1 || res.Already != 1 || res.Kept != 1 {
		t.Fatalf("landed/already/kept: %+v %v", res, err)
	}
	if got, _ := os.ReadFile(filepath.Join(music, "E", "02.flac")); string(got) != "their own, different" {
		t.Fatal("the main computer's own copy must never be replaced")
	}
}

// Finding 3: a drop with more than one send takes is refused before anything is read.
func TestDropBounded(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "Everything")
	_ = os.MkdirAll(dir, 0o755)
	for i := 0; i <= sendMaxFiles; i++ {
		_ = os.WriteFile(filepath.Join(dir, fmt.Sprintf("%04d.flac", i)), nil, 0o644)
	}
	if _, err := sendFilesFor([]string{dir}); !errors.Is(err, errSendTooMuch) {
		t.Fatalf("a drop past one send's files: %v, want errSendTooMuch", err)
	}
}

// Finding 4: names that a Windows main computer can't hold are cleaned the way rips are.
func TestSendNamesAreCleanForWindows(t *testing.T) {
	cases := map[string]string{
		"Who Are You?/01 Who Are You?.flac": "Who Are You/01 Who Are You.flac",
		"AUX/con.flac":                      "AUX_/con_.flac",
		`A:B*C|D<E>F"G/01.flac`:             "A-B-C-D(E)F'G/01.flac",
		"Live. /01 Intro .flac":             "Live/01 Intro .flac",
		`Disc\01.flac`:                      "Disc/01.flac",
		"../01.flac":                        "",
		"???/01.flac":                       "_/01.flac",
	}
	for in, want := range cases {
		if got := cleanSendRel(in); got != want {
			t.Errorf("cleanSendRel(%q) = %q, want %q", in, got, want)
		}
	}
	root := t.TempDir()
	for _, rel := range []string{"Drop/Who?/1.flac", "Drop/Who/1.flac"} {
		p := filepath.Join(root, filepath.FromSlash(rel))
		_ = os.MkdirAll(filepath.Dir(p), 0o755)
		_ = os.WriteFile(p, []byte("x"), 0o644)
	}
	got, err := sendFilesFor([]string{filepath.Join(root, "Drop")})
	if err != nil || len(got) != 2 || got[0].rel == got[1].rel {
		t.Fatalf("two names that clean to one must be told apart: %+v %v", got, err)
	}
	for _, f := range got {
		if strings.ContainsAny(f.rel, `?:*<>|"`) {
			t.Fatalf("%q isn't clean", f.rel)
		}
	}
	// the main computer refuses a name that isn't clean, whoever sends it
	_, _, _ = sendTestMain(t)
	if _, err := beginSend("abababababababab", []sendEntry{{Path: "Who Are You?/01.flac", Size: 16, Sum: sum16}}); err == nil {
		t.Fatal("an unclean name must be refused at begin")
	}
}

// Finding 5: never replaces, decided by the file system in one step.
func TestMoveNeverReplaces(t *testing.T) {
	dir := t.TempDir()
	src, dst := filepath.Join(dir, "src.flac"), filepath.Join(dir, "dst.flac")
	_ = os.WriteFile(src, []byte("new"), 0o644)
	_ = os.WriteFile(dst, []byte("theirs"), 0o644)
	existed, err := moveNoReplace(src, dst)
	if err != nil || !existed {
		t.Fatalf("existed %v err %v", existed, err)
	}
	if got, _ := os.ReadFile(dst); string(got) != "theirs" {
		t.Fatal("a file already there must never be replaced")
	}
	_ = os.Remove(dst)
	if existed, err := moveNoReplace(src, dst); err != nil || existed {
		t.Fatalf("into an empty place: existed %v err %v", existed, err)
	}
	if got, _ := os.ReadFile(dst); string(got) != "new" || exists(src) {
		t.Fatal("the move must land and leave nothing behind")
	}
}

// Finding 6: the main computer's signed login never reaches a log through an error.
func TestSendErrorsCarryNoLogin(t *testing.T) {
	_, main, link := sendTestMain(t)
	main.Close()
	_, err := link.sendCall(http.MethodGet, "ready", nil, nil, time.Second)
	if err == nil {
		t.Fatal("a closed main computer can't answer")
	}
	for _, leak := range []string{"t=", "s=", "u=cassette"} {
		if strings.Contains(err.Error(), leak) {
			t.Fatalf("the error carries the login (%s): %v", leak, err)
		}
	}
	if err := link.getJSON("ping", nil, &struct{}{}); err == nil || strings.Contains(err.Error(), "t=") {
		t.Fatalf("a copy's error must carry no login either: %v", err)
	}
}

// A computer taken off the account stops being able to send within sendReceiversFor, and the cloud is asked with no
// lock held.
func TestReceiversListEndsAndAsksWithoutTheLock(t *testing.T) {
	_, _, _ = sendTestMain(t)
	sendReceiversFor = 80 * time.Millisecond
	if receiverKey(sendTestComputer) != sendTestKey {
		t.Fatal("named, with its key")
	}
	// the cloud away: the old list, which still names it, must stop counting once it ends (it fails closed)
	receiversAsk = func() (map[string]string, error) { return nil, errors.New("cloud away") }
	time.Sleep(100 * time.Millisecond)
	if receiverKey(sendTestComputer) != "" {
		t.Fatal("an old list with the cloud away must refuse (it fails closed)")
	}
	receiversAsk = func() (map[string]string, error) { return map[string]string{}, nil }
	time.Sleep(100 * time.Millisecond)
	if receiverKey(sendTestComputer) != "" {
		t.Fatal("a computer the cloud no longer names must be refused once the list ends")
	}
	// one slow ask doesn't hold everyone else
	resetSendState()
	started, release := make(chan struct{}), make(chan struct{})
	var once sync.Once
	receiversAsk = func() (map[string]string, error) {
		once.Do(func() { close(started) })
		<-release
		return map[string]string{sendTestComputer: sendTestKey}, nil
	}
	first := make(chan struct{})
	go func() { receiverKey(sendTestComputer); close(first) }()
	<-started
	answered := make(chan string, 1)
	go func() { answered <- receiverKey("22222222-2222-4333-8444-555555555555") }()
	select {
	case <-answered:
	case <-time.After(time.Second):
		close(release)
		t.Fatal("a second ask must not wait behind the first one's cloud call")
	}
	close(release)
	<-first
}

// The main computer's away word has an end when nobody can renew it.
func TestMainReachableEnds(t *testing.T) {
	prev := mainAnswers
	mainAnswers = func() *bool { return nil }
	t.Cleanup(func() { mainAnswers = prev })
	yes := true
	satMu.Lock()
	satLive.MainReach, satLive.MainReachAt, satLive.MainAsking = &yes, time.Now().Add(-10*time.Minute), false
	satMu.Unlock()
	got := satMainReach()
	// let its background ask finish before the stand-in goes back
	for deadline := time.Now().Add(time.Second); time.Now().Before(deadline); time.Sleep(5 * time.Millisecond) {
		satMu.Lock()
		asking := satLive.MainAsking
		satMu.Unlock()
		if !asking {
			break
		}
	}
	if got != nil {
		t.Fatal("an answer ten minutes old that nobody could renew must read as unknown")
	}
}

// The disc-gone signal always lands on a receiving computer. The rip waiting here goes only once the disc is checked
// to be really gone (TestSpinDownKeepsTheRipHere), not on the signal itself.
func TestDiscGoneAlwaysLandsOnAReceivingComputer(t *testing.T) {
	prevData, prevOn := sidecarDataDir, satelliteOn.Load()
	sidecarDataDir = t.TempDir()
	satelliteOn.Store(true)
	t.Cleanup(func() { sidecarDataDir = prevData; satelliteOn.Store(prevOn) })
	_ = os.MkdirAll(filepath.Join(sendOutRoot(), "Alvvays", "Blue Rev"), 0o755)
	ran := false
	satelliteReset(func(w http.ResponseWriter, r *http.Request) { ran = true })(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/rip/reset", nil))
	if !ran {
		t.Fatal("the disc-gone signal must land whether or not the main computer answers")
	}
	if !exists(sendOutRoot()) {
		t.Fatal("the signal alone must not throw the rip away: a drive winding down sends it too")
	}
	dropRipHere()
	if exists(sendOutRoot()) {
		t.Fatal("a rip that can't be finished now must go once the disc is really gone")
	}
}

// A stopped rip of the same disc carries on; another disc starts clean.
func TestRipFolderKeepsOnlyThisDisc(t *testing.T) {
	root := t.TempDir()
	keep := filepath.Join(root, "Alvvays", "Blue Rev")
	_ = os.MkdirAll(keep, 0o755)
	_ = os.WriteFile(filepath.Join(keep, "01.flac"), []byte("x"), 0o644)
	_ = os.MkdirAll(filepath.Join(root, "Alvvays", "Antisocialites"), 0o755)
	_ = os.MkdirAll(filepath.Join(root, "Weyes Blood", "Titanic Rising"), 0o755)
	keepOnlyRip(root, keep)
	if !exists(filepath.Join(keep, "01.flac")) {
		t.Fatal("the same disc's songs must stay for the rip to carry on")
	}
	if exists(filepath.Join(root, "Alvvays", "Antisocialites")) || exists(filepath.Join(root, "Weyes Blood")) {
		t.Fatal("any other disc's leftovers must go")
	}
}

// A send nobody is sending goes after sendStagingFor; one whose files keep arriving stays, however long it has run.
func TestStaleSendsGoAndLiveOnesStay(t *testing.T) {
	_, _, _ = sendTestMain(t)
	for _, id := range []string{"1111111111111111", "2222222222222222"} {
		if _, err := beginSend(id, []sendEntry{{Path: "A" + id[:1] + "/01.flac", Size: 16, Sum: sum16}, {Path: "A" + id[:1] + "/02.flac", Size: 16, Sum: sum16}}); err != nil {
			t.Fatal(err)
		}
	}
	_ = uploadSend("1111111111111111", "A1/01.flac", bytes.NewReader(flacBytes(8)))
	long := time.Now().Add(-2 * sendStagingFor)
	lookupSend("2222222222222222").touched = long
	live := lookupSend("1111111111111111")
	live.touched = long
	if err := uploadSend("1111111111111111", "A1/02.flac", bytes.NewReader(flacBytes(8))); err != nil {
		t.Fatal(err)
	}
	stale := lookupSend("2222222222222222").staging
	_ = os.MkdirAll(stale, 0o755)
	sweepSends()
	if lookupSend("2222222222222222") != nil || exists(stale) {
		t.Fatal("a send nobody has touched for an hour must go, with its staging")
	}
	if lookupSend("1111111111111111") == nil || !exists(filepath.Join(live.staging, "A1", "01.flac")) {
		t.Fatal("a send whose files are still arriving must stay")
	}
	if _, err := commitSend("1111111111111111"); err != nil {
		t.Fatalf("and still commit: %v", err)
	}
}

// Finding 1: the receiving computer's rip goes only once the main computer has answered; when its answer to the commit
// never came, the rip stays and the window says to look first.
func TestRipStaysUntilTheMainComputerAnswers(t *testing.T) {
	prevData, prevSend := sidecarDataDir, sendRipHome
	sidecarDataDir = t.TempDir()
	t.Cleanup(func() { sidecarDataDir, sendRipHome = prevData, prevSend })
	rel := &MatchedRelease{Album: "Blue Rev", AlbumArtist: "Alvvays", Tracks: []RippedTrackMeta{{Position: 1, Title: "01"}}}
	dir := filepath.Join(sendOutRoot(), "Alvvays", "Blue Rev")
	song := landedPath(dir, rel, rel.Tracks[0])
	rip := func() *RipProgress {
		_ = os.MkdirAll(dir, 0o755)
		_ = os.WriteFile(song, flacBytes(8), 0o644)
		return &RipProgress{TrackCount: 1, LandedDir: dir, Tracks: []TrackRipStatus{{Position: 1, State: "done"}}}
	}
	cases := []struct {
		name  string
		res   sendResult
		err   error
		state string
		end   string
		kept  bool
	}{
		{"its answer never came", sendResult{}, errSendUnsure, "error", "unsure", true},
		{"it said no (nothing landed: a send is whole or nothing)", sendResult{}, errors.New("commit: refused"), "error", "failed", false},
		{"it took it", sendResult{Landed: 1}, nil, "done", "sent", false},
		{"it kept its own copy", sendResult{Kept: 1}, nil, "done", "had", false},
	}
	for _, c := range cases {
		prog := rip()
		sendRipHome = func(string) (sendResult, error) { return c.res, c.err }
		finalizeSentRip(prog, rel)
		if prog.State != c.state || prog.SendEnd != c.end {
			t.Errorf("%s: state %q end %q, want %q %q", c.name, prog.State, prog.SendEnd, c.state, c.end)
		}
		if got := exists(song); got != c.kept {
			t.Errorf("%s: rip kept here %v, want %v", c.name, got, c.kept)
		}
	}
}
