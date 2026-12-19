package main

import "runtime"

// hubDeviceTag is the computer this hub runs on, as the cloud's sync writes name a device (source_device,
// added_by_device): "mac", "windows" or "linux". Every play, saved song and playlist add the hub logs carries it, so
// history can tell a Windows PC's or a Linux machine's plays from a Mac's (BUG-1302, card 1413).
func hubDeviceTag() string { return hubDeviceTagFor(runtime.GOOS) }

func hubDeviceTagFor(goos string) string {
	switch goos {
	case "windows":
		return "windows"
	case "linux":
		return "linux"
	default:
		return "mac"
	}
}

// hubOSName is the computer's system as the hub's own reports name it (os_name): "macos", "windows" or "linux".
func hubOSName() string { return hubOSNameFor(runtime.GOOS) }

func hubOSNameFor(goos string) string {
	if goos == "darwin" {
		return "macos"
	}
	return hubDeviceTagFor(goos)
}
