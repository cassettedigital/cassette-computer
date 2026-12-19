package main

import (
	"sync/atomic"
	"testing"
	"time"
)

// BUG-1145, card 1167: a network share that dropped without unmounting can hold a look at it for minutes, and the
// hub asked before every sync. A look now counts the folder away after its time, and a folder still not answering
// gets no second look piled on the first.
func TestAHungReadFolderIsAwayInTime(t *testing.T) {
	prevAnswers, prevTimeout := folderAnswers, folderLookTimeout
	hang := make(chan struct{})
	var looks atomic.Int32
	folderAnswers = func(string) bool { looks.Add(1); <-hang; return true }
	folderLookTimeout = 50 * time.Millisecond
	t.Cleanup(func() { folderAnswers, folderLookTimeout = prevAnswers, prevTimeout })

	start := time.Now()
	if linkedFolderHere("/Volumes/NAS/Music") {
		t.Fatal("a share that doesn't answer counted as here")
	}
	if linkedFolderHere("/Volumes/NAS/Music") {
		t.Fatal("a share that doesn't answer counted as here the second time")
	}
	if took := time.Since(start); took > 2*time.Second {
		t.Fatalf("two looks at a hung share took %s", took)
	}
	if n := looks.Load(); n != 1 {
		t.Fatalf("%d looks under way at one hung share, want 1", n)
	}

	// once it answers, the next look is a fresh one, and sees it
	close(hang)
	deadline := time.Now().Add(2 * time.Second)
	for {
		if _, busy := folderLooks.Load("/Volumes/NAS/Music"); !busy {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the finished look was never cleared")
		}
		time.Sleep(5 * time.Millisecond)
	}
	folderAnswers = func(string) bool { looks.Add(1); return true }
	if !linkedFolderHere("/Volumes/NAS/Music") {
		t.Fatal("a share that answers again counted as away")
	}
}
