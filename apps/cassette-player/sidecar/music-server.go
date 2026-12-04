// The music server's keeper (board #168, BUG-867; the founder, 2026-12-02: "Yes, restart and tell").
//
// The bundled Navidrome is the hub's music server: the phones' songs and covers and this computer's own playback
// all come from it. It used to be started once and never watched. Nothing waited on the process, so when it
// stopped (on 2026-11-30 a cleanup by name, `pkill -f "Resources/navidrome"`, stopped the founder's) the hub carried
// on without it for two days, its gateway answering every phone with a proxy error and the person told nothing.
//
// Now the keeper waits on the process and asks it /ping every few seconds. When it exits, or stops answering for
// half a minute, the keeper starts it again, waiting a little longer after each try that doesn't hold (1s, 5s, 15s,
// 30s, then once a minute, for as long as the hub runs: a cause that clears, a drive plugged back in, brings it
// back by itself). It only ever stops the process it started, never anything by name, and it never starts a server
// over one it didn't start: a stranger answering on the port is left alone (card #168's other half, still open).
//
// What happened is kept for the window (GET /api/music-server: a short note when it came back, the one thing to do
// when it keeps failing) and for the phones' gateway, which gives no answer while the server is down, so a phone
// sees this computer as out of reach instead of a run of failed songs (lan-tls.go).

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"
)

// What the window is told about the music server.
const (
	serverUp         = "up"         // answering
	serverRestarting = "restarting" // down, being started again
	serverFailing    = "failing"    // down, and tries keep not holding: the person has one thing to do
)

// Why it went down, in the keeper's own words (the window words them for the person).
const (
	whyStopped    = "stopped"           // the process exited
	whyHung       = "stopped answering" // the process ran but /ping went unanswered
	whyNoStart    = "won't start"       // a try exited, or never answered
	whyPortHeld   = "port held"         // something else answers on its port: never started over
	whyStartError = "can't run"         // the program itself couldn't be run
)

// serverProcess is one running music server, as the keeper sees it.
type serverProcess interface {
	// Done is closed once the process has exited.
	Done() <-chan struct{}
	// Stop asks it to stop, makes it after a grace period, and returns once it has exited.
	Stop()
	Pid() int
}

// keeperConfig is the keeper's clock and its two ways of touching the world, so a test can stand in for both.
type keeperConfig struct {
	start   func() (serverProcess, error)  // starts a new music server
	answers func(ctx context.Context) bool // whether something answers /ping on the server's port

	checkEvery   time.Duration   // how often a running server is asked /ping
	pingTimeout  time.Duration   // how long one ask waits
	missesToHang int             // asks in a row left unanswered before a running server counts as hung
	readyWithin  time.Duration   // how long a new server has to answer before the try counts as failed
	stableAfter  time.Duration   // up this long, and a run of tries that didn't hold is over
	backoff      []time.Duration // the wait before each try in a run; the last repeats
	failingAfter int             // tries in a run that didn't hold before the person is told to act
}

func defaultKeeperConfig() keeperConfig {
	return keeperConfig{
		checkEvery:   5 * time.Second,
		pingTimeout:  4 * time.Second,
		missesToHang: 6,
		readyWithin:  90 * time.Second, // what startup has always allowed: a database upgrade after an update takes a while
		stableAfter:  2 * time.Minute,
		backoff:      []time.Duration{1 * time.Second, 5 * time.Second, 15 * time.Second, 30 * time.Second, 60 * time.Second},
		failingAfter: 3,
	}
}

// musicServerStatus is what GET /api/music-server answers.
type musicServerStatus struct {
	State string `json:"state"`
	Why   string `json:"why,omitempty"`
	// Restarts is how many times the keeper brought it back since the hub started; RestartedAt the last.
	Restarts    int        `json:"restarts"`
	RestartedAt *time.Time `json:"restartedAt,omitempty"`
	// DownSince is when it went down, while it is down.
	DownSince *time.Time `json:"downSince,omitempty"`
	// Tries is how many tries in a row haven't held; NextTryAt is when the next one starts.
	Tries     int        `json:"tries,omitempty"`
	NextTryAt *time.Time `json:"nextTryAt,omitempty"`
	Pid       int        `json:"pid,omitempty"`
}

