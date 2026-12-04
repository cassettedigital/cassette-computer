package main

import (
	"context"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"
)

// fakeWorld stands in for this computer: the servers the keeper starts, and whatever answers on their port.
type fakeWorld struct {
	mu       sync.Mutex
	procs    []*fakeProc
	stranger bool                   // someone else's server answers on the port
	next     func(n int) fakeBehave // how the nth server started (1-based) behaves
	starts   int
}

type fakeBehave int

const (
	behaveOK         fakeBehave = iota // answers until stopped
	behaveExit                         // exits at once, never answering (a server that won't start)
	behaveNeverReady                   // runs, never answers
)

type fakeProc struct {
	w         *fakeWorld
	pid       int
	done      chan struct{}
	once      sync.Once
	answering bool
	stops     int
}

func (p *fakeProc) Done() <-chan struct{} { return p.done }
func (p *fakeProc) Pid() int              { return p.pid }
func (p *fakeProc) Stop() {
	p.w.mu.Lock()
	p.stops++
	p.w.mu.Unlock()
	p.exit()
}
func (p *fakeProc) exit() {
	p.w.mu.Lock()
	p.answering = false
	p.w.mu.Unlock()
	p.once.Do(func() { close(p.done) })
}
func (p *fakeProc) setAnswering(on bool) {
	p.w.mu.Lock()
	p.answering = on
	p.w.mu.Unlock()
}
func (p *fakeProc) stopCount() int {
	p.w.mu.Lock()
	defer p.w.mu.Unlock()
	return p.stops
}

func (w *fakeWorld) start() (serverProcess, error) {
	w.mu.Lock()
	w.starts++
	n := w.starts
	b := behaveOK
	if w.next != nil {
		b = w.next(n)
	}
	p := &fakeProc{w: w, pid: 1000 + n, done: make(chan struct{}), answering: b == behaveOK}
	w.procs = append(w.procs, p)
	w.mu.Unlock()
	if b == behaveExit {
		p.exit()
	}
	return p, nil
}

func (w *fakeWorld) answers(ctx context.Context) bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.stranger {
		return true
	}
	for _, p := range w.procs {
		if p.answering {
			return true
		}
	}
	return false
}

func (w *fakeWorld) startCount() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.starts
}

func (w *fakeWorld) setStranger(on bool) {
	w.mu.Lock()
	w.stranger = on
	w.mu.Unlock()
}

func (w *fakeWorld) proc(i int) *fakeProc {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.procs[i]
}

// quickKeeper is a keeper on a test's clock: checks every 10ms, a hang after 3 missed asks, tries 10, 20, 40ms apart.
func quickKeeper(w *fakeWorld) *musicKeeper {
	return newMusicKeeper(keeperConfig{
		start:        w.start,
		answers:      w.answers,
		checkEvery:   10 * time.Millisecond,
		pingTimeout:  5 * time.Millisecond,
		missesToHang: 3,
		readyWithin:  200 * time.Millisecond,
		stableAfter:  time.Second,
		backoff:      []time.Duration{10 * time.Millisecond, 20 * time.Millisecond, 40 * time.Millisecond},
		failingAfter: 3,
	})
}

// runFirst starts the server the hub launched with and hands it to the keeper.
func runFirst(t *testing.T, w *fakeWorld, k *musicKeeper) *fakeProc {
	t.Helper()
	p, _ := w.start()
	go k.run(p)
	t.Cleanup(k.shutdown)
	waitFor(t, k, "the first server up", func(s musicServerStatus) bool { return s.State == serverUp && s.Pid == p.Pid() })
	return p.(*fakeProc)
}

func waitFor(t *testing.T, k *musicKeeper, what string, ok func(musicServerStatus) bool) musicServerStatus {
	t.Helper()
	deadline := time.After(5 * time.Second)
	for {
		ch := k.waitChange()
		if s := k.Status(); ok(s) {
			return s
		}
		select {
		case <-ch:
		case <-deadline:
			t.Fatalf("waiting for %s; status is %+v", what, k.Status())
		}
	}
}

