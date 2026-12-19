// rip_helper_limit.go - every disc helper the hub starts runs under a time limit (BUG-1551, card #1805).
//
// The founder, 2026-12-18, on Windows: "it just read the disc indefinitely, never recognizing it." Two things
// let that happen, and this file holds the answer to the first:
//
//   - The hub reads a disc's track list, its CD-TEXT and a fingerprint's two minutes of audio by starting
//     libcdio's helpers (cd-paranoia, cd-info) and waiting for them. Only the track read had a watchdog
//     (runCDParanoiaWatched*); the rest waited with no limit, after the window had already been told "Reading
//     disc…". A drive or driver that never answers left the window there for good. Now each helper gets a
//     deadline; on time-out the whole process tree is ended (setOwnProcessGroup / killProcessGroup:
//     taskkill /T on Windows, the process group elsewhere, so nothing is left holding the drive), its last
//     words go in the log, and the caller gets a helperStallError it can tell apart from an ordinary failure.
//   - Windows and Linux had nothing watching for a disc going in (rip_disc_watch.go).
//
// The track-list read (cd-paranoia -Q) is one loop for every platform here (readParanoiaTOC), so the limit, the
// "a stall is not retried" rule and the stalled outcome can't drift apart between the three probe files.

package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"
)

// The limits. Each is a var only so tests can shorten it; nothing changes them at run time.
var (
	// discTOCReadLimit bounds one `cd-paranoia -Q`. A cold drive can take 20-30 s to spin up and settle before
	// it answers, and the read itself is a second or two, so 60 s leaves twice the slowest spin-up we know of.
	discTOCReadLimit = 60 * time.Second
	// discTextReadLimit bounds one `cd-info` CD-TEXT read. It runs right after the track list, with the drive
	// already spinning, and CD-TEXT is best-effort (a miss costs nothing), so it gets less room than the TOC.
	discTextReadLimit = 30 * time.Second
	// discFingerprintReadLimit bounds the two-minute audio read a fingerprint takes. Even at 1x (real time)
	// that's 2 minutes; cd-paranoia's re-reads of a scratched patch can double it; 5 minutes is past both.
	discFingerprintReadLimit = 5 * time.Minute
	// discHelperWaitDelay is how long Wait keeps waiting for a killed helper's output pipes to close (a child
	// it started could hold them) before it gives up on them, so a kill can never become a second hang.
	discHelperWaitDelay = 3 * time.Second
)

// discUnreadableMessage is the hub's message when a seated disc couldn't be read (a stalled helper, or a
// track list that never parsed). The window draws its own words for the error state ("Couldn't read it"); this
// rides along as the panel's detail.
const discUnreadableMessage = "Couldn't read this disc. Try cleaning it, or eject it and put it back in."

// helperStallError is a disc helper that didn't answer within its limit and was ended.
type helperStallError struct {
	name  string
	limit time.Duration
}

func (e *helperStallError) Error() string {
	return fmt.Sprintf("%s stalled after %s and was stopped", e.name, e.limit)
}

// isHelperStall reports whether err is a disc helper's time-out (not an ordinary non-zero exit).
func isHelperStall(err error) bool {
	var s *helperStallError
	return errors.As(err, &s)
}

// runDiscHelperFn is the one way the hub starts a disc helper; tests swap it to point at a stand-in.
var runDiscHelperFn = runDiscHelper

// runDiscHelper runs a disc helper with a deadline and returns its combined output, as CombinedOutput would.
// On time-out it ends the helper's whole process tree, logs the helper's last words, and returns what it had
// printed so far with a *helperStallError.
func runDiscHelper(limit time.Duration, name string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), limit)
	defer cancel()
	cmd := exec.CommandContext(ctx, name, args...)
	// Its own group, so a time-out can end everything it started; on Windows this also keeps a console window
	// from flashing up for it (proc_group_windows.go).
	setOwnProcessGroup(cmd)
	cmd.Cancel = func() error {
		if cmd.Process != nil {
			killProcessGroup(cmd.Process.Pid, syscall.SIGKILL)
			_ = cmd.Process.Kill() // the backstop: the drive's handle must be let go
		}
		return nil
	}
	cmd.WaitDelay = discHelperWaitDelay
	var out bytes.Buffer // the same writer for both, so exec calls Write from one goroutine at a time
	cmd.Stdout, cmd.Stderr = &out, &out
	runErr := cmd.Run()
	text := out.String()
	if errors.Is(ctx.Err(), context.DeadlineExceeded) {
		stall := &helperStallError{name: filepath.Base(name), limit: limit}
		log.Printf("disc helper: %s; its last words: %q", stall.Error(), lastWords(text, 300))
		return text, stall
	}
	return text, runErr
}

// lastWords is the end of a helper's output on one line, for the log: whitespace folded, at most n bytes.
func lastWords(text string, n int) string {
	s := strings.Join(strings.Fields(text), " ")
	if len(s) > n {
		s = "…" + s[len(s)-n:]
	}
	return s
}

