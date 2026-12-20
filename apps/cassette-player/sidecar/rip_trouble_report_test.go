package main

import (
	"os"
	"strings"
	"sync"
	"testing"
)

// The founder, 2026-12-19: a Windows PC read a disc forever and nothing reached us. These hold that a disc step
// that goes wrong sends one report, and only one, per disc and step, and none when reporting is off.

func catchDiscTrouble(t *testing.T) func() []diagnosticsReport {
	t.Helper()
	var mu sync.Mutex
	var got []diagnosticsReport
	was := sendDiscTroubleFn
	sendDiscTroubleFn = func(r diagnosticsReport) {
		mu.Lock()
		got = append(got, r)
		mu.Unlock()
	}
	forgetDiscTrouble()
	t.Cleanup(func() {
		sendDiscTroubleFn = was
		forgetDiscTrouble()
	})
	return func() []diagnosticsReport {
		mu.Lock()
		defer mu.Unlock()
		return append([]diagnosticsReport(nil), got...)
	}
}

func TestDiscTroubleSendsOncePerDiscAndStep(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "")
	sent := catchDiscTrouble(t)

	// a drive that fails the same track read again and again
	for i := 0; i < 5; i++ {
		reportDiscTroubleWith(discStepTrackRead, "disc-A", "cd-paranoia: exit status 1", false, map[string]interface{}{"track": 3})
	}
	if n := len(sent()); n != 1 {
		t.Fatalf("a repeating failure sent %d reports, want 1", n)
	}
	reportDiscTrouble(discStepEncode, "disc-A", "flac: no space", false)   // another step, same disc
	reportDiscTrouble(discStepTrackRead, "disc-B", "exit status 1", false) // same step, another disc
	if n := len(sent()); n != 3 {
		t.Fatalf("another step or disc must report: %d", n)
	}

	r := sent()[0]
	if r.ReportType != "unhandled_error" || r.Component != "rip" || !r.AttachLogTail {
		t.Errorf("report = %+v", r)
	}
	if r.Title != "Disc: "+discStepTrackRead {
		t.Errorf("title = %q", r.Title)
	}
	if r.Context["track"] != 3 || r.Context["disc_id"] != "disc-A" || r.Context["step"] != discStepTrackRead {
		t.Errorf("context = %v", r.Context)
	}
}

func TestDiscTroubleStallIsAHang(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "")
	sent := catchDiscTrouble(t)
	reportDiscTrouble(discStepRead, "", "cd-paranoia -Q stalled after 1m0s and was stopped", true)
	got := sent()
	if len(got) != 1 || got[0].ReportType != "hang" || got[0].Context["stalled"] != true {
		t.Fatalf("a stall must file as a hang: %+v", got)
	}
	if _, ok := got[0].Context["disc_id"]; ok {
		t.Errorf("an unread disc has no id to send: %v", got[0].Context)
	}
}

func TestDiscTroubleUnreadDiscReportsAgainOnceItLeaves(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "")
	sent := catchDiscTrouble(t)
	reportDiscTrouble(discStepRead, "", "never parsed", false)
	reportDiscTrouble(discStepRead, "", "never parsed", false)
	if n := len(sent()); n != 1 {
		t.Fatalf("same unread disc sent %d", n)
	}
	reportDiscTrouble(discStepTrackRead, "disc-A", "exit status 1", false)
	forgetUnreadDiscTrouble()                                              // the disc left the drive
	reportDiscTrouble(discStepRead, "", "never parsed", false)             // the next disc in
	reportDiscTrouble(discStepTrackRead, "disc-A", "exit status 1", false) // a read disc stays reported
	if n := len(sent()); n != 3 {
		t.Fatalf("after the disc left: %d reports, want 3", n)
	}
}

func TestDiscTroubleSendsNothingWithReportingOff(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "off")
	sent := catchDiscTrouble(t)
	reportDiscTrouble(discStepRead, "", "stalled", true)
	reportDiscTroubleWith(discStepTrackRead, "disc-A", "exit status 1", false, nil)
	if n := len(sent()); n != 0 {
		t.Fatalf("CASSETTE_DIAGNOSTICS=off sent %d reports", n)
	}
}

func TestDiscTroubleTitleNamesNoSongOrFile(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "")
	sent := catchDiscTrouble(t)
	home, err := os.UserHomeDir()
	if err != nil || len(home) < 2 {
		t.Skip("no home folder to mask here")
	}
	detail := "encode: open " + home + "/Music/Cassette/Michael Kiwanuka/FUDGE/03 Song.flac: no space left"
	reportDiscTrouble(discStepEncode, "disc-A", detail, false)
	r := sent()[0]
	if strings.Contains(r.Title, "FUDGE") || strings.Contains(r.Title, "flac") || strings.Contains(r.Title, "/") {
		t.Errorf("title carries a name or path: %q", r.Title)
	}
	if strings.Contains(r.Context["detail"].(string), home) {
		t.Errorf("detail keeps the home folder: %q", r.Context["detail"])
	}
	for _, step := range []string{discStepRead, discStepMissed, discStepTrackList, discStepTrackRead, discStepEncode, discStepRipFailed, discStepCTDB} {
		if strings.ContainsAny(step, "/\\") || strings.Contains(step, "\u2014") {
			t.Errorf("step words %q", step)
		}
	}
}
