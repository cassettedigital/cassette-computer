//go:build darwin

package main

import (
	"errors"
	"os"

	"golang.org/x/sys/unix"
)

// renameNoReplaceOS renames src to dst only if nothing is at dst (renamex_np, RENAME_EXCL). exFAT on a Mac refuses onto
// a file already there but can't do it into an empty place (checked 2026-12-13): errNoReplaceUnsupported then.
func renameNoReplaceOS(src, dst string) error {
	err := unix.RenamexNp(src, dst, unix.RENAME_EXCL)
	if errors.Is(err, unix.ENOTSUP) || errors.Is(err, unix.EINVAL) {
		return errNoReplaceUnsupported
	}
	if err != nil {
		return &os.LinkError{Op: "rename", Old: src, New: dst, Err: err}
	}
	return nil
}
