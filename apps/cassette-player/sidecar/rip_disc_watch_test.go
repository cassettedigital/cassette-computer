// BUG-1551: Windows and Linux notice a disc going in and coming out. Before, nothing did, so a disc put in
// after the hub started was shown as "Reading the disc" for good and never read.

package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// watchDrive is a drive whose presence the test moves, and whose probe says the drive is empty when it is.
type watchDrive struct {
	discPlatform
	present *bool
}

func (d watchDrive) opticalMediaPresent() (bool, string) { return *d.present, "D:" }
func (d watchDrive) probeDrive() DriveProbe {
	if *d.present {
		return DriveProbe{DrivePresent: true, DiscPresent: true, PermissionState: "granted"}
	}
	return DriveProbe{DrivePresent: true, DiscPresent: false, PermissionState: "unknown", Message: "Insert an audio CD to rip."}
}

func watchTest(t *testing.T, detect func()) *bool {
	t.Helper()
	prevOS, prevRip, prevDA, prevDetect, prevActive := discOS, currentRip.Load(), daDisc.Load(), detectAndPublishFn, ripActive.Load()
	t.Cleanup(func() {
		discOS, detectAndPublishFn = prevOS, prevDetect
		currentRip.Store(prevRip)
		daDisc.Store(prevDA)
		ripActive.Store(prevActive)
	})
	present := false
	discOS = watchDrive{present: &present}
	detectAndPublishFn = detect
	currentRip.Store(&RipProgress{State: "idle"})
	ripActive.Store(false)
	return &present
}

func TestWatcherReadsADiscThatGoesIn(t *testing.T) {
	reads := 0
	present := watchTest(t, func() {
		reads++
		publishRip(&RipProgress{State: "matched", DiscPresent: true, Album: "FUDGE"})
	})
	w := &discWatch{}

	w.tick()
	if reads != 0 {
		t.Fatal("the watcher read an empty drive")
	}
	*present = true
	w.tick()
	if reads != 1 {
		t.Fatalf("a disc went in and was read %d times (want 1)", reads)
	}
	w.tick()
	w.tick()
	if reads != 1 {
		t.Fatalf("one seating was read %d times", reads)
	}
	if d := daDisc.Load(); d == nil || !d.present {
		t.Fatal("the watcher didn't record the disc as present")
	}

	*present = false
	w.tick()
	if s := loadRip(); s.State != "idle" || s.DiscPresent {
		t.Fatalf("a disc that left left the state %q (disc present %v)", s.State, s.DiscPresent)
	}
	if daDisc.Load() != nil {
		t.Fatal("the disc that left is still recorded as present")
	}

	*present = true
	w.tick()
	if reads != 2 {
		t.Fatalf("the disc put back in was read %d times in all (want 2)", reads)
	}
}

// A read that comes back idle with the disc still in (the probe missed it) is turned into the error state,
// so the window never sits on "Reading the disc".
func TestWatcherNeverLeavesASeatedDiscReading(t *testing.T) {
	present := watchTest(t, func() { publishRip(&RipProgress{State: "idle", DiscPresent: false}) })
	*present = true
	(&discWatch{}).tick()
	if s := loadRip(); s.State != "error" || !s.DiscPresent || s.Message != discUnreadableMessage {
		t.Fatalf("a seated disc the read missed was left %q (disc present %v, %q)", s.State, s.DiscPresent, s.Message)
	}
}

// While a rip runs the watcher neither reads nor clears, even if the drive check blinks.
func TestWatcherLeavesARipAlone(t *testing.T) {
	reads := 0
	present := watchTest(t, func() { reads++ })
	w := &discWatch{}
	*present = true
	ripActive.Store(true)
	currentRip.Store(&RipProgress{State: "ripping", DiscPresent: true})
	w.tick()
	*present = false
	w.tick()
	if reads != 0 {
		t.Fatal("the watcher read the disc mid-rip")
	}
	if s := loadRip(); s.State != "ripping" {
		t.Fatalf("a blink mid-rip cleared the state to %q", s.State)
	}
}

// Something else already holds the state (Try again, the startup read, a resumed rip): the watcher doesn't
// read the disc again.
func TestWatcherDoesntReadOverAnotherRead(t *testing.T) {
	reads := 0
	present := watchTest(t, func() { reads++ })
	*present = true
	currentRip.Store(&RipProgress{State: "detecting", DiscPresent: true})
	(&discWatch{}).tick()
	if reads != 0 {
		t.Fatal("the watcher read a disc another read already had")
	}
}

// The watcher runs where there's no native sensor, and starts with the hub. Taking either away brings the
// Windows bug back, so both are checked here.
func TestTheWatcherIsWiredWhereItsNeeded(t *testing.T) {
	src, err := os.ReadFile("rip_disc_watch.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(src), `var hubWatchesDiscs = runtime.GOOS != "darwin"`) {
		t.Fatal("hubWatchesDiscs no longer watches on every hub without the Mac's native sensor")
	}
	mainSrc, err := os.ReadFile("main.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(mainSrc), "\tstartDiscWatcher()") {
		t.Fatal("main.go no longer starts the disc watcher; Windows and Linux would stop noticing a disc going in")
	}
}

// "Start over" (the web button, no body) with the disc still in reads it again instead of leaving it idle,
// which the window draws as still reading. The Mac's removal report (present:false) still only clears.
func TestStartOverWithTheDiscInReadsItAgain(t *testing.T) {
	var reads atomic.Int32
	present := watchTest(t, func() {
		reads.Add(1)
		publishRip(&RipProgress{State: "matched", DiscPresent: true})
	})
	*present = true
	handleRipReset(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/rip/reset", nil))
	if !until(func() bool { return reads.Load() == 1 }) {
		t.Fatalf("Start over with the disc in read it %d times (want 1)", reads.Load())
	}
	*present = false
	currentRip.Store(&RipProgress{State: "idle"})
	handleRipReset(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/rip/reset", strings.NewReader(`{"present":false}`)))
	time.Sleep(100 * time.Millisecond)
	if reads.Load() != 1 {
		t.Fatal("a removal report read the drive")
	}
}
