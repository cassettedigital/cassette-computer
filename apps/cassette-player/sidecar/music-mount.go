package main

import (
	"log"
	"path/filepath"
)

// On Linux a drive listed in /etc/fstab leaves its mount point behind when it is unmounted: an empty folder on the
// system disk. A Cassette folder on that drive then still "exists" (or the empty mount point does), and the drop-in
// and send doors filled it, on the system disk, where the drive hides those songs when it comes back (BUG-1394, card
// 1550). So the hub remembers the mount point the Cassette folder was last seen under, and while that place is no
// longer a mount point the folder is away. On macOS and Windows the folder goes with the drive, so mountDev is nil
// there and this says nothing.

// mountDev is the device a path lives on, for telling a mount point from the folder under it (Linux only).
var mountDev func(path string) (uint64, bool)

// isMountPoint: p is on another device than the folder holding it.
func isMountPoint(p string) bool {
	parent := filepath.Dir(p)
	if parent == p {
		return false
	}
	a, okA := mountDev(p)
	b, okB := mountDev(parent)
	return okA && okB && a != b
}

// nearestMount is the closest mount point at or above dir, or "" for the system's own disk.
func nearestMount(dir string) string {
	for p := filepath.Clean(dir); filepath.Dir(p) != p; p = filepath.Dir(p) {
		if isMountPoint(p) {
			return p
		}
	}
	return ""
}

// musicMountGone reports whether the Cassette folder at dir sits where its drive was mounted and no longer is. Seen
// mounted deeper than remembered (a drive that came back, or a first look), it remembers the new place.
func musicMountGone(state *SidecarState, dir string) bool {
	if mountDev == nil || state == nil {
		return false
	}
	dir = filepath.Clean(dir)
	stateMu.Lock()
	seenFor, seenAt := state.MusicMountFor, state.MusicMount
	stateMu.Unlock()
	if seenFor == dir && seenAt != "" && !isMountPoint(seenAt) {
		return true
	}
	if at := nearestMount(dir); seenFor != dir || at != seenAt {
		stateMu.Lock()
		state.MusicMountFor, state.MusicMount = dir, at
		stateMu.Unlock()
		if err := saveState(state); err != nil {
			log.Printf("folders: couldn't keep where the Cassette folder is mounted: %v", err)
		}
	}
	return false
}
