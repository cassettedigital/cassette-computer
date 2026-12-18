package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"syscall"
	"testing"
)

func journals(t *testing.T) []string {
	t.Helper()
	m, _ := filepath.Glob(filepath.Join(sendJournalDir(), sendJournalNote+"*"))
	return m
}

// Card #1548: a hub that stops mid-commit (here the commit's goroutine just ends, as a quit or crash leaves it: the
// songs already moved stay, and nothing takes them back) takes back exactly what that commit placed at its next start;
// the person's own songs in the same album stay.
func TestStoppedCommitIsTakenBackAtTheNextStart(t *testing.T) {
	music, _, _ := sendTestMain(t)
	own := filepath.Join(music, "Half", "00 theirs.flac")
	_ = os.MkdirAll(filepath.Dir(own), 0o755)
	_ = os.WriteFile(own, []byte("the person's own song"), 0o644)
	theirsSame := filepath.Join(music, "Half", "03.flac") // the music folder's own copy, the same bytes the send lists
	song := flacBytes(8)
	_ = os.WriteFile(theirsSame, song, 0o644)
	id := "1548154815481548"
	var entries []sendEntry
	for _, rel := range []string{"Half/01.flac", "Half/02.flac", "Half/CD2/04.flac", "Half/CD2/05.flac"} {
		entries = append(entries, sendEntry{Path: rel, Size: int64(len(song)), Sum: sumOf(song)})
	}
	if _, err := beginSend(id, entries); err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		if err := uploadSend(id, e.Path, bytes.NewReader(song)); err != nil {
			t.Fatal(err)
		}
	}
	// the hub stops as the fourth song is about to move: three are in, one in a folder the commit made
	commitStep = func(i int) {
		if i == 3 {
			runtime.Goexit()
		}
	}
	done := make(chan struct{})
	go func() { defer close(done); _, _ = commitSend(id) }()
	<-done
	for _, rel := range []string{"Half/01.flac", "Half/02.flac", "Half/CD2/04.flac"} {
		if !exists(filepath.Join(music, filepath.FromSlash(rel))) {
			t.Fatalf("the stand-in stop should leave %s half landed", rel)
		}
	}
	if len(journals(t)) != 1 {
		t.Fatalf("the stopped commit's journal must stay: %v", journals(t))
	}
	// the next start
	resetSendState()
	sweepStagingAtStart()
	for _, rel := range []string{"Half/01.flac", "Half/02.flac", "Half/CD2/04.flac", "Half/CD2/05.flac"} {
		if exists(filepath.Join(music, filepath.FromSlash(rel))) {
			t.Fatalf("%s must be taken back at the next start", rel)
		}
	}
	if exists(filepath.Join(music, "Half", "CD2")) {
		t.Fatal("the folder the commit made must go once it's empty")
	}
	if got, _ := os.ReadFile(own); string(got) != "the person's own song" {
		t.Fatal("the person's own song must stay")
	}
	if !exists(theirsSame) {
		t.Fatal("the music folder's own copy, though the same bytes, must stay: the commit never placed it")
	}
	if len(journals(t)) != 0 {
		t.Fatalf("the journal must go once taken back: %v", journals(t))
	}
}

// A commit that lands, and one that fails and takes back, leave no journal: nothing is taken back at the next start.
func TestFinishedCommitsLeaveNoJournal(t *testing.T) {
	music, _, link := sendTestMain(t)
	files := srcFiles(t, map[string][]byte{"Whole/01.flac": flacBytes(8), "Whole/02.flac": flacBytes(9)})
	if res, err := sendVia(link, files, nil); err != nil || res.Landed != 2 {
		t.Fatalf("%+v %v", res, err)
	}
	if len(journals(t)) != 0 {
		t.Fatal("a landed commit must drop its journal")
	}
	// a commit that fails part way (a file where a folder goes) takes back and drops its journal
	_ = os.WriteFile(filepath.Join(music, "B"), []byte("theirs"), 0o644)
	id := "1548000000000001"
	if _, err := beginSend(id, []sendEntry{{Path: "A/01.flac", Size: 16, Sum: sum16}, {Path: "B/01.flac", Size: 16, Sum: sum16}}); err != nil {
		t.Fatal(err)
	}
	_ = uploadSend(id, "A/01.flac", bytes.NewReader(flacBytes(8)))
	_ = uploadSend(id, "B/01.flac", bytes.NewReader(flacBytes(8)))
	if _, err := commitSend(id); err == nil {
		t.Fatal("the commit must fail")
	}
	if len(journals(t)) != 0 {
		t.Fatal("a failed commit must drop its journal")
	}
	sweepStagingAtStart()
	for _, f := range files {
		if !exists(filepath.Join(music, filepath.FromSlash(f.rel))) {
			t.Fatalf("a landed send must stay landed across a start: %s", f.rel)
		}
	}
}

