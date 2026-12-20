package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// fakeLrclib answers /api/get from a table keyed by track_name. A name not in the table is a 404.
type fakeLrclib struct {
	mu      sync.Mutex
	records map[string]lrclibRecord
	hits    atomic.Int32
	agents  []string
	// limitOnce: the first request gets a 429 with Retry-After 1.
	limitOnce atomic.Bool
}

func (f *fakeLrclib) serve(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.hits.Add(1)
		f.mu.Lock()
		f.agents = append(f.agents, r.Header.Get("User-Agent"))
		rec, ok := f.records[r.URL.Query().Get("track_name")]
		f.mu.Unlock()
		if r.URL.Path != "/api/get" {
			http.NotFound(w, r)
			return
		}
		if f.limitOnce.CompareAndSwap(true, false) {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		if !ok {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"statusCode":404,"name":"TrackNotFound"}`))
			return
		}
		_ = json.NewEncoder(w).Encode(rec)
	}))
	t.Cleanup(srv.Close)
	return srv
}

func strp(s string) *string { return &s }

// lyricsRig: a music folder, a data folder, a fake LRCLIB, and Navidrome stubbed to "no words yet".
func lyricsRig(t *testing.T, f *fakeLrclib) (music string) {
	t.Helper()
	dir := t.TempDir()
	music = filepath.Join(dir, "Music")
	if err := os.MkdirAll(music, 0o755); err != nil {
		t.Fatal(err)
	}
	prevMusic, prevData, prevBase, prevPause := sidecarMusicDir, sidecarDataDir, lrclibBaseURL, lyricsPause
	prevHas, prevSongs := navidromeHasLyrics, lyricsSongs
	sidecarMusicDir, sidecarDataDir = music, filepath.Join(dir, "data")
	lrclibBaseURL = f.serve(t).URL
	lyricsPause = time.Millisecond
	navidromeHasLyrics = func(string) (bool, bool) { return false, true }
	t.Cleanup(func() {
		sidecarMusicDir, sidecarDataDir, lrclibBaseURL, lyricsPause = prevMusic, prevData, prevBase, prevPause
		navidromeHasLyrics, lyricsSongs = prevHas, prevSongs
	})
	return music
}

func song(t *testing.T, music, rel, title string, dur int) lyricsSong {
	t.Helper()
	p := filepath.Join(music, rel)
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte("fLaC-not-really-audio"), 0o644); err != nil {
		t.Fatal(err)
	}
	return lyricsSong{ID: rel, Path: p, Artist: "Alvvays", Title: title, Album: "Blue Rev", Duration: dur}
}

func runAll(t *testing.T, songs []lyricsSong) LyricsRun {
	t.Helper()
	lyricsUpdate(func(r *LyricsRun) { *r = LyricsRun{State: "running", Total: len(songs)} })
	runLyrics(context.Background(), songs)
	return lyricsSnapshot()
}

func TestFindLyricsSavesTimedAndPlainBesideTheSong(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{
		"Pharmacist":        {ID: 1, Duration: 141, SyncedLyrics: strp("[00:01.00] line one"), PlainLyrics: strp("line one")},
		"Easy On Your Own?": {ID: 2, Duration: 200.5, PlainLyrics: strp("plain words")},
	}}
	music := lyricsRig(t, f)
	a := song(t, music, "Alvvays/Blue Rev/01 Pharmacist.flac", "Pharmacist", 142)
	b := song(t, music, "Alvvays/Blue Rev/02 Easy On Your Own.flac", "Easy On Your Own?", 201)
	before, _ := os.ReadFile(a.Path)
	infoBefore, _ := os.Stat(a.Path)

	run := runAll(t, []lyricsSong{a, b})
	if run.State != "done" || run.Added != 2 || run.Timed != 1 || run.Checked != 2 {
		t.Fatalf("run = %+v", run)
	}
	lrc, _ := lyricsSidecars(a.Path)
	if got, _ := os.ReadFile(lrc); string(got) != "[00:01.00] line one\n" {
		t.Fatalf(".lrc = %q", got)
	}
	_, txt := lyricsSidecars(b.Path)
	if got, _ := os.ReadFile(txt); string(got) != "plain words\n" {
		t.Fatalf(".txt = %q", got)
	}
	// the song itself is untouched
	after, _ := os.ReadFile(a.Path)
	infoAfter, _ := os.Stat(a.Path)
	if !bytes.Equal(before, after) || !infoBefore.ModTime().Equal(infoAfter.ModTime()) {
		t.Fatal("the song file changed")
	}
	// the record names exactly the two files it added
	l := loadLyricsLedger()
	if len(l.Added) != 2 || l.Added[lrc].Kind != "lrc" || l.Added[txt].LrclibID != 2 {
		t.Fatalf("ledger = %+v", l.Added)
	}
	for _, ua := range f.agents {
		if !strings.HasPrefix(ua, "Cassette/") || !strings.Contains(ua, "cassette.digital") {
			t.Fatalf("User-Agent %q does not name the app", ua)
		}
	}
}

func TestFindLyricsLeavesExistingWordsAlone(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{
		"A": {ID: 1, Duration: 100, SyncedLyrics: strp("[00:01.00] new")},
		"B": {ID: 2, Duration: 100, SyncedLyrics: strp("[00:01.00] new")},
		"C": {ID: 3, Duration: 100, SyncedLyrics: strp("[00:01.00] new")},
	}}
	music := lyricsRig(t, f)
	a := song(t, music, "X/Y/01 A.flac", "A", 100)
	b := song(t, music, "X/Y/02 B.flac", "B", 100)
	c := song(t, music, "X/Y/03 C.flac", "C", 100)
	lrcA, _ := lyricsSidecars(a.Path)
	_ = os.WriteFile(lrcA, []byte("mine"), 0o644)
	_ = os.WriteFile(filepath.Join(filepath.Dir(b.Path), "02 B.TXT"), []byte("mine too"), 0o644)
	navidromeHasLyrics = func(id string) (bool, bool) { return id == c.ID, true } // words inside the file

	run := runAll(t, []lyricsSong{a, b, c})
	if run.Had != 3 || run.Added != 0 {
		t.Fatalf("run = %+v", run)
	}
	if got, _ := os.ReadFile(lrcA); string(got) != "mine" {
		t.Fatal("an existing .lrc was replaced")
	}
	if f.hits.Load() != 0 {
		t.Fatalf("asked LRCLIB %d times about songs that already had words", f.hits.Load())
	}
}

func TestFindLyricsMissesAreRememberedAndLengthsMustMatch(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{
		"Long":         {ID: 1, Duration: 230, SyncedLyrics: strp("[00:01.00] x")}, // 5 s away
		"Instrumental": {ID: 2, Duration: 100, Instrumental: true},
	}}
	music := lyricsRig(t, f)
	songs := []lyricsSong{
		song(t, music, "X/Y/01 Long.flac", "Long", 225),
		song(t, music, "X/Y/02 Instrumental.flac", "Instrumental", 100),
		song(t, music, "X/Y/03 Nowhere.flac", "Nowhere", 100),
	}
	run := runAll(t, songs)
	if run.Missed != 3 || run.Added != 0 {
		t.Fatalf("run = %+v", run)
	}
	for _, s := range songs {
		if hasLyricsBeside(s.Path) {
			t.Fatalf("saved words for %s", s.Title)
		}
	}
	first := f.hits.Load()
	run = runAll(t, songs)
	if f.hits.Load() != first || run.Missed != 3 {
		t.Fatalf("a second press asked LRCLIB again (%d then %d)", first, f.hits.Load())
	}
}

func TestFindLyricsWritesBesideAnySongButNeverInAReadFolder(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{
		"M4A":  {ID: 1, Duration: 100, SyncedLyrics: strp("[00:01.00] x")},
		"RO":   {ID: 2, Duration: 100, SyncedLyrics: strp("[00:01.00] x")},
		"NAS":  {ID: 3, Duration: 100, SyncedLyrics: strp("[00:01.00] x")},
		"Link": {ID: 4, Duration: 100, SyncedLyrics: strp("[00:01.00] x")},
	}}
	music := lyricsRig(t, f)
	// an M4A gets a file beside it like any song (the founder, 2026-12-18): the M4A itself is never touched
	m4a := song(t, music, "X/Y/01 M4A.m4a", "M4A", 100)
	// a read-only song too: the song is never written, only the file beside it
	ro := song(t, music, "X/Y/02 RO.flac", "RO", 100)
	_ = os.Chmod(ro.Path, 0o444)
	// a folder played where it is gets nothing, ever
	nasDir := filepath.Join(t.TempDir(), "NAS")
	withLinked(t, &SidecarState{}, nasDir)
	nas := song(t, nasDir, "Z/01 NAS.flac", "NAS", 100)
	// a link could put the file outside the music folder: passed over
	target := song(t, t.TempDir(), "elsewhere.flac", "Link", 100)
	link := lyricsSong{ID: "link", Path: filepath.Join(music, "X", "Y", "03 Link.flac"), Artist: "Alvvays", Title: "Link", Album: "Blue Rev", Duration: 100}
	if err := os.Symlink(target.Path, link.Path); err != nil {
		t.Fatal(err)
	}
	m4aBefore, _ := os.ReadFile(m4a.Path)

	run := runAll(t, []lyricsSong{m4a, ro, nas, link})
	if run.Added != 2 || run.Skipped != 1 || run.Passed != 1 {
		t.Fatalf("run = %+v", run)
	}
	for _, s := range []lyricsSong{m4a, ro} {
		if lrc, _ := lyricsSidecars(s.Path); !fileExists(lrc) {
			t.Fatalf("no lyrics beside %s", s.Path)
		}
	}
	if after, _ := os.ReadFile(m4a.Path); !bytes.Equal(m4aBefore, after) {
		t.Fatal("the M4A changed")
	}
	for _, s := range []lyricsSong{nas, link, target} {
		if hasLyricsBeside(s.Path) {
			t.Fatalf("wrote beside %s", s.Path)
		}
	}
	if f.hits.Load() != 2 {
		t.Fatalf("asked LRCLIB %d times, want 2 (never for songs it could not save beside)", f.hits.Load())
	}
}

func TestFindLyricsHonorsRetryAfter(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{"A": {ID: 1, Duration: 100, PlainLyrics: strp("w")}}}
	f.limitOnce.Store(true)
	music := lyricsRig(t, f)
	start := time.Now()
	run := runAll(t, []lyricsSong{song(t, music, "X/Y/01 A.flac", "A", 100)})
	if run.Added != 1 {
		t.Fatalf("run = %+v", run)
	}
	if waited := time.Since(start); waited < time.Second {
		t.Fatalf("retried after %v, before the 1 s LRCLIB asked for", waited)
	}
}

func TestFindLyricsStopsWhenAsked(t *testing.T) {
	f := &fakeLrclib{records: map[string]lrclibRecord{}}
	music := lyricsRig(t, f)
	lyricsPause = 50 * time.Millisecond
	var songs []lyricsSong
	for i := 0; i < 40; i++ {
		songs = append(songs, song(t, music, filepath.Join("X", "Y", "song"+string(rune('a'+i%26))+string(rune('a'+i/26))+".flac"), "S"+string(rune('a'+i)), 100))
	}
	ctx, cancel := context.WithCancel(context.Background())
	lyricsUpdate(func(r *LyricsRun) { *r = LyricsRun{State: "running", Total: len(songs)} })
	go func() { time.Sleep(150 * time.Millisecond); cancel() }()
	runLyrics(ctx, songs)
	run := lyricsSnapshot()
	if run.State != "stopped" || run.Checked >= len(songs) {
		t.Fatalf("run = %+v", run)
	}
}

func TestLyricsChoice(t *testing.T) {
	cases := []struct {
		rec  *lrclibRecord
		dur  int
		want string
	}{
		{nil, 100, ""},
		{&lrclibRecord{Duration: 101.9, SyncedLyrics: strp("x")}, 100, "lrc"},
		{&lrclibRecord{Duration: 102.5, SyncedLyrics: strp("x")}, 100, ""},
		{&lrclibRecord{Duration: 100, SyncedLyrics: strp("  "), PlainLyrics: strp("p")}, 100, "txt"},
		{&lrclibRecord{Duration: 100, Instrumental: true, PlainLyrics: strp("p")}, 100, ""},
		{&lrclibRecord{Duration: 100}, 100, ""},
	}
	for i, c := range cases {
		if got, _ := lyricsChoice(c.rec, c.dur); got != c.want {
			t.Errorf("case %d: got %q want %q", i, got, c.want)
		}
	}
}
