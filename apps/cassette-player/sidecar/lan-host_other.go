//go:build !windows && !linux

package main

// platformLANHost: macOS names itself through scutil in routableHostname (Windows and Linux: lan-host_windows.go, lan-host_linux.go).
func platformLANHost() (string, bool) { return "", false }
