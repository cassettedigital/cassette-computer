//go:build !windows

package main

import (
	"errors"
	"syscall"
)

// isCrossDevice: src and dst are on different drives.
func isCrossDevice(err error) bool { return errors.Is(err, syscall.EXDEV) }