// discHelperDeviceArgs names the seated disc's drive for a helper, as flag+device ("-d", "D:") or as one
// joined argument when joined is set ("--cdrom-device=D:"). Windows and Linux can carry several drives and
// libcdio otherwise picks one itself, so every read there names the drive the hub saw the disc in. The Mac has
// one drive and its cd-paranoia is run without -d, as it always has been, so this returns nothing there.
func discHelperDeviceArgs(flag string, joined bool) []string {
	if runtime.GOOS == "darwin" {
		return nil
	}
	present, device := opticalMediaPresentCached()
	if !present || device == "" {
		return nil
	}
	if joined {
		return []string{flag + "=" + device}
	}
	return []string{flag, device}
}

// stalledDriveProbe is the probe's answer when the track-list read stalled: a disc is in the drive, and it
// couldn't be read. detectAndResolve turns it into the error state, which has a way forward (Try again, Eject).
func stalledDriveProbe() DriveProbe {
	return DriveProbe{
		DrivePresent:    true,
		DiscPresent:     true,
		PermissionState: "granted",
		Message:         discUnreadableMessage,
		Stalled:         true,
	}
}

// readParanoiaTOC is the one `cd-paranoia -Q` loop every platform's probe runs (darwin's fallback, Linux,
// Windows). deviceArgs names the drive ("-d", "D:") or is empty; classify turns a read that didn't parse into
// the platform's structured answer; where says, for the log, what the platform saw.
//
// A parse miss with a disc present is re-probed a few times (a scan racing the mount), as before. A stall is
// not: a drive that hung once hangs again, so it's reported at once, as the track read does.
func readParanoiaTOC(deviceArgs []string, classify func(text string, runErr error) DriveProbe, where string) DriveProbe {
	args := append([]string{"-Q"}, deviceArgs...)
	var probe DriveProbe
	for attempt := 0; attempt <= maxProbeRetries; attempt++ {
		text, runErr := runDiscHelperFn(discTOCReadLimit, cdParanoiaBin, args...)
		if isHelperStall(runErr) {
			log.Printf("probeDrive: %s, but the track list didn't come back within %s; not re-probing a stalled drive", where, discTOCReadLimit)
			return stalledDriveProbe()
		}
		// cd-paranoia -Q prints the TOC to stderr and may still exit non-zero; try to parse regardless, and
		// only classify as a failure if parsing fails.
		if toc, rawBegins, perr := parseParanoiaTOC(text); perr == nil {
			discID, _ := toc.DiscID()
			logTemporaryTOC(text, rawBegins, toc, discID)
			return DriveProbe{
				DrivePresent: true, DiscPresent: true,
				PermissionState: "granted",
				Message:         "Disc detected.",
				TOC:             toc,
			}
		}
		probe = classify(text, runErr)
		// Re-probe only when a disc IS present but cd-paranoia missed it, and it isn't a permission wall.
		// Genuine "no disc / no drive" returns at once (no wasted retries).
		retryable := probe.DiscPresent && probe.PermissionState != "denied"
		if retryable && attempt < maxProbeRetries {
			log.Printf("probeDrive: %s but cd-paranoia missed the track list, re-probing (attempt %d/%d)", where, attempt+1, maxProbeRetries)
			time.Sleep(probeRetryDelay)
			continue
		}
		break
	}
	return probe
}

// boundedCheck runs a yes/no check that talks to a device under a time limit, never more than one at a time
// per key. A check still waiting on its device when the next one is asked for doesn't start another: the asker
// gets the last answer the check gave. So a drive that holds an IOCTL while it spins up can't wedge the caller
// (the status poll, the disc watcher), and can't pile up waiting goroutines either.
type boundedCheck struct {
	mu    sync.Mutex
	state map[string]*boundedCheckState
}

type boundedCheckState struct {
	running bool
	last    bool
}

func (b *boundedCheck) run(key string, limit time.Duration, check func() bool) bool {
	b.mu.Lock()
	if b.state == nil {
		b.state = map[string]*boundedCheckState{}
	}
	st := b.state[key]
	if st == nil {
		st = &boundedCheckState{}
		b.state[key] = st
	}
	if st.running {
		last := st.last
		b.mu.Unlock()
		return last
	}
	st.running = true
	b.mu.Unlock()

	done := make(chan bool, 1)
	go func() {
		answer := check()
		b.mu.Lock()
		st.running, st.last = false, answer
		b.mu.Unlock()
		done <- answer
	}()
	select {
	case answer := <-done:
		return answer
	case <-time.After(limit):
		b.mu.Lock()
		last := st.last
		b.mu.Unlock()
		log.Printf("disc: the drive check on %s is still waiting after %s; using its last answer (%v)", key, limit, last)
		return last
	}
}
