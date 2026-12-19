//go:build !windows

// BUG-1551: every disc helper runs under a time limit, a stall isn't retried, and a seated disc the hub can't
// read ends in the error state, never "still reading". The stand-in helpers are small shell scripts, so these
// run on the Mac and Linux; the Windows files share the same loop (readParanoiaTOC) and runner.

package main

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"
)

// standInHelper writes an executable shell script into a temp folder and returns its path.
func standInHelper(t *testing.T, body string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "stand-in-helper")
	if err := os.WriteFile(p, []byte("#!/bin/sh\n"+body+"\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	return p
}

// A helper that never answers is ended at its limit, with everything it started, and reported as a stall.
func TestDiscHelperThatNeverAnswersIsEnded(t *testing.T) {
	pidFile := filepath.Join(t.TempDir(), "child.pid")
	// It prints, starts a child that holds the output pipe, and waits on it: a hang a plain Process.Kill of
	// the script alone wouldn't end.
	helper := standInHelper(t, `echo "reading the table of contents"
sleep 60 &
echo $! > `+pidFile+`
wait`)
	start := time.Now()
	out, err := runDiscHelper(300*time.Millisecond, helper)
	took := time.Since(start)
	if !isHelperStall(err) {
		t.Fatalf("a helper that never answered came back as %v, not a stall", err)
	}
	if took > 5*time.Second {
		t.Fatalf("the runner took %s to give up on a 300ms limit", took)
	}
	if !strings.Contains(out, "reading the table of contents") {
		t.Fatalf("the helper's last words were lost: %q", out)
	}
	if !strings.Contains(err.Error(), "stalled after 300ms") {
		t.Fatalf("the stall doesn't say how long it waited: %v", err)
	}
	raw, rerr := os.ReadFile(pidFile)
	if rerr != nil {
		t.Fatalf("the stand-in didn't write its child's pid: %v", rerr)
	}
	child, _ := strconv.Atoi(strings.TrimSpace(string(raw)))
	gone := until(func() bool { return syscall.Kill(child, 0) == syscall.ESRCH })
	if !gone {
		_ = syscall.Kill(child, syscall.SIGKILL)
		t.Fatalf("the helper's child %d was left running after the stall", child)
	}
}

// A helper that answers in time is passed through as it always was: its output, and its exit as an ordinary
// error (cd-paranoia -Q prints the table and may still exit non-zero).
func TestDiscHelperThatAnswersIsPassedThrough(t *testing.T) {
	helper := standInHelper(t, `echo "track 1"
echo "on stderr" 1>&2
exit 3`)
	out, err := runDiscHelper(10*time.Second, helper, "-Q")
	if isHelperStall(err) {
		t.Fatalf("a helper that answered was called a stall: %v", err)
	}
	if err == nil {
		t.Fatal("a non-zero exit was dropped")
	}
	if !strings.Contains(out, "track 1") || !strings.Contains(out, "on stderr") {
		t.Fatalf("both streams should come back together: %q", out)
	}
}

// The track-list read that stalls is reported at once as a stalled, seated disc: not re-probed (a drive that
// hung hangs again), and not classified as "no disc".
func TestTrackListStallIsNotRetried(t *testing.T) {
	prevFn, prevLimit := runDiscHelperFn, discTOCReadLimit
	t.Cleanup(func() { runDiscHelperFn, discTOCReadLimit = prevFn, prevLimit })
	hang := standInHelper(t, "sleep 60")
	calls := 0
	runDiscHelperFn = func(limit time.Duration, _ string, args ...string) (string, error) {
		calls++
		return runDiscHelper(limit, hang, args...)
	}
	discTOCReadLimit = 300 * time.Millisecond
	classified := false
	start := time.Now()
	probe := readParanoiaTOC([]string{"-d", "D:"}, func(string, error) DriveProbe {
		classified = true
		return DriveProbe{DrivePresent: true, DiscPresent: true, PermissionState: "granted"}
	}, "media present on D:")
	if calls != 1 {
		t.Fatalf("a stalled track-list read was run %d times; a stall is never re-probed", calls)
	}
	if classified {
		t.Fatal("a stall was classified as an ordinary failed read")
	}
	if !probe.Stalled || !probe.DiscPresent || probe.TOC != nil {
		t.Fatalf("a stall should read as a seated, unreadable disc: %+v", probe)
	}
	if took := time.Since(start); took > 5*time.Second {
		t.Fatalf("the stalled read held the probe for %s", took)
	}
}

// A seated disc the probe can't read leaves the detect in the error state (Try again, Start over, Eject),
// never idle: the window draws idle with a disc in as still reading (desk/disc/look.ts isReading).
func TestUnreadableSeatedDiscEndsInError(t *testing.T) {
	prevOS, prevRip := discOS, currentRip.Load()
	t.Cleanup(func() { discOS = prevOS; currentRip.Store(prevRip) })

	for name, probe := range map[string]DriveProbe{
		"stalled":      stalledDriveProbe(),
		"never parsed": {DrivePresent: true, DiscPresent: true, PermissionState: "granted", Message: "Insert an audio CD to rip."},
	} {
		discOS = standInProbe{probe: probe}
		currentRip.Store(&RipProgress{State: "idle"})
		if _, err := detectAndResolve(); err == nil {
			t.Fatalf("%s: an unreadable disc detected as readable", name)
		}
		s := loadRip()
		if s.State != "error" || !s.DiscPresent {
			t.Fatalf("%s: an unreadable seated disc left the state %q (disc present %v); the window would read it forever", name, s.State, s.DiscPresent)
		}
		if s.Message != discUnreadableMessage {
			t.Fatalf("%s: message %q", name, s.Message)
		}
	}

	// No disc and a permission wall stay idle, as before: guidance, not a failure.
	for name, probe := range map[string]DriveProbe{
		"no disc": {DrivePresent: true, DiscPresent: false, PermissionState: "unknown", Message: "Insert an audio CD to rip."},
		"denied":  {DrivePresent: true, DiscPresent: true, PermissionState: "denied", Message: "Cassette needs permission to read the disc drive."},
	} {
		discOS = standInProbe{probe: probe}
		currentRip.Store(&RipProgress{State: "idle"})
		_, _ = detectAndResolve()
		if s := loadRip(); s.State != "idle" {
			t.Fatalf("%s: state %q, want idle", name, s.State)
		}
	}
}

// standInProbe is a drive whose probe gives a set answer.
type standInProbe struct {
	discPlatform
	probe   DriveProbe
	present bool
}

func (d standInProbe) probeDrive() DriveProbe              { return d.probe }
func (d standInProbe) opticalMediaPresent() (bool, string) { return d.present, "D:" }

// A drive check that holds its device is answered from its last answer at the limit, and isn't started again
// while it's still waiting, so the status poll and the watcher can't wedge or pile up behind it.
func TestDriveCheckThatHoldsItsDevice(t *testing.T) {
	var b boundedCheck
	release := make(chan struct{})
	calls := 0
	held := func() bool { calls++; <-release; return true }

	start := time.Now()
	if got := b.run("D:", 100*time.Millisecond, held); got {
		t.Fatal("a check that never answered reported media")
	}
	if took := time.Since(start); took > 2*time.Second {
		t.Fatalf("the caller waited %s on a held drive", took)
	}
	if got := b.run("D:", 100*time.Millisecond, held); got || calls != 1 {
		t.Fatalf("a second ask while the first still waits: answer %v, checks started %d (want false, 1)", got, calls)
	}
	close(release)
	if !until(func() bool { return b.run("D:", time.Second, func() bool { calls++; return true }) }) {
		t.Fatal("once the drive answered, its answer never came through")
	}
}
