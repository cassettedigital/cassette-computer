//go:build !darwin && !linux && !windows

package main

// renameNoReplaceOS: no rename that refuses a file already there here; the name is claimed instead (placeNoReplace).
func renameNoReplaceOS(src, dst string) error { return errNoReplaceUnsupported }
