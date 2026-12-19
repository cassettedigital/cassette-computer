package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// BUG-1394, card 1550: on Linux an fstab drive leaves its mount point behind when unmounted, and the hub filled it
// on the system disk. The hub remembers the mount the Cassette folder was seen under; while that place is no longer
// a mount point the folder is away, and every door that writes into it refuses.
func TestAnUnmountedDrivesFolderIsAway(t *testing.T) {
	root := t.TempDir()
	mnt := filepath.Join(root, "mnt", "music")
	music := filepath.Join(mnt, "Cassette")
	if err := os.MkdirAll(music, 0o755); err != nil {
		t.Fatal(err)
	}
	mounted := true
	prevDev, prevMusic, prevData, prevState := mountDev, sidecarMusicDir, sidecarDataDir, liveState
	mountDev = func(p string) (uint64, bool) {
		if _, err := os.Stat(p); err != nil {
			return 0, false
		}
		if mounted && (p == mnt || strings.HasPrefix(p, mnt+string(filepath.Separator))) {
			return 2, true
		}
		return 1, true
	}
	sidecarMusicDir, sidecarDataDir, liveState = music, t.TempDir(), &SidecarState{}
	t.Cleanup(func() { mountDev, sidecarMusicDir, sidecarDataDir, liveState = prevDev, prevMusic, prevData, prevState })

	if !musicFolderHere() {
		t.Fatal("a Cassette folder on a mounted drive counted as away")
	}
	if liveState.MusicMount != mnt {
		t.Fatalf("remembered mount %q, want %q", liveState.MusicMount, mnt)
	}

	// unmounted: the folder (an empty mount point's leftover, or one made there) is still on disk, but it's away
	mounted = false
	if musicFolderHere() {
		t.Fatal("the Cassette folder under an unmounted drive's mount point counted as here")
	}
	if away := awayFolders(liveState); len(away) != 1 || away[0] != music {
		t.Fatalf("awayFolders = %v, want the Cassette folder", away)
	}
	if liveState.MusicMount != mnt {
		t.Fatal("an unmounted drive made the hub forget where the folder belongs")
	}

	// back: here again
	mounted = true
	if !musicFolderHere() {
		t.Fatal("the Cassette folder counted away once its drive came back")
	}

	// a folder on the system disk stays here, and remembers no mount
	sidecarMusicDir = filepath.Join(root, "home", "Music", "Cassette")
	_ = os.MkdirAll(sidecarMusicDir, 0o755)
	if !musicFolderHere() || liveState.MusicMount != "" {
		t.Fatalf("a folder on the system disk: here=%v mount=%q", musicFolderHere(), liveState.MusicMount)
	}
}
