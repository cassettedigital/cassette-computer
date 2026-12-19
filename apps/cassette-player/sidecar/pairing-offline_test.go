package main

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

// BUG-1378, card 1527: the hub re-registers with the cloud on every launch, and with Cassette's servers down it
// waited at pairing for good. A computer that was signed in before now carries on as that sign-in and registers once
// the servers answer; a first sign-in, another account, or a refusal still wait.
func TestTheHubCarriesOnWhenCassetteIsDown(t *testing.T) {
	prevReg, prevFirst, prevState, prevData := registerComputer, registerRetryFirst, liveState, sidecarDataDir
	t.Cleanup(func() { registerComputer, registerRetryFirst, liveState, sidecarDataDir = prevReg, prevFirst, prevState, prevData })
	sidecarDataDir = t.TempDir()
	registerRetryFirst = 10 * time.Millisecond

	down := &cloudAwayError{errors.New("dial tcp: connection refused")}
	var calls atomic.Int32
	registerComputer = func(string) (string, error) {
		if calls.Add(1) < 3 {
			return "", down
		}
		return "cassette-new", nil
	}

	liveState = &SidecarState{SubsonicUsername: "cassette-old"}
	user, err := registerOrCarryOn("tok", false)
	if err != nil || user != "cassette-old" {
		t.Fatalf("a computer signed in before waited for the cloud: %q, %v", user, err)
	}
	if !until(func() bool { stateMu.Lock(); defer stateMu.Unlock(); return liveState.SubsonicUsername == "cassette-new" }) {
		t.Fatal("the hub never signed in again once the cloud answered")
	}

	registerComputer = func(string) (string, error) { return "", down }
	liveState = &SidecarState{}
	if _, err := registerOrCarryOn("tok", false); err == nil {
		t.Fatal("a first sign-in went on with the cloud down, with no login to go on")
	}
	liveState = &SidecarState{SubsonicUsername: "cassette-old"}
	if _, err := registerOrCarryOn("tok", true); err == nil {
		t.Fatal("a sign-in to another account went on as the old one")
	}
	registerComputer = func(string) (string, error) { return "", errors.New("cassette API POST /api/player/register → 401") }
	if _, err := registerOrCarryOn("tok", false); err == nil {
		t.Fatal("a refused sign-in went on")
	}
}

// Only the cloud not answering counts as away: no connection, or a server error. Its refusals don't.
func TestOnlyAnUnansweredRegistrationIsAway(t *testing.T) {
	prev := cassetteBase
	t.Cleanup(func() { cassetteBase = prev })
	var away *cloudAwayError

	status := http.StatusServiceUnavailable
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(status) }))
	cassetteBase = srv.URL
	if _, _, err := registerWithCassette("tok", map[string]any{}); !errors.As(err, &away) {
		t.Fatalf("a server error wasn't away: %v", err)
	}
	status = http.StatusUnauthorized
	if _, _, err := registerWithCassette("tok", map[string]any{}); err == nil || errors.As(err, &away) {
		t.Fatalf("a refusal counted as away: %v", err)
	}
	srv.Close()
	if _, _, err := registerWithCassette("tok", map[string]any{}); !errors.As(err, &away) {
		t.Fatalf("no connection wasn't away: %v", err)
	}
}
