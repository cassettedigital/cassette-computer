//go:build !windows

package main

import (
	"context"
	"os"
	"os/exec"
	"runtime"
)

// readPlatformOSVersion reads the system's version on a Mac (`sw_vers`) or on Linux (os-release: the host's own
// first, /run/host/os-release, so a Flatpak names the computer's distribution rather than its runtime's).
func readPlatformOSVersion() string {
	switch runtime.GOOS {
	case "darwin":
		ctx, cancel := context.WithTimeout(context.Background(), osVersionReadLimit)
		defer cancel()
		out, err := exec.CommandContext(ctx, "sw_vers", "-productVersion").Output()
		if err != nil {
			return ""
		}
		return macOSVersionFrom(string(out))
	case "linux":
		for _, p := range []string{"/run/host/os-release", "/etc/os-release", "/usr/lib/os-release"} {
			if b, err := os.ReadFile(p); err == nil {
				if v := linuxVersionFrom(string(b)); v != "" {
					return v
				}
			}
		}
	}
	return ""
}
