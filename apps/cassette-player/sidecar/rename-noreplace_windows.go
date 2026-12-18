//go:build windows

package main

import (
	"errors"
	"os"

	"golang.org/x/sys/windows"
)

// renameNoReplaceOS renames src to dst only if nothing is at dst: MoveFileEx without MOVEFILE_REPLACE_EXISTING (or
// MOVEFILE_COPY_ALLOWED), which refuses onto a file already there on NTFS and exFAT alike.
func renameNoReplaceOS(src, dst string) error {
	from, err := windows.UTF16PtrFromString(src)
	if err != nil {
		return err
	}
	to, err := windows.UTF16PtrFromString(dst)
	if err != nil {
		return err
	}
	if err := windows.MoveFileEx(from, to, 0); err != nil {
		return &os.LinkError{Op: "rename", Old: src, New: dst, Err: err}
	}
	return nil
}

// isCrossDevice: src and dst are on different drives.
func isCrossDevice(err error) bool {
	return errors.Is(err, windows.ERROR_NOT_SAME_DEVICE)
}
