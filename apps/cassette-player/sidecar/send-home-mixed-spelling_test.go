package main

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/text/unicode/norm"
)

// mixedName is a name with one accent composed and another decomposed: neither its composed nor its decomposed
// spelling is the one it was made with.
var mixedName = "Beyonc" + norm.NFC.String("é") + " - Caf" + norm.NFD.String("é") + ".flac"

// BUG-1404, card 1567: macOS's exFAT removes a name only by the spelling it was made with, so a send whose names mix
// spellings stayed where it waited. Proven on a real exFAT image (2026-12-16): no spelling removes it, a rename finds
// it, and the plain name it's renamed to removes. A stand-in for that drive here; CASSETTE_EXFAT_DIR (a folder on a
// mounted exFAT image) runs it on the real thing.
func TestAMixedSpellingSendIsRemovedOnExFAT(t *testing.T) {
	base := t.TempDir()
	if real := os.Getenv("CASSETTE_EXFAT_DIR"); real != "" {
		base = filepath.Join(real, "mixed-spelling-test")
		_ = os.MkdirAll(base, 0o755)
		t.Cleanup(func() { _ = os.RemoveAll(base) })
	} else {
		prev := removeName
		t.Cleanup(func() { removeName = prev })
		removeName = func(dir *os.Root, name string) error {
			// exFAT and a mixed name: no spelling the hub can give removes it (this disk takes any, so only plain
			// names go)
			for _, r := range name {
				if r > 0x7f {
					return &fs.PathError{Op: "remove", Path: name, Err: fs.ErrNotExist}
				}
			}
			return dir.Remove(name)
		}
	}
	staging := filepath.Join(base, "efefefefefefefef")
	writeSong(t, filepath.Join(staging, mixedName, mixedName))
	if err := removeTree(staging); err != nil {
		t.Fatalf("a mixed-spelling send couldn't be removed: %v", err)
	}
	if _, err := os.Lstat(staging); !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("a mixed-spelling send stayed where it waited: %v", err)
	}
}
