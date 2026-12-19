package main

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// BUG-1302, card 1413: the hub tagged every play, saved song, playlist add and report as a Mac's, whatever computer
// it ran on. The tag follows the computer, and no write may name one by hand again.
func TestHubNamesTheComputerItRunsOn(t *testing.T) {
	for goos, want := range map[string][2]string{
		"darwin":  {"mac", "macos"},
		"windows": {"windows", "windows"},
		"linux":   {"linux", "linux"},
	} {
		if got := hubDeviceTagFor(goos); got != want[0] {
			t.Errorf("%s: device tag %q, want %q", goos, got, want[0])
		}
		if got := hubOSNameFor(goos); got != want[1] {
			t.Errorf("%s: os name %q, want %q", goos, got, want[1])
		}
	}

	handWritten := regexp.MustCompile(`"(source_device|added_by_device|os_name)"\s*:\s*"`)
	files, _ := filepath.Glob("*.go")
	for _, f := range files {
		if strings.HasSuffix(f, "_test.go") {
			continue
		}
		b, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		if loc := handWritten.FindIndex(b); loc != nil {
			t.Errorf("%s names the computer by hand: %s", f, b[loc[0]:loc[1]+8])
		}
	}
}