// writeJournal writes a journal by hand, as a stopped hub leaves one.
func writeJournal(t *testing.T, raw string, lines ...journalLine) {
	t.Helper()
	_ = os.MkdirAll(sendJournalDir(), 0o755)
	var b bytes.Buffer
	for _, l := range lines {
		j, _ := json.Marshal(l)
		b.Write(append(j, '\n'))
	}
	b.WriteString(raw)
	if err := os.WriteFile(filepath.Join(sendJournalDir(), sendJournalNote+"test"), b.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
}

// The journal takes back the commit's empty name claims (BUG-1397, card #1556: exFAT on a Mac) and its own songs, and
// nothing else: a place that holds other bytes, or one the commit found the music folder's own copy at, stays. A line
// cut short by the stop is the end of the journal.
func TestJournalTakesBackOnlyWhatTheCommitPlaced(t *testing.T) {
	music, _, _ := sendTestMain(t)
	dir := filepath.Join(music, "J")
	_ = os.MkdirAll(dir, 0o755)
	song := flacBytes(8)
	claim := filepath.Join(dir, "01.flac")
	ours := filepath.Join(dir, "02.flac")
	changed := filepath.Join(dir, "03.flac")
	kept := filepath.Join(dir, "04.flac")
	notMusic := filepath.Join(dir, "cover.jpg")
	_ = os.WriteFile(claim, nil, 0o644)
	_ = os.WriteFile(ours, song, 0o644)
	_ = os.WriteFile(changed, flacBytes(9), 0o644)
	_ = os.WriteFile(kept, song, 0o644)
	_ = os.WriteFile(notMusic, nil, 0o644)
	outside := filepath.Join(t.TempDir(), "elsewhere.flac")
	_ = os.WriteFile(outside, song, 0o644)
	place := func(p string) journalLine { return journalLine{Place: p, Size: int64(len(song)), Sum: sumOf(song)} }
	writeJournal(t, `{"place":"`+filepath.ToSlash(filepath.Join(dir, "05.fl")),
		journalLine{Music: music}, place(claim), place(ours), place(changed), place(kept), journalLine{Kept: kept},
		place(notMusic), place(outside))
	_ = os.WriteFile(filepath.Join(dir, "05.flac"), song, 0o644) // named only on the line the stop cut short
	takeBackHalfLanded()
	if exists(claim) || exists(ours) {
		t.Fatal("the commit's empty claim and its own song must go")
	}
	for _, p := range []string{changed, kept, notMusic, outside, filepath.Join(dir, "05.flac")} {
		if !exists(p) {
			t.Fatalf("%s isn't the commit's to take back", p)
		}
	}
	if len(journals(t)) != 0 {
		t.Fatal("the journal must go")
	}
}

// A journal whose music folder isn't here at the start (its drive away) takes nothing back, then or later in the run:
// it is let go.
func TestJournalForAnAwayFolderTakesNothing(t *testing.T) {
	sendTestMain(t)
	away := filepath.Join(t.TempDir(), "Away")
	writeJournal(t, "", journalLine{Music: away}, journalLine{Place: filepath.Join(away, "A", "01.flac"), Size: 16, Sum: sum16})
	takeBackHalfLanded()
	if len(journals(t)) != 0 {
		t.Fatal("the journal is let go")
	}
}

// Cards #1548 and #1556: on a drive with neither hard links nor a rename that refuses (exFAT on a Mac), a hub that stops
// between claiming a song's name and renaming the song onto it leaves an empty file at the song's place. The next start
// takes the claim back with the rest of the commit, so the next send of that album lands instead of being refused.
// RR_EXFAT, a mounted exFAT volume, runs it on the real drive (realrun_test.go makes one with hdiutil).
func TestStopBetweenClaimAndRenameIsTakenBack(t *testing.T) {
	music, _, link := sendTestMain(t)
	if vol := os.Getenv("RR_EXFAT"); vol != "" {
		music = filepath.Join(vol, "Music-claim-"+filepath.Base(t.TempDir()))
		if err := os.MkdirAll(music, 0o755); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = os.RemoveAll(music) })
		sidecarMusicDir = music
	} else {
		linkFile = func(string, string) error { return &os.LinkError{Op: "link", Err: syscall.ENOTSUP} }
		renameNoReplace = func(string, string) error { return errNoReplaceUnsupported }
	}
	prevClaim := claimStep
	t.Cleanup(func() { claimStep = prevClaim })
	song := flacBytes(8)
	id := "1548155600000000"
	entries := []sendEntry{{Path: "Claim/01.flac", Size: int64(len(song)), Sum: sumOf(song)}, {Path: "Claim/02.flac", Size: int64(len(song)), Sum: sumOf(song)}}
	if _, err := beginSend(id, entries); err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		if err := uploadSend(id, e.Path, bytes.NewReader(song)); err != nil {
			t.Fatal(err)
		}
	}
	claims := 0
	claimStep = func(dst string) {
		if claims++; claims == 2 {
			runtime.Goexit() // the hub stops with 02's name claimed and the song not yet on it
		}
	}
	done := make(chan struct{})
	go func() { defer close(done); _, _ = commitSend(id) }()
	<-done
	claimStep = prevClaim
	if os.Getenv("RR_EXFAT") != "" && claims < 2 {
		t.Fatal("the exFAT drive took a hard link or a refusing rename: this isn't the claim path")
	}
	if claims < 2 {
		t.Fatal("the commit never claimed a name")
	}
	if st, err := os.Stat(filepath.Join(music, "Claim", "02.flac")); err != nil || st.Size() != 0 {
		t.Fatalf("the stop should leave an empty claim: %v", err)
	}
	// with the claim there, a send of the album is refused (card #1556), never counted as the main computer's copy
	again := srcFiles(t, map[string][]byte{"Claim/01.flac": song, "Claim/02.flac": song})
	if _, err := sendVia(link, again, nil); err == nil {
		t.Fatal("a send onto an empty claim must be refused")
	}
	// the next start takes the stopped commit back, claim and all; the send then lands whole
	resetSendState()
	sweepStagingAtStart()
	if exists(filepath.Join(music, "Claim", "02.flac")) || exists(filepath.Join(music, "Claim", "01.flac")) {
		t.Fatal("the stopped commit's claim and song must be taken back")
	}
	if res, err := sendVia(link, again, nil); err != nil || res.Landed != 2 {
		t.Fatalf("after the start the send must land whole: %+v %v", res, err)
	}
}
