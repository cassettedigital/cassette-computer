package main

// A busy MusicBrainz is asked again, and one that stays busy is recorded as busy, never as a disc it doesn't know
// (BUG-1603, card #1888: the founder's LSD disc, 2026-12-19, named "not found" by a 503 a minute before MusicBrainz
// answered it correctly).

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

const busyTestDisc = "annQEEZq4nyybySx7IGHj.fB9I4-"

const busyTestAnswer = `{"id":"` + busyTestDisc + `","releases":[{"id":"r1","title":"Labrinth, Sia & Diplo present… LSD","date":"2019-04-12",
"artist-credit":[{"name":"LSD","artist":{"id":"a1","name":"LSD"}}],
"media":[{"position":1,"format":"CD","discs":[{"id":"` + busyTestDisc + `"}],
"tracks":[{"position":1,"title":"Welcome to the Wonderful World Of","length":60000},{"position":2,"title":"Angel in Your Eyes","length":60000}]}]}]}`

// standInMB answers with each status in turn (then the last one forever), counting what it was asked.
func standInMB(t *testing.T, statuses ...int) *int32 {
	t.Helper()
	var asked int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := int(atomic.AddInt32(&asked, 1)) - 1
		if n >= len(statuses) {
			n = len(statuses) - 1
		}
		if statuses[n] != http.StatusOK {
			w.WriteHeader(statuses[n])
			_, _ = w.Write([]byte("busy"))
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(busyTestAnswer))
	}))
	t.Cleanup(srv.Close)
	was := struct {
		base    string
		waits   []time.Duration
		limiter *mbLimiter
	}{ripMBBase, mbBusyWaits, ripMBLimiter}
	ripMBBase, mbBusyWaits, ripMBLimiter = srv.URL, []time.Duration{time.Millisecond, time.Millisecond, time.Millisecond}, &mbLimiter{}
	mbMarkBusy(false)
	t.Cleanup(func() {
		ripMBBase, mbBusyWaits, ripMBLimiter = was.base, was.waits, was.limiter
		mbMarkBusy(false)
	})
	return &asked
}

func TestABusyMusicBrainzIsAskedAgain(t *testing.T) {
	asked := standInMB(t, 503, 503, 200)
	best, _, err := lookupDiscID(busyTestDisc, 2)
	if err != nil || best == nil {
		t.Fatalf("two busy answers then the release: want the release, got %v, %v", best, err)
	}
	if got := atomic.LoadInt32(asked); got != 3 {
		t.Fatalf("asked %d times, want 3", got)
	}
	if mbBusyRecently() {
		t.Fatal("an answer clears the busy spell")
	}
}

func TestMusicBrainzThatStaysBusyIsRecordedBusyNotUnknown(t *testing.T) {
	asked := standInMB(t, 503)
	_, _, err := lookupDiscID(busyTestDisc, 2)
	if !errors.Is(err, errMBBusy) {
		t.Fatalf("want errMBBusy, got %v", err)
	}
	if got := discIDMissReason(err); got != "busy" {
		t.Fatalf("the disc's record says %q, want busy", got)
	}
	if got := atomic.LoadInt32(asked); got != 4 {
		t.Fatalf("asked %d times, want 4 (one and three more)", got)
	}
	// the disc's next calls, while it's still busy, ask once each instead of waiting out their own retries
	_, _, _ = mbGet(ripMBBase + "/discid/-?toc=1")
	if got := atomic.LoadInt32(asked); got != 5 {
		t.Fatalf("during the busy spell a call asks once: asked %d, want 5", got)
	}
}

func TestADiscMusicBrainzDoesntKnowIsStillNotFound(t *testing.T) {
	asked := standInMB(t, 404)
	_, _, err := lookupDiscID(busyTestDisc, 2)
	if err == nil || errors.Is(err, errMBBusy) {
		t.Fatalf("a 404 is an answer: want a plain miss, got %v", err)
	}
	if got := discIDMissReason(err); got != "not_found" {
		t.Fatalf("reason %q, want not_found", got)
	}
	if got := atomic.LoadInt32(asked); got != 1 {
		t.Fatalf("a real answer is never asked again: asked %d", got)
	}
}
