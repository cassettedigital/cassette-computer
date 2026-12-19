package main

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

// An album fails only on an answer that says no. A main computer that never answers (off, asleep, not found on
// the network) leaves the album in the queue: the Linux build that couldn't find the Mac failed 220 albums four
// times over on 2026-12-19, and nothing came across until the cloud's hourly retry.
func TestAnUnansweredMainPausesTheAlbumAndAnAnswerFailsIt(t *testing.T) {
	want := []string{"local-1"}
	byID := map[string]usbIntentTrackJSON{"local-1": {CassetteLocalID: "local-1", SubsonicTrackID: "main-1"}}
	m := satManifest{Tracks: map[string]satTrack{}}

	gone := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	addr := gone.URL
	gone.Close()
	jobs, failed, _, _, away := satPlan(t.TempDir(), &mainLink{base: addr, user: "cassette", pass: "x", client: http.DefaultClient}, want, byID, nil, m)
	if away == nil || failed != 0 || len(jobs) != 0 {
		t.Fatalf("a main computer that's off: want away with nothing failed, got away=%v failed=%d jobs=%d", away, failed, len(jobs))
	}

	notThere := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"subsonic-response":{"status":"failed","error":{"code":70,"message":"Song not found"}}}`))
	}))
	defer notThere.Close()
	_, failed, _, _, away = satPlan(t.TempDir(), &mainLink{base: notThere.URL, user: "cassette", pass: "x", client: notThere.Client()}, want, byID, nil, m)
	if away != nil || failed != 1 {
		t.Fatalf("a main computer that says the song isn't there: want one failure and no away, got away=%v failed=%d", away, failed)
	}

	there := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"subsonic-response":{"status":"ok","song":{"id":"main-1","title":"Song","album":"Album","artist":"Artist","suffix":"flac","size":10}}}`))
	}))
	defer there.Close()
	jobs, failed, _, _, away = satPlan(t.TempDir(), &mainLink{base: there.URL, user: "cassette", pass: "x", client: there.Client()}, want, byID, nil, m)
	if away != nil || failed != 0 || len(jobs) != 1 {
		t.Fatalf("a song that's there: want one copy planned, got away=%v failed=%d jobs=%d", away, failed, len(jobs))
	}
}

func TestOnlyANetworkFailureCountsAsUnanswered(t *testing.T) {
	if satUnreachable(errors.New("getSong: Song not found (70)")) {
		t.Fatal("an answer that says no is an answer")
	}
	if satUnreachable(errors.New("download → HTTP 404")) {
		t.Fatal("an error page is an answer")
	}
	if !satUnreachable(io.ErrUnexpectedEOF) {
		t.Fatal("a copy cut off part way is no answer")
	}
	_, err := http.Get("http://127.0.0.1:1/rest/ping")
	if err == nil || !satUnreachable(err) {
		t.Fatalf("a refused connection is no answer: %v", err)
	}
}