func TestKeeperStartsAgainAServerThatExits(t *testing.T) {
	w := &fakeWorld{}
	k := quickKeeper(w)
	first := runFirst(t, w, k)

	first.exit() // it stops on its own, as a `pkill` by name made it on 2026-11-30
	down := waitFor(t, k, "the keeper to see it down", func(s musicServerStatus) bool { return s.State != serverUp })
	if down.State != serverRestarting || down.Why != whyStopped || down.DownSince == nil {
		t.Fatalf("down status = %+v, want restarting, why %q, with when", down, whyStopped)
	}
	up := waitFor(t, k, "the server back", func(s musicServerStatus) bool { return s.State == serverUp && s.Restarts == 1 })
	if up.RestartedAt == nil || up.DownSince != nil || up.Why != "" || up.Pid == first.Pid() {
		t.Fatalf("back up status = %+v", up)
	}
	if n := w.startCount(); n != 2 {
		t.Fatalf("servers started = %d, want 2 (the first and one restart)", n)
	}
	if first.stopCount() != 0 {
		t.Fatalf("the exited server was stopped %d times; nothing should stop a process that has already exited", first.stopCount())
	}
}

func TestKeeperStopsAndStartsAgainAServerThatStopsAnswering(t *testing.T) {
	w := &fakeWorld{}
	k := quickKeeper(w)
	first := runFirst(t, w, k)

	first.setAnswering(false) // still running, no longer answering /ping
	up := waitFor(t, k, "a new server up", func(s musicServerStatus) bool { return s.State == serverUp && s.Restarts == 1 })
	if first.stopCount() != 1 {
		t.Fatalf("the hung server was stopped %d times, want 1", first.stopCount())
	}
	if up.Pid == first.Pid() {
		t.Fatalf("the hung server is still the one kept")
	}
}

func TestKeeperAnAnsweringServerIsLeftAlone(t *testing.T) {
	w := &fakeWorld{}
	k := quickKeeper(w)
	first := runFirst(t, w, k)
	time.Sleep(150 * time.Millisecond) // fifteen checks
	if s := k.Status(); s.State != serverUp || s.Restarts != 0 || w.startCount() != 1 || first.stopCount() != 0 {
		t.Fatalf("a healthy server was touched: status %+v, starts %d, stops %d", s, w.startCount(), first.stopCount())
	}
}

func TestKeeperSaysFailingWhenTriesKeepNotHolding(t *testing.T) {
	var mu sync.Mutex
	broken := true
	w := &fakeWorld{next: func(n int) fakeBehave {
		mu.Lock()
		defer mu.Unlock()
		if n > 1 && broken {
			return behaveExit
		}
		return behaveOK
	}}
	k := quickKeeper(w)
	first := runFirst(t, w, k)

	first.exit()
	failing := waitFor(t, k, "failing", func(s musicServerStatus) bool { return s.State == serverFailing })
	if failing.Tries < 3 || failing.Why != whyNoStart || failing.NextTryAt == nil {
		t.Fatalf("failing status = %+v, want 3 or more tries that didn't start, and when the next is", failing)
	}
	// It keeps trying, a little further apart each time, never giving up.
	before := w.startCount()
	waitFor(t, k, "more tries", func(s musicServerStatus) bool { return w.startCount() >= before+2 })
	if s := k.Status(); s.State != serverFailing {
		t.Fatalf("still broken, status = %+v, want failing", s)
	}

	mu.Lock()
	broken = false // the cause clears (a drive plugged back in)
	mu.Unlock()
	up := waitFor(t, k, "it back by itself", func(s musicServerStatus) bool { return s.State == serverUp })
	if up.Restarts != 1 || up.Tries != 0 || up.RestartedAt == nil {
		t.Fatalf("recovered status = %+v, want one restart and the run of tries over", up)
	}
}

func TestKeeperWaitsLongerAfterEachTryThatDoesntHold(t *testing.T) {
	k := quickKeeper(&fakeWorld{})
	got := []time.Duration{k.backoffFor(0), k.backoffFor(1), k.backoffFor(2), k.backoffFor(3), k.backoffFor(9)}
	want := []time.Duration{10 * time.Millisecond, 20 * time.Millisecond, 40 * time.Millisecond, 40 * time.Millisecond, 40 * time.Millisecond}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("waits = %v, want %v", got, want)
		}
	}
	d := defaultKeeperConfig()
	if d.backoff[0] > 2*time.Second || d.backoff[len(d.backoff)-1] != time.Minute {
		t.Fatalf("the hub's own waits = %v: a first try within a couple of seconds, then once a minute", d.backoff)
	}
	if hang := time.Duration(d.missesToHang) * d.checkEvery; hang > time.Minute {
		t.Fatalf("a hung server is noticed after %s; it should be well under a minute", hang)
	}
}