type musicKeeper struct {
	cfg keeperConfig

	mu       sync.Mutex
	proc     serverProcess
	status   musicServerStatus
	stopping bool
	quit     chan struct{} // closed by shutdown
	changed  chan struct{} // closed and replaced whenever status changes (tests wait on it)
}

func newMusicKeeper(cfg keeperConfig) *musicKeeper {
	return &musicKeeper{cfg: cfg, quit: make(chan struct{}), changed: make(chan struct{}), status: musicServerStatus{State: serverUp}}
}

// keeper is the hub's music-server keeper; nil outside the app (Docker, run-native.sh), where nothing is supervised.
var (
	keeperMu sync.Mutex
	keeper   *musicKeeper
)

func currentKeeper() *musicKeeper {
	keeperMu.Lock()
	defer keeperMu.Unlock()
	return keeper
}

// musicServerDown is whether the hub knows its music server is down. A hub that doesn't keep one never says so.
func musicServerDown() bool {
	k := currentKeeper()
	return k != nil && k.Status().State != serverUp
}

// Status is a copy of what the keeper knows.
func (k *musicKeeper) Status() musicServerStatus {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.status
}

func (k *musicKeeper) update(f func(s *musicServerStatus)) {
	k.mu.Lock()
	f(&k.status)
	close(k.changed)
	k.changed = make(chan struct{})
	k.mu.Unlock()
}

// waitChange returns a channel closed at the next change of status.
func (k *musicKeeper) waitChange() <-chan struct{} {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.changed
}

func (k *musicKeeper) isStopping() bool {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.stopping
}

// setProc makes p the server the keeper runs. A server started while the keeper was being shut down is stopped
// at once, so none outlives it; false then.
func (k *musicKeeper) setProc(p serverProcess) bool {
	k.mu.Lock()
	k.proc = p
	stopping := k.stopping
	k.mu.Unlock()
	if stopping {
		p.Stop()
		return false
	}
	return true
}

// shutdown stops the keeper and the server it runs, for good: the hub is quitting or starting over. Nothing is
// started after it begins, so a deliberate stop is never taken for one to undo.
func (k *musicKeeper) shutdown() {
	k.mu.Lock()
	if !k.stopping {
		k.stopping = true
		close(k.quit)
	}
	p := k.proc
	k.mu.Unlock()
	if p != nil {
		p.Stop()
	}
}

// sleep waits d, or until shutdown; false when the keeper is stopping.
func (k *musicKeeper) sleep(d time.Duration) bool {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-t.C:
		return !k.isStopping()
	case <-k.quit:
		return false
	}
}

func (k *musicKeeper) ask() bool {
	ctx, cancel := context.WithTimeout(context.Background(), k.cfg.pingTimeout)
	defer cancel()
	return k.cfg.answers(ctx)
}

// readyResult is how a new server's first moments went.
type readyResult int

const (
	ready readyResult = iota
	exitedEarly
	neverAnswered
	stoppedMeanwhile
)

// waitReady waits for p to answer /ping, to exit, or for within to pass.
func (k *musicKeeper) waitReady(p serverProcess, within time.Duration) readyResult {
	deadline := time.Now().Add(within)
	step := k.cfg.checkEvery / 10
	if step < 50*time.Millisecond {
		step = 50 * time.Millisecond
	}
	if step > 500*time.Millisecond {
		step = 500 * time.Millisecond
	}
	for {
		select {
		case <-p.Done():
			return exitedEarly
		case <-k.quit:
			return stoppedMeanwhile
		default:
		}
		if k.ask() {
			// A ping answered by a server that is already on its way out is not ours answering.
			select {
			case <-p.Done():
				return exitedEarly
			default:
				return ready
			}
		}
		if time.Now().After(deadline) {
			return neverAnswered
		}
		select {
		case <-p.Done():
			return exitedEarly
		case <-k.quit:
			return stoppedMeanwhile
		case <-time.After(step):
		}
	}
}

