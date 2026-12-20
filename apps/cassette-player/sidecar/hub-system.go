// hub-system.go - the app version and the system this hub runs on, as its reports and check-ins name them.
//
// The navigator, 2026-12-19, after the founder's Windows rip: a Windows computer's note reached us with no app
// version and no Windows version (the version read was Mac-only), and the website never stored which app or system
// a computer runs, so a report couldn't say which build it came from. Every report (diagnostics.go) and every
// check-in (main.go heartbeat) now carries the three names below, on every platform.
//
//   - hubAppVersion: the desktop app's own version ("0.5.63"), which the desktop shell hands the hub when it starts
//     it (CASSETTE_APP_VERSION, desktop/src-tauri/src/lib.rs spawn_sidecar). A hub started another way (a dev run,
//     the old native agent) has none and answers buildVersion, the hub's own build stamp.
//   - hubOSName: "macos", "windows" or "linux" (hub-device.go).
//   - hubOSVersion: the system's own version: "15.4" on a Mac, "11 23H2 (build 22631.4602)" on Windows, the
//     distribution's name and version on Linux ("Fedora Linux 43 (Workstation Edition)"). Read once, under a short
//     time limit, and never in the way: a read that fails or runs long answers "" and the report goes out without it.

package main

import (
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

// osVersionReadLimit bounds the one read of the system's version (a registry read on Windows, a file on Linux,
// `sw_vers` on a Mac). Each is milliseconds; the limit only matters when something is badly wrong.
var osVersionReadLimit = 3 * time.Second

// readHubOSVersion reads this computer's system version as its platform names it. Per platform:
// hub-system_windows.go and hub-system_other.go. Tests swap it.
var readHubOSVersion = readPlatformOSVersion

var (
	osVersionMu    sync.Mutex
	osVersionKnown bool
	osVersionValue string
	// osVersionGen counts forgets, so a read started before one never fills the kept answer after it.
	osVersionGen int
)

// hubOSVersion is the system's version, read once and kept. A read that runs past its limit answers "" for this
// caller and is kept for the next one when it finishes; a read that fails is kept as "" (it would fail again).
func hubOSVersion() string {
	osVersionMu.Lock()
	if osVersionKnown {
		v := osVersionValue
		osVersionMu.Unlock()
		return v
	}
	gen, read := osVersionGen, readHubOSVersion
	osVersionMu.Unlock()
	done := make(chan string, 1)
	go func() {
		v := cleanSystemName(read())
		osVersionMu.Lock()
		if gen == osVersionGen {
			osVersionValue, osVersionKnown = v, true
		}
		osVersionMu.Unlock()
		done <- v
	}()
	select {
	case v := <-done:
		return v
	case <-time.After(osVersionReadLimit):
		return ""
	}
}

// forgetHubOSVersion clears the kept version. Tests only.
func forgetHubOSVersion() {
	osVersionMu.Lock()
	osVersionKnown, osVersionValue = false, ""
	osVersionGen++
	osVersionMu.Unlock()
}

// hubAppVersion is the desktop app's version as its shell handed it over, else the hub's own build stamp.
func hubAppVersion() string {
	if v := cleanSystemName(os.Getenv("CASSETTE_APP_VERSION")); v != "" {
		return v
	}
	return buildVersion
}

// cleanSystemName keeps a version or system name to one short plain line: runs of space folded, no control
// characters, at most 80 characters (the cloud keeps it as text and draws it in a table cell).
func cleanSystemName(s string) string {
	s = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return ' '
		}
		return r
	}, s)
	s = strings.Join(strings.Fields(s), " ")
	if len(s) > 80 {
		s = strings.TrimSpace(s[:80])
	}
	return s
}

// macOSVersionFrom reads `sw_vers -productVersion`'s answer ("15.4\n").
func macOSVersionFrom(out string) string {
	return strings.TrimSpace(out)
}

// linuxVersionFrom reads an os-release file: its PRETTY_NAME ("Fedora Linux 43 (Workstation Edition)"), else
// NAME and VERSION_ID together, else "".
func linuxVersionFrom(osRelease string) string {
	fields := map[string]string{}
	for _, line := range strings.Split(osRelease, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		v = strings.TrimSpace(v)
		if len(v) >= 2 && (v[0] == '"' || v[0] == '\'') && v[len(v)-1] == v[0] {
			v = v[1 : len(v)-1]
		}
		fields[strings.TrimSpace(k)] = v
	}
	if p := fields["PRETTY_NAME"]; p != "" {
		return p
	}
	return strings.TrimSpace(fields["NAME"] + " " + fields["VERSION_ID"])
}

// windowsVersionFrom names a Windows version from the registry's CurrentVersion values. Windows 11 still calls
// itself "Windows 10" in ProductName, so the major number comes from the build: 22000 and later is 11.
// "11 23H2 (build 22631.4602)"; "" when the build isn't known.
func windowsVersionFrom(build string, ubr uint64, display string) string {
	n, err := strconv.Atoi(strings.TrimSpace(build))
	if err != nil || n <= 0 {
		return ""
	}
	major := "10"
	if n >= 22000 {
		major = "11"
	}
	out := major
	if d := strings.TrimSpace(display); d != "" {
		out += " " + d
	}
	b := strconv.Itoa(n)
	if ubr > 0 {
		b += "." + strconv.FormatUint(ubr, 10)
	}
	return out + " (build " + b + ")"
}