func TestKeeperCountsAServerThatDiesSoonAfterComingBackAsNotHolding(t *testing.T) {
	w := &fakeWorld{}
	k := quickKeeper(w)
	first := runFirst(t, w, k)
	first.exit()
	for i := 1; i <= 3; i++ {
		waitFor(t, k, "back up", func(s musicServerStatus) bool { return s.State == serverUp && s.Restarts == i })
		w.proc(i).exit() // dies again well inside stableAfter
	}
	s := waitFor(t, k, "failing", func(s musicServerStatus) bool { return s.State == serverFailing })
	if s.Tries < 3 {
		t.Fatalf("a server that keeps dying soon after each start: status %+v, want failing after 3 tries", s)
	}
}

func TestKeeperNeverStartsOverAServerItDidntStart(t *testing.T) {
	w := &fakeWorld{}
	k := quickKeeper(w)
	first := runFirst(t, w, k)

	w.setStranger(true) // someone else's server answers on the port once ours is gone
	first.exit()
	s := waitFor(t, k, "failing with the port held", func(s musicServerStatus) bool { return s.State == serverFailing })
	if s.Why != whyPortHeld {
		t.Fatalf("status = %+v, want why %q", s, whyPortHeld)
	}
	if n := w.startCount(); n != 1 {
		t.Fatalf("started %d servers over a stranger's, want none after the first", n)
	}

	w.setStranger(false) // it goes away: the keeper's own comes back
	waitFor(t, k, "ours back", func(s musicServerStatus) bool { return s.State == serverUp && s.Restarts == 1 })
}

func TestKeeperShutdownIsNeverUndone(t *testing.T) {
	w := &fakeWorld{}
	k := quickKeeper(w)
	first := runFirst(t, w, k)

	k.shutdown() // the hub is quitting, or starting over for a new role
	if first.stopCount() != 1 {
		t.Fatalf("shutdown stopped the server %d times, want 1", first.stopCount())
	}
	time.Sleep(100 * time.Millisecond)
	if n := w.startCount(); n != 1 {
		t.Fatalf("started %d servers after shutdown, want none", n-1)
	}
	if s := k.Status(); s.State != serverUp || s.Restarts != 0 {
		t.Fatalf("a deliberate stop was told to the window: %+v", s)
	}
}

func TestStartupSeesAServerThatExitsBeforeAnswering(t *testing.T) {
	w := &fakeWorld{next: func(int) fakeBehave { return behaveExit }}
	k := quickKeeper(w)
	p, _ := w.start()
	if got := k.waitReady(p, time.Second); got != exitedEarly {
		t.Fatalf("waitReady = %v, want exitedEarly (BUG-867: this was never seen)", got)
	}
	w2 := &fakeWorld{next: func(int) fakeBehave { return behaveNeverReady }}
	k2 := quickKeeper(w2)
	p2, _ := w2.start()
	if got := k2.waitReady(p2, 50*time.Millisecond); got != neverAnswered {
		t.Fatalf("waitReady = %v, want neverAnswered", got)
	}
}

// withKeeperState makes the hub's keeper say state for the length of a test.
func withKeeperState(t *testing.T, state string) {
	t.Helper()
	k := newMusicKeeper(defaultKeeperConfig())
	k.status.State = state
	keeperMu.Lock()
	was := keeper
	keeper = k
	keeperMu.Unlock()
	t.Cleanup(func() {
		keeperMu.Lock()
		keeper = was
		keeperMu.Unlock()
	})
}

// askGateway sends one plain request to the gateway: the status code, or the error when nothing answered.
func askGateway(t *testing.T, gw *httptest.Server, path string) (int, error) {
	t.Helper()
	client := &http.Client{Timeout: 3 * time.Second, Transport: &http.Transport{DisableKeepAlives: true}}
	resp, err := client.Get(gw.URL + path)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode, nil
}

