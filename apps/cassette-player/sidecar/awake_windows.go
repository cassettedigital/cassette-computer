//go:build windows

package main

import (
	"fmt"
	"syscall"
	"unsafe"
)

var (
	awakeKernel32     = syscall.NewLazyDLL("kernel32.dll")
	procPowerCreate   = awakeKernel32.NewProc("PowerCreateRequest")
	procPowerSet      = awakeKernel32.NewProc("PowerSetRequest")
	procPowerClear    = awakeKernel32.NewProc("PowerClearRequest")
	procAwakeCloseHdl = awakeKernel32.NewProc("CloseHandle")
)

const (
	powerRequestSystemRequired    = 1 // PowerRequestSystemRequired: no idle sleep; the display may still turn off
	powerRequestContextSimpleText = 0x1
)

// reasonContext is REASON_CONTEXT with its union read as the simple string form. The union's widest form (the detailed
// one) is three words and a pointer, so the tail is padded to hold it.
type reasonContext struct {
	version uint32
	flags   uint32
	reason  *uint16
	_       [2]uintptr
}

// osSleepInhibitor on Windows is a power request of kind SystemRequired. Unlike SetThreadExecutionState it belongs to a
// handle, not to one OS thread, so a rip that hops goroutines needs no locked thread. The system drops it if this
// program dies. Seen with `powercfg /requests` (SYSTEM: "Ripping a CD").
type osSleepInhibitor struct{}

func (osSleepInhibitor) hold(reason string) (func(), error) {
	text, err := syscall.UTF16PtrFromString(reason)
	if err != nil {
		return nil, err
	}
	ctx := reasonContext{version: 0, flags: powerRequestContextSimpleText, reason: text}
	h, _, e := procPowerCreate.Call(uintptr(unsafe.Pointer(&ctx)))
	if h == 0 || h == ^uintptr(0) {
		return nil, fmt.Errorf("PowerCreateRequest: %v", e)
	}
	if r, _, e := procPowerSet.Call(h, powerRequestSystemRequired); r == 0 {
		procAwakeCloseHdl.Call(h)
		return nil, fmt.Errorf("PowerSetRequest: %v", e)
	}
	return func() {
		procPowerClear.Call(h, powerRequestSystemRequired)
		procAwakeCloseHdl.Call(h)
	}, nil
}
