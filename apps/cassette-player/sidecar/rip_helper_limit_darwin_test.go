//go:build darwin

package main

import (
	"testing"
	"time"
)

// The Mac's cd-paranoia fallback (when IOKit has no TOC to hand) runs under the same limit: a stalled read
// comes back as a stalled, seated disc instead of holding "Reading disc…" (BUG-1551).
func TestMacFallbackProbeIsBounded(t *testing.T) {
	prevFn, prevLimit, prevIOKit := runDiscHelperFn, discTOCReadLimit, tocFromIOKitFn
	t.Cleanup(func() { runDiscHelperFn, discTOCReadLimit, tocFromIOKitFn = prevFn, prevLimit, prevIOKit })
	tocFromIOKitFn = func() (*TOC, bool) { return nil, false }
	hang := standInHelper(t, "sleep 60")
	runDiscHelperFn = func(limit time.Duration, _ string, args ...string) (string, error) {
		return runDiscHelper(limit, hang, args...)
	}
	discTOCReadLimit = 300 * time.Millisecond
	start := time.Now()
	probe := probeDrive()
	if !probe.Stalled || !probe.DiscPresent {
		t.Fatalf("a stalled fallback read came back %+v", probe)
	}
	if took := time.Since(start); took > 5*time.Second {
		t.Fatalf("the fallback held the probe for %s", took)
	}
}