func TestGatewayGivesPhonesNoAnswerWhileTheMusicServerIsDown(t *testing.T) {
	nd := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer nd.Close()
	target, _ := url.Parse(nd.URL)
	gw := httptest.NewServer(lanHandler(target))
	defer gw.Close()

	withKeeperState(t, serverUp)
	for _, path := range []string{"/", "/ping", "/rest/ping.view"} {
		if code, err := askGateway(t, gw, path); err != nil || code != http.StatusOK {
			t.Fatalf("up: %s answered %d, %v; want 200", path, code, err)
		}
	}

	for _, state := range []string{serverRestarting, serverFailing} {
		withKeeperState(t, state)
		for _, path := range []string{"/", "/ping", "/rest/ping.view", "/rest/stream.view", "/rest/getCoverArt.view"} {
			if code, err := askGateway(t, gw, path); err == nil {
				t.Fatalf("%s: %s answered %d; a phone takes any answer as reachable, so there must be none", state, path, code)
			}
		}
	}
}

func TestGatewayGivesNoAnswerWhenNothingListensBehindIt(t *testing.T) {
	// a port nothing listens on: Navidrome gone before the keeper has noticed
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	dead := ln.Addr().String()
	ln.Close()
	target, _ := url.Parse("http://" + dead)
	gw := httptest.NewServer(lanHandler(target))
	defer gw.Close()
	withKeeperState(t, serverUp)

	if _, err := askGateway(t, gw, "/rest/ping.view"); err == nil {
		t.Fatalf("a refused connection behind the gateway still got an answer (it was a 502 per song on 2026-11-30)")
	}
	// the root never reaches Navidrome, so it still answers while the keeper says up
	if code, err := askGateway(t, gw, "/"); err != nil || code != http.StatusOK {
		t.Fatalf("/ answered %d, %v", code, err)
	}
}

func TestMusicServerAnswersTheWindow(t *testing.T) {
	keeperMu.Lock()
	was := keeper
	keeper = nil
	keeperMu.Unlock()
	t.Cleanup(func() { keeperMu.Lock(); keeper = was; keeperMu.Unlock() })

	rec := httptest.NewRecorder()
	handleMusicServer(rec, httptest.NewRequest(http.MethodGet, "/api/music-server", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"state":"unkept"`) {
		t.Fatalf("no keeper: %d %s", rec.Code, rec.Body.String())
	}
	if musicServerDown() {
		t.Fatalf("a hub that keeps no music server said it was down")
	}

	withKeeperState(t, serverFailing)
	rec = httptest.NewRecorder()
	handleMusicServer(rec, httptest.NewRequest(http.MethodGet, "/api/music-server", nil))
	if !strings.Contains(rec.Body.String(), `"state":"failing"`) || !musicServerDown() {
		t.Fatalf("failing: %s", rec.Body.String())
	}
}

// The real process: started, waited on from the start, stopped with its group. POSIX only (a shell script stands in
// for Navidrome).
func TestNavidromeProcIsWaitedOnAndStopped(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("a shell script stands in for Navidrome")
	}
	dir := t.TempDir()
	was := sidecarDataDir
	sidecarDataDir = dir
	t.Cleanup(func() { sidecarDataDir = was })

	long := filepath.Join(dir, "long-server")
	if err := os.WriteFile(long, []byte("#!/bin/sh\necho started\nexec sleep 30\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	p, err := spawnNavidrome(long)
	if err != nil {
		t.Fatal(err)
	}
	select {
	case <-p.Done():
		t.Fatal("exited at once")
	case <-time.After(100 * time.Millisecond):
	}
	start := time.Now()
	p.Stop()
	select {
	case <-p.Done():
	default:
		t.Fatal("Stop returned before the process exited")
	}
	if time.Since(start) > 5*time.Second {
		t.Fatalf("SIGTERM didn't stop it; it took the SIGKILL")
	}
	p.Stop() // a second stop of an exited process is harmless

	short := filepath.Join(dir, "short-server")
	if err := os.WriteFile(short, []byte("#!/bin/sh\nexit 3\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	q, err := spawnNavidrome(short)
	if err != nil {
		t.Fatal(err)
	}
	select {
	case <-q.Done():
	case <-time.After(5 * time.Second):
		t.Fatal("an exit was never seen")
	}
	if b, _ := os.ReadFile(filepath.Join(dir, "navidrome.log")); !strings.Contains(string(b), "started") {
		t.Fatalf("its output didn't reach navidrome.log: %q", b)
	}
}
