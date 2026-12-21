// awake.go - keeps the computer from idling to sleep while a disc rips (BUG-1609, board card #1896).
//
// A laptop that idles to sleep in the middle of a rip cuts it off, and on a receiving computer the songs already ripped
// are thrown away by design (dropRipHere), so the whole disc rips again. So a rip, and its send home, hold one
// "don't idle to sleep" claim with the operating system, and let it go the moment they end, however they end.
//
// Only IDLE sleep is held. The person can still put the computer to sleep, close the lid, or let the screen go dark:
// nothing here keeps the screen on or fights a sleep they asked for. The OS also drops the claim by itself if this
// program dies, so a crash can never leave a computer awake.
//
// Never blocks a rip: when the OS refuses (or the way to ask is missing, such as a Linux without logind), the rip goes
// on and the refusal is logged once.

package main

import (
	"log"
	"sync"
)

// sleepInhibitor is the per-OS way to hold idle sleep off. hold returns the way to let go, or an error when it can't.
// Each OS has its own file (awake_darwin.go, awake_windows.go, awake_linux.go, awake_other.go).
type sleepInhibitor interface {
	hold(reason string) (release func(), err error)
}

// awakeOS is the active inhibitor. Tests swap it for a fake.
var awakeOS sleepInhibitor = osSleepInhibitor{}

var awake struct {
	mu      sync.Mutex
	holds   int
	release func() // the OS-level let-go, set while holds > 0
	warned  bool
}

// holdAwake asks the computer not to idle to sleep until the returned function is called. It is ref-counted: overlapping
// holds (a rip and its send, two rips) share one claim with the OS, which is let go when the last hold lets go. The
// returned function is safe to call more than once; only the first call counts.
func holdAwake(reason string) (release func()) {
	awake.mu.Lock()
	defer awake.mu.Unlock()
	if awake.holds == 0 {
		rel, err := awakeOS.hold(reason)
		if err != nil {
			if !awake.warned {
				awake.warned = true
				log.Printf("awake: couldn't ask the computer to stay awake (%v); the rip goes on anyway", err)
			}
			rel = nil
		}
		awake.release = rel
	}
	awake.holds++
	var once sync.Once
	return func() { once.Do(releaseAwake) }
}

func releaseAwake() {
	awake.mu.Lock()
	defer awake.mu.Unlock()
	if awake.holds == 0 {
		return
	}
	awake.holds--
	if awake.holds == 0 && awake.release != nil {
		awake.release()
		awake.release = nil
	}
}

// releaseAllAwake lets go of everything, for a hub that is quitting.
func releaseAllAwake() {
	awake.mu.Lock()
	defer awake.mu.Unlock()
	awake.holds = 0
	if awake.release != nil {
		awake.release()
		awake.release = nil
	}
}

// ripAwake is the let-go for the rip that claimRip began. endRip calls it.
var ripAwake struct {
	mu      sync.Mutex
	release func()
}

func beginRipHold() {
	rel := holdAwake("Ripping a CD")
	ripAwake.mu.Lock()
	old := ripAwake.release
	ripAwake.release = rel
	ripAwake.mu.Unlock()
	if old != nil {
		old()
	}
}

// endRip is the one way a rip ends: it lets go of the stay-awake hold and then frees the rip slot. Every path out of a
// rip (done, failed, stopped, ejected, a refused repair) goes through here, never through ripActive.Store(false)
// (awake_test.go checks the source for that).
func endRip() {
	ripAwake.mu.Lock()
	rel := ripAwake.release
	ripAwake.release = nil
	ripAwake.mu.Unlock()
	if rel != nil {
		rel()
	}
	ripActive.Store(false)
}
