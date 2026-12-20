// rip_disc_watch.go - the hub notices a disc going in and coming out on Windows and Linux (BUG-1551, card #1805).
//
// On the Mac the native app is the sensor: Disk Arbitration tells it a CD appeared or left, and it POSTs
// /api/rip/detect or /api/rip/reset (native/app/main.swift). Windows and Linux have no such app, and nothing
// took its place. So a disc put in after the hub started was seen as present by the status poll
// (handleRipStatus) while the state stayed idle, and the window draws "idle with a disc in" as still reading
// (desk/disc/look.ts isReading): "it just read the disc indefinitely, never recognizing it" (the founder,
// 2026-12-18, on Windows). Only a disc already in at startup was ever read (detectSeatedDisc).
//
// This watcher is that sensor for the hubs without one. Every couple of seconds it asks the platform whether
// media is in the drive (bounded on Windows: driveHasMedia). A disc that's in and hasn't been read for this
// seating is read once, through the same guarded detect the startup path uses; one that leaves clears the
// state, as the Mac's reset does. It never acts while a rip is running.

package main

import (
	"log"
	"runtime"
	"sync/atomic"
	"time"
)

// hubWatchesDiscs: the Mac's native app already reports inserts and removals, so the hub watches only where
// there is no such app.
var hubWatchesDiscs = runtime.GOOS != "darwin"

// discWatchEvery is how often the watcher looks. The status poll's presence cache is 2 s, so looking more
// often gains nothing.
var discWatchEvery = 2 * time.Second

// insertDetectRunning keeps the insert detects (startup, the watcher, Start over) to one at a time.
var insertDetectRunning atomic.Bool

// detectAndPublishFn is the detect an insert runs; tests swap it for a stand-in.
var detectAndPublishFn = func() {
	dr, err := detectAndResolve()
	if err != nil {
		return // detectAndResolve already published the structured failure state
	}
	publishDetected(dr)
}

// runInsertDetect reads a newly seated disc, unless a rip is running, the state already holds something
// (a detect in flight, a match, a resumed rip), or another insert detect is already reading. It runs in the
// caller's goroutine and reports whether it ran.
func runInsertDetect(why string) bool {
	if ripActive.Load() {
		return false
	}
	if s := loadRip(); s.State != "idle" {
		return false
	}
	if !insertDetectRunning.CompareAndSwap(false, true) {
		return false
	}
	defer insertDetectRunning.Store(false)
	log.Printf("disc: %s", why)
	detectAndPublishFn()
	return true
}

// startDiscWatcher starts the watcher on the hubs that need one. Called once at startup (main.go).
func startDiscWatcher() {
	if !hubWatchesDiscs || ripFixtureMode {
		return
	}
	go func() {
		// The same head start detectSeatedDisc gives: a rip resuming at startup claims the state first.
		time.Sleep(discWatchEvery)
		w := &discWatch{}
		for {
			w.tick()
			time.Sleep(discWatchEvery)
		}
	}()
}

// discWatch is what the watcher remembers between looks.
type discWatch struct {
	seated bool // a disc was in the drive at the last look
	read   bool // the detect has run (or something else took the state) for this seating
}

// tick is one look at the drive.
func (w *discWatch) tick() {
	present, device := discOS.opticalMediaPresent()
	if !present {
		if w.seated && !ripActive.Load() {
			w.seated, w.read = false, false
			log.Println("disc: the disc left the drive")
			publishDiscGone()
		}
		return
	}
	if !w.seated {
		w.seated = true
		daDisc.Store(&discTruth{present: true, bsdName: device})
		log.Printf("disc: a disc is in %s", device)
	}
	if w.read || ripActive.Load() || insertDetectRunning.Load() {
		return
	}
	if s := loadRip(); s.State != "idle" {
		w.read = true // a detect from elsewhere (Try again, startup) or a resumed rip has it
		return
	}
	if !runInsertDetect("a disc went in, reading it") {
		return
	}
	w.read = true
	// The detect published its answer. If it still says idle while the disc is in (the probe missed the disc
	// the watcher saw), say it couldn't be read rather than leave the window reading.
	if s := loadRip(); s.State == "idle" && s.PermissionState != "denied" {
		if still, _ := discOS.opticalMediaPresent(); still {
			log.Println("disc: the read found no disc while one is in the drive; showing the error state")
			reportDiscTrouble(discStepMissed, "", "", false)
			publishRip(&RipProgress{
				State:           "error",
				Message:         discUnreadableMessage,
				DrivePresent:    true,
				DiscPresent:     true,
				PermissionState: "granted",
			})
		}
	}
}

// publishDiscGone clears the state when the disc has physically left, as the Mac's reset does
// (handleRipReset): a rip waiting to go home can't be finished, and the drive's structured state is read
// fresh (no media now, so no disc is spun).
func publishDiscGone() {
	daDisc.Store(nil)
	forgetUnreadDiscTrouble() // the next disc in may report its own trouble (rip_trouble_report.go)
	dropRipHere()
	probe := discOS.probeDrive()
	publishRip(&RipProgress{
		State:           "idle",
		Message:         probe.Message,
		DrivePresent:    probe.DrivePresent,
		DiscPresent:     probe.DiscPresent,
		PermissionState: probe.PermissionState,
	})
}