// watch follows a running server until it exits or stops answering, and says which; "" when the keeper stops.
func (k *musicKeeper) watch(p serverProcess) string {
	t := time.NewTicker(k.cfg.checkEvery)
	defer t.Stop()
	misses := 0
	for {
		select {
		case <-p.Done():
			if k.isStopping() {
				return ""
			}
			log.Printf("music server: it stopped (pid %d); starting it again", p.Pid())
			return whyStopped
		case <-k.quit:
			return ""
		case <-t.C:
			if k.ask() {
				misses = 0
				continue
			}
			misses++
			if misses < k.cfg.missesToHang {
				continue
			}
			select {
			case <-p.Done(): // it exited while being asked: that's a stop, not a hang
				if k.isStopping() {
					return ""
				}
				log.Printf("music server: it stopped (pid %d); starting it again", p.Pid())
				return whyStopped
			default:
			}
			log.Printf("music server: no answer for %s (pid %d); stopping it to start it again", time.Duration(misses)*k.cfg.checkEvery, p.Pid())
			p.Stop() // only the process this keeper started, never anything by name
			if k.isStopping() {
				return ""
			}
			return whyHung
		}
	}
}

// try starts one new server and waits for it to answer: the server and "" when it did, else nil and why not.
func (k *musicKeeper) try() (serverProcess, string) {
	// Never over a server this keeper didn't start: its own has exited, so whatever answers is someone else's.
	if k.ask() {
		return nil, whyPortHeld
	}
	p, err := k.cfg.start()
	if err != nil {
		log.Printf("music server: couldn't run it: %v", err)
		return nil, whyStartError
	}
	if !k.setProc(p) {
		return nil, ""
	}
	switch k.waitReady(p, k.cfg.readyWithin) {
	case ready:
		return p, ""
	case exitedEarly:
		return nil, whyNoStart
	case neverAnswered:
		p.Stop()
		return nil, whyNoStart
	default: // stoppedMeanwhile: shutdown stops whatever it finds
		p.Stop()
		return nil, ""
	}
}

func (k *musicKeeper) backoffFor(tries int) time.Duration {
	b := k.cfg.backoff
	if len(b) == 0 {
		return time.Second
	}
	if tries >= len(b) {
		return b[len(b)-1]
	}
	return b[tries]
}

// run keeps the server started at launch (first, already answering) going for the life of the hub.
func (k *musicKeeper) run(first serverProcess) {
	if !k.setProc(first) {
		return
	}
	k.update(func(s *musicServerStatus) { s.State, s.Pid = serverUp, first.Pid() })
	p := first
	upSince := time.Now()
	tries := 0 // tries in this run that haven't held
	for {
		why := k.watch(p)
		if why == "" {
			return
		}
		down := time.Now()
		// A server that held for a good while ends the run; one that went down soon after it came back doesn't.
		if down.Sub(upSince) >= k.cfg.stableAfter {
			tries = 0
		}
		for {
			wait := k.backoffFor(tries)
			next := time.Now().Add(wait)
			state := serverRestarting
			if tries >= k.cfg.failingAfter {
				state = serverFailing
			}
			k.update(func(s *musicServerStatus) {
				s.State, s.Why, s.Tries, s.Pid = state, why, tries, 0
				if s.DownSince == nil {
					s.DownSince = &down
				}
				s.NextTryAt = &next
			})
			if !k.sleep(wait) {
				return
			}
			tries++
			np, whyNot := k.try()
			if k.isStopping() {
				return
			}
			if np != nil {
				p, upSince = np, time.Now()
				at := upSince
				was := k.Status().DownSince
				k.update(func(s *musicServerStatus) {
					s.State, s.Why, s.Tries, s.Pid = serverUp, "", 0, np.Pid()
					s.Restarts++
					s.RestartedAt, s.DownSince, s.NextTryAt = &at, nil, nil
				})
				gone := ""
				if was != nil {
					gone = fmt.Sprintf(" after %s down", at.Sub(*was).Round(time.Second))
				}
				log.Printf("music server: running again (pid %d)%s", np.Pid(), gone)
				break
			}
			why = whyNot
			if tries == k.cfg.failingAfter {
				log.Printf("music server: %d tries haven't held (%s); the window says what to do, and it keeps trying every %s", tries, why, k.backoffFor(tries))
			} else {
				log.Printf("music server: try %d didn't hold (%s)", tries, why)
			}
		}
	}
}

// handleMusicServer answers the window: what the keeper knows, or that this hub doesn't keep one.
func handleMusicServer(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	k := currentKeeper()
	if k == nil {
		_ = json.NewEncoder(w).Encode(map[string]any{"state": "unkept"})
		return
	}
	_ = json.NewEncoder(w).Encode(k.Status())
}
