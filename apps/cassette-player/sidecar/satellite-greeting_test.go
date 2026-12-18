package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type fakeMainSize struct {
	n   int64
	err error
}

func (f fakeMainSize) librarySize() (int64, error) { return f.n, f.err }

// BUG-1299, card #1410: a second computer's greeting says nothing about the main computer until the hub can ask it
// (no sign-in yet is no answer, never "away"), and "away" holds a minute, not half an hour.
func TestSpareGreetingWaitsForTheSignInAndAwayIsShort(t *testing.T) {
	prevState, prevMain, prevHolds, prevEvery := liveState, spareMain, spareAwayHolds, spareAskEvery
	prevName, _ := notMainName.Load().(string)
	t.Cleanup(func() {
		liveState, spareMain, spareAwayHolds, spareAskEvery = prevState, prevMain, prevHolds, prevEvery
		notMainName.Store(prevName)
		satMu.Lock()
		satLive.Bytes, satLive.BytesAt, satLive.Reach, spareAskedAt = nil, time.Time{}, nil, time.Time{}
		satMu.Unlock()
	})
	liveState = &SidecarState{}
	notMainName.Store("Windows PC")
	satMu.Lock()
	satLive.Bytes, satLive.BytesAt, satLive.Reach, spareAskedAt = nil, time.Time{}, nil, time.Time{}
	satMu.Unlock()
	spareAskEvery, spareAwayHolds = 0, 50*time.Millisecond
	status := func() map[string]any {
		rec := httptest.NewRecorder()
		handleSatelliteStatus(rec, httptest.NewRequest(http.MethodGet, "/api/satellite/status", nil))
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		if out["role"] != "spare" {
			t.Fatalf("role %v", out["role"])
		}
		return out
	}
	// no sign-in yet: the main computer can't be asked, so nothing is said about it
	spareMain = func() (interface{ librarySize() (int64, error) }, error) { return nil, errors.New("not paired") }
	if out := status(); out["mainReachable"] != nil {
		t.Fatalf("with no sign-in the greeting must not say the main computer is away: %v", out["mainReachable"])
	}
	// signed in, and the main computer doesn't answer: away, for a minute
	spareMain = func() (interface{ librarySize() (int64, error) }, error) {
		return fakeMainSize{err: errors.New("no answer")}, nil
	}
	if out := status(); out["mainReachable"] != false {
		t.Fatalf("a main computer that doesn't answer is away: %v", out["mainReachable"])
	}
	// it answers now; once the short hold is over the greeting says so
	spareMain = func() (interface{ librarySize() (int64, error) }, error) { return fakeMainSize{n: 48e9}, nil }
	time.Sleep(80 * time.Millisecond)
	if out := status(); out["mainReachable"] != true || out["libraryBytes"] != float64(48e9) {
		t.Fatalf("a main computer that answers again must be said to: %v %v", out["mainReachable"], out["libraryBytes"])
	}
}
