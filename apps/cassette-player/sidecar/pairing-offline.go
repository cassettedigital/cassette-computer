package main

import (
	"errors"
	"log"
	"time"
)

// cloudAwayError is a sign-in Cassette's servers never answered: no connection, or a server error. Unlike a refusal,
// it says nothing about the sign-in itself.
type cloudAwayError struct{ err error }

func (e *cloudAwayError) Error() string { return e.err.Error() }
func (e *cloudAwayError) Unwrap() error { return e.err }

var (
	registerComputer   = registerThisComputer // the sign-in's registration with the cloud (a seam for tests)
	registerRetryFirst = time.Minute
	registerRetryMost  = 30 * time.Minute
)

// registerOrCarryOn registers this computer with the sign-in the app hands over at launch. The hub keeps its sign-in
// in memory only, so it does this on every start, and with Cassette's servers down it used to wait there: no drop
// folder, no USB players, no finishing an interrupted rip, until they came back (BUG-1378, card 1527). Now, when the
// servers can't be reached and this computer was already signed in (its music-server login is on disk and in its music
// server from that time), it carries on as that sign-in and registers in the background once they answer. A first
// sign-in, a sign-in to another account (relink), and a refusal still wait, as before.
func registerOrCarryOn(token string, relink bool) (string, error) {
	username, err := registerComputer(token)
	var away *cloudAwayError
	if err == nil || relink || !errors.As(err, &away) {
		return username, err
	}
	known := ""
	if s := liveState; s != nil {
		stateMu.Lock()
		known = s.SubsonicUsername
		stateMu.Unlock()
	}
	if known == "" {
		return "", err
	}
	log.Printf("Cassette's servers can't be reached (%v): carrying on as this computer's last sign-in, and signing in again once they answer.", err)
	goSafe("sign in again once Cassette answers", func() { registerWhenBack(token) })
	return known, nil
}

// registerWhenBack tries the registration again, waiting longer each time, until the servers answer. It stops once
// they do, on a refusal (logged), or when a newer sign-in has replaced this one.
func registerWhenBack(token string) {
	wait := registerRetryFirst
	for {
		time.Sleep(wait)
		s := liveState
		if s == nil {
			return
		}
		stateMu.Lock()
		current := s.BearerToken
		stateMu.Unlock()
		if current != "" && current != token {
			return
		}
		username, err := registerComputer(token)
		var away *cloudAwayError
		switch {
		case err == nil:
			stateMu.Lock()
			changed := username != "" && username != s.SubsonicUsername
			if changed {
				s.SubsonicUsername = username
			}
			stateMu.Unlock()
			if changed {
				_ = saveState(s)
			}
			log.Println("Cassette answered: this computer is signed in again.")
			return
		case !errors.As(err, &away):
			log.Printf("Cassette answered, but didn't take this computer's sign-in: %v", err)
			return
		}
		if wait *= 2; wait > registerRetryMost {
			wait = registerRetryMost
		}
	}
}
