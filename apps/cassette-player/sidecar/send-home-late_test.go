package main

import (
	"bytes"
	"net/http"
	"net/url"
	"path/filepath"
	"testing"
	"time"
)

// BUG-1393, card #1549: the receiving computer's commit went unanswered, it asked what became of the send and heard
// "staged" (the commit hadn't started), so it calls the send off and says it couldn't send. A commit still on its way
// must not land it after that.
func TestLateCommitAfterStagedOutcomeIsRefused(t *testing.T) {
	music, _, link := sendTestMain(t)
	song := flacBytes(8)
	id := "1549154915491549"
	if _, err := beginSend(id, []sendEntry{{Path: "Late/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	if err := uploadSend(id, "Late/01.flac", bytes.NewReader(song)); err != nil {
		t.Fatal(err)
	}
	// the receiving computer asks, through the door, and hears the commit never started
	o, err := link.sendCall(http.MethodGet, "outcome", urlBatch(id), nil, 15*time.Second)
	if err != nil || o["state"] != "staged" {
		t.Fatalf("outcome: %v %v", o, err)
	}
	// its abort is lost; the late commit arrives
	if _, err := link.sendCall(http.MethodPost, "commit", urlBatch(id), nil, 15*time.Second); err == nil {
		t.Fatal("a commit after the send was found not started must be refused")
	}
	if exists(filepath.Join(music, "Late")) {
		t.Fatal("a send the receiving computer called failed landed")
	}
	// the abort that follows still throws it away
	if err := abortSend(id); err != nil {
		t.Fatal(err)
	}
	if st, _ := sendOutcome(id); st != "aborted" {
		t.Fatalf("outcome after the abort: %q", st)
	}
}

// A commit the receiving computer never asked about still lands as before.
func TestCommitNotAskedAboutStillLands(t *testing.T) {
	music, _, _ := sendTestMain(t)
	song := flacBytes(8)
	id := "1549000000000000"
	if _, err := beginSend(id, []sendEntry{{Path: "OnTime/01.flac", Size: int64(len(song)), Sum: sumOf(song)}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend(id, "OnTime/01.flac", bytes.NewReader(song))
	if res, err := commitSend(id); err != nil || res.Landed != 1 {
		t.Fatalf("%+v %v", res, err)
	}
	if !exists(filepath.Join(music, "OnTime", "01.flac")) {
		t.Fatal("the song must land")
	}
	// asking after it landed says so, and changes nothing
	if st, res := sendOutcome(id); st != "committed" || res.Landed != 1 {
		t.Fatalf("outcome %q %+v", st, res)
	}
}

func urlBatch(id string) url.Values { return url.Values{"batch": {id}} }
