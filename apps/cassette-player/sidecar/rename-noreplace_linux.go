//go:build linux

package main

import (
	"errors"
	"os"

	"golang.org/x/sys/unix"
)

// renameNoReplaceOS renames src to dst only if nothing is at dst (renameat2, RENAME_NOREPLACE; exFAT takes it).
func renameNoReplaceOS(src, dst string) error {
	err := unix.Renameat2(unix.AT_FDCWD, src, unix.AT_FDCWD, dst, unix.RENAME_NOREPLACE)
	if errors.Is(err, unix.EINVAL) || errors.Is(err, unix.ENOSYS) || errors.Is(err, unix.ENOTSUP) {
		return errNoReplaceUnsupported
	}
	if err != nil {
		return &os.LinkError{Op: "rename", Old: src, New: dst, Err: err}
	}
	return nil
}
