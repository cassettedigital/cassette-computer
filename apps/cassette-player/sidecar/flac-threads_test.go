package main

import "testing"

// An older flac (1.3, the system's on Ubuntu 22.04 and Mint 21) refuses -j, which failed every rip on Linux.
func TestFlacThreadsOnlyWhereFlacKnowsThem(t *testing.T) {
	if !flacHelpHasThreads("  -j, --threads=#                    Set number of encoding threads") {
		t.Fatal("flac 1.4's help reads as no threads")
	}
	if flacHelpHasThreads("flac 1.3.3\nUsage:\n  -V, --verify  Verify a correct encoding") {
		t.Fatal("flac 1.3's help reads as threads")
	}
}
