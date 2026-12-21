//go:build darwin

package main

/*
#cgo LDFLAGS: -framework IOKit -framework CoreFoundation
#include <stdlib.h>
#include <IOKit/pwr_mgt/IOPMLib.h>

// PreventUserIdleSystemSleep: the Mac stays awake through idle time, but the person can still sleep it, and the screen
// can still go dark (that is PreventUserIdleDisplaySleep, which we do not take).
static unsigned int cassetteAwakeHold(const char *reason, unsigned int *out) {
	CFStringRef name = CFStringCreateWithCString(kCFAllocatorDefault, reason, kCFStringEncodingUTF8);
	IOPMAssertionID id = 0;
	IOReturn r = IOPMAssertionCreateWithName(kIOPMAssertPreventUserIdleSystemSleep, kIOPMAssertionLevelOn, name, &id);
	CFRelease(name);
	*out = id;
	return (unsigned int)r;
}
static void cassetteAwakeRelease(unsigned int id) { IOPMAssertionRelease((IOPMAssertionID)id); }
*/
import "C"

import (
	"fmt"
	"unsafe"
)

// osSleepInhibitor on a Mac is an IOKit power assertion, which the system drops itself if this program dies. cgo is
// already how this sidecar reaches the Mac (fsevents, the Trash), so no helper process is needed. Seen with
// `pmset -g assertions` ("Cassette: Ripping a CD", PreventUserIdleSystemSleep).
type osSleepInhibitor struct{}

func (osSleepInhibitor) hold(reason string) (func(), error) {
	cs := C.CString(reason)
	defer C.free(unsafe.Pointer(cs))
	var id C.uint
	if r := C.cassetteAwakeHold(cs, &id); r != 0 {
		return nil, fmt.Errorf("IOPMAssertionCreateWithName returned %#x", uint32(r))
	}
	return func() { C.cassetteAwakeRelease(id) }, nil
}
