//go:build darwin

package main

import (
	"path/filepath"
	"testing"
	"time"
)

// A, on a Mac: neither choosing where a send waits nor the sweep timer is a change notice on the music folder, which
// would make the hub walk the whole library again and keep its drive awake (the third security read, 2026-12-13).
//
// The test listens on a watch of its own (watchFolderFeed), not the hub's one channel, which any other watch in the
// process also feeds; and a notice that only says macOS dropped notices (under load, anywhere on the computer) can't
// say whether this folder changed, so its window is listened to again (the fourth security read, 2026-12-13).
func TestStagingAndSweepsNeverWakeTheMusicWatch(t *testing.T) {
	music, _, _ := sendTestMain(t)
	real, _ := filepath.EvalSymlinks(music)
	sidecarMusicDir = real
	type notice struct {
		path  string
		flags uint32
	}
	heard := make(chan notice, 256)
	stopWatch, ok := watchFolderFeed(real, func(path string, flags uint32) {
		select {
		case heard <- notice{path, flags}:
		default:
		}
	})
	if !ok {
		t.Skip("no watch here")
	}
	t.Cleanup(stopWatch)
	// anything from before the watch began comes within its 2 s latency
	time.Sleep(2500 * time.Millisecond)
	for len(heard) > 0 {
		<-heard
	}
	stop := startSendSweeps(time.Second)
	defer stop()
	for try := 1; try <= 3; try++ {
		forgetStagingChoice()
		if sendStagingRoot() == "" {
			t.Fatal("no place for a send")
		}
		stagingRoot.Lock()
		stagingRoot.at = time.Now().Add(-2 * time.Minute)
		stagingRoot.decided = false
		stagingRoot.Unlock()
		_ = sendStagingRoot()
		stagingUsed(stagingRoot.root) // so every sweep tick reads the place
		window := time.After(5 * time.Second)
		dropped := false
	listen:
		for {
			select {
			case n := <-heard:
				if n.flags&fsEventsDropped != 0 {
					t.Logf("macOS dropped notices (flags %#x); this window can't tell", n.flags)
					dropped = true
					continue
				}
				t.Fatalf("choosing where a send waits, or a sweep, woke the music folder's change watch: %s (flags %#x)", n.path, n.flags)
			case <-window:
				break listen
			}
		}
		if !dropped {
			return
		}
	}
	t.Skip("macOS kept dropping notices; can't tell")
}
