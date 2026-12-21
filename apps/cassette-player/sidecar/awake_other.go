//go:build !darwin && !windows && !linux

package main

import "errors"

// osSleepInhibitor: no way to ask on this OS; awake.go logs it once and the rip goes on.
type osSleepInhibitor struct{}

func (osSleepInhibitor) hold(string) (func(), error) {
	return nil, errors.New("no sleep hold on this OS")
}
