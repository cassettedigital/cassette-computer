package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"
)

// phoneRig: the phones' gateway (lanHandler, served encrypted the way phones reach it) in front of a stand-in
// Navidrome that knows one sign-in, with songs looked up from a table instead of Navidrome's getSong.
func phoneRig(t *testing.T, songs map[string]lyricsSong) (gateway *httptest.Server, plain *httptest.Server) {
	t.Helper()
	nd := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		status := "failed"
		if r.URL.Path == "/rest/ping.view" && q.Get("u") == "phone" && q.Get("p") == "right" {
			status = "ok"
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"subsonic-response": map[string]any{"status": status}})
	}))
	t.Cleanup(nd.Close)
	target, _ := url.Parse(nd.URL)
	prev := lyricsSongByID
	lyricsSongByID = func(_ context.Context, id string) (lyricsSong, error) {
		if s, ok := songs[id]; ok {
			return s, nil
		}
		return lyricsSong{}, errLyricsNoSong
	}
	t.Cleanup(func() { lyricsSongByID = prev })
	gateway = httptest.NewTLSServer(lanHandler(target))
	t.Cleanup(gateway.Close)
	plain = httptest.NewServer(lanHandler(target))
	t.Cleanup(plain.Close)
	return gateway, plain
}

func phoneAsks(t *testing.T, srv *httptest.Server, method, id, password string) (int, lyricsOneAnswer) {
	t.Helper()
	q := url.Values{"u": {"phone"}, "p": {password}, "v": {"1.16.1"}, "c": {"test"}, "id": {id}}
	req, _ := http.NewRequest(method, srv.URL+lanLyricsPath+"?"+q.Encode(), nil)
	resp, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var a lyricsOneAnswer
	_ = json.NewDecoder(resp.Body).Decode(&a)
	return resp.StatusCode, a
}

func TestPhoneFindsLyricsForOneSong(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{
		"Pharmacist": {ID: 7, Duration: 141, SyncedLyrics: strp("[00:01.00] line one"), PlainLyrics: strp("line one")},
	}}
	music := lyricsRig(t, f)
	a := song(t, music, "Alvvays/Blue Rev/01 Pharmacist.flac", "Pharmacist", 142)
	before, _ := os.ReadFile(a.Path)
	gw, _ := phoneRig(t, map[string]lyricsSong{"s1": a})

	code, got := phoneAsks(t, gw, http.MethodPost, "s1", "right")
	if code != http.StatusOK || !got.OK || got.Result != "added" || got.Kind != "lrc" {
		t.Fatalf("answer = %d %+v", code, got)
	}
	lrc, _ := lyricsSidecars(a.Path)
	if b, _ := os.ReadFile(lrc); string(b) != "[00:01.00] line one\n" {
		t.Fatalf(".lrc = %q", b)
	}
	if after, _ := os.ReadFile(a.Path); string(after) != string(before) {
		t.Fatal("the song file changed")
	}
	if l := loadLyricsLedger(); l.Added[lrc].LrclibID != 7 {
		t.Fatalf("ledger = %+v", l.Added)
	}
	// asked again, the words are there: nothing is replaced and LRCLIB isn't asked
	hits := f.hits.Load()
	if code, got := phoneAsks(t, gw, http.MethodPost, "s1", "right"); code != 200 || got.Result != "had" || f.hits.Load() != hits {
		t.Fatalf("second ask = %d %+v, LRCLIB hits %d -> %d", code, got, hits, f.hits.Load())
	}
}

func TestPhoneLyricsMissIsRemembered(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{}}
	music := lyricsRig(t, f)
	a := song(t, music, "A/B/01 Unknown.flac", "Unknown", 100)
	gw, _ := phoneRig(t, map[string]lyricsSong{"s1": a})
	if _, got := phoneAsks(t, gw, http.MethodPost, "s1", "right"); got.Result != "missed" {
		t.Fatalf("answer = %+v", got)
	}
	if _, got := phoneAsks(t, gw, http.MethodPost, "s1", "right"); got.Result != "missed" || f.hits.Load() != 1 {
		t.Fatalf("second answer = %+v, LRCLIB asked %d times", got, f.hits.Load())
	}
	lrc, txt := lyricsSidecars(a.Path)
	if fileExists(lrc) || fileExists(txt) {
		t.Fatal("a file was written for a miss")
	}
}

func TestPhoneLyricsDoorRefuses(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{"X": {ID: 1, Duration: 100, PlainLyrics: strp("x")}}}
	music := lyricsRig(t, f)
	a := song(t, music, "A/B/01 X.flac", "X", 100)
	nasDir := filepath.Join(t.TempDir(), "NAS")
	withLinked(t, &SidecarState{}, nasDir)
	nas := song(t, nasDir, "Z/01 X.flac", "X", 100)
	gw, plain := phoneRig(t, map[string]lyricsSong{"s1": a, "nas": nas})

	cases := []struct {
		name   string
		srv    *httptest.Server
		method string
		id, pw string
		code   int
		result string
	}{
		{"plain http", plain, http.MethodPost, "s1", "right", http.StatusForbidden, "refused"},
		{"wrong sign-in", gw, http.MethodPost, "s1", "wrong", http.StatusUnauthorized, "refused"},
		{"GET", gw, http.MethodGet, "s1", "right", http.StatusMethodNotAllowed, "refused"},
		{"no song", gw, http.MethodPost, "", "right", http.StatusBadRequest, "refused"},
		{"not on this computer", gw, http.MethodPost, "gone", "right", http.StatusNotFound, "nosong"},
		{"a folder played where it is", gw, http.MethodPost, "nas", "right", http.StatusOK, "kept"},
	}
	for _, c := range cases {
		code, got := phoneAsks(t, c.srv, c.method, c.id, c.pw)
		if code != c.code || got.Result != c.result {
			t.Errorf("%s: %d %+v, want %d %s", c.name, code, got, c.code, c.result)
		}
	}
	if f.hits.Load() != 0 {
		t.Fatalf("LRCLIB asked %d times by refused asks", f.hits.Load())
	}
	nlrc, ntxt := lyricsSidecars(nas.Path)
	if fileExists(nlrc) || fileExists(ntxt) {
		t.Fatal("a file was written into a folder Cassette plays where it is")
	}

	// while the library run is going, a phone's ask waits its turn (both keep the same record)
	lyricsUpdate(func(r *LyricsRun) { *r = LyricsRun{State: "running"} })
	t.Cleanup(func() { lyricsUpdate(func(r *LyricsRun) { *r = LyricsRun{State: "idle"} }) })
	if code, got := phoneAsks(t, gw, http.MethodPost, "s1", "right"); code != http.StatusConflict || got.Result != "busy" {
		t.Fatalf("during a run: %d %+v", code, got)
	}
}
