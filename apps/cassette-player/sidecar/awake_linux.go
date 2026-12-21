//go:build linux

package main

import (
	"fmt"
	"os/exec"
	"runtime"
	"syscall"
	"time"
)

// osSleepInhibitor on Linux is a logind "sleep:idle" block lock. The sidecar has no D-Bus library, so this holds the
// lock the way systemd documents for scripts: a `systemd-inhibit ... sleep infinity` child owns the lock, and killing
// it lets go. Pdeathsig means the child dies with the hub even if the hub is killed hard, so a crash can't leave the
// computer awake. Where logind (or systemd-inhibit) isn't there, or it refuses, the child exits at once and this
// reports an error, which awake.go logs once and carries on. Seen with `systemd-inhibit --list` (Cassette, "Ripping a CD").
type osSleepInhibitor struct{}

func (osSleepInhibitor) hold(reason string) (func(), error) {
	path, err := exec.LookPath("systemd-inhibit")
	if err != nil {
		return nil, err
	}
	cmd := exec.Command(path, "--what=sleep:idle", "--who=Cassette", "--why="+reason, "--mode=block", "sleep", "infinity")
	cmd.SysProcAttr = &syscall.SysProcAttr{Pdeathsig: syscall.SIGKILL, Setpgid: true}
	// Pdeathsig fires when the OS THREAD that started the child exits, not the process, so one goroutine starts the
	// child, waits for it, and keeps its thread to itself (never handed back to the scheduler) until the hold ends.
	started := make(chan error, 1)
	exited := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		if err := cmd.Start(); err != nil {
			started <- err
			return
		}
		started <- nil
		exited <- cmd.Wait()
	}()
	if err := <-started; err != nil {
		return nil, err
	}
	select {
	case err := <-exited: // no logind to ask, or it said no: it quits straight away
		return nil, fmt.Errorf("systemd-inhibit quit at once (%v)", err)
	case <-time.After(300 * time.Millisecond):
	}
	return func() {
		_ = cmd.Process.Kill()
		<-exited
	}, nil
}
