// rip_trouble_report.go - a disc step that stalls or fails tells us, once (the founder, 2026-12-19).
//
// The founder's Windows PC read a disc forever (BUG-1551) and nothing reached us: the hub's automatic reports
// went out only for a panic or a music server that wouldn't start, so a stuck or failed rip was invisible unless
// the person wrote in, and their note carried no log. Now each disc step that stalls or fails sends one short
// report, under the same opt-out as every automatic report (CASSETTE_DIAGNOSTICS=off stops it; a person who turned
// diagnostics off in their account never sends one, sendReport): which step, the helper's own words, the
// platform, the app's version and the system's (every report carries those, hub-system.go), and the hub's recent
// log, which goes only when the hub read the person's switch as on (fails closed, LogNeedsConsent).
//
// Once per disc per step for the life of the hub: a drive that fails the same read every few seconds sends one
// report, not a storm. A disc whose id was never read is "an unread disc" until it leaves the drive
// (forgetUnreadDiscTrouble), so the next disc put in can report again.
//
// The title never names a song, an album or a file: it says only which step went wrong. The helper's words go in
// the report's context, where a path can carry a folder's name, so the report says it holds personal data, as the
// log does.

package main

import (
	"fmt"
	"runtime"
	"strings"
	"sync"
)

// The disc steps a report names. Each is a short plain phrase, the report's title after "Disc: ".
const (
	discStepRead      = "the disc couldn't be read"           // seated, but the track list never came (stalled or unparsed)
	discStepMissed    = "the read missed a disc in the drive" // the drive says a disc is in, the read found none
	discStepTrackList = "the track list didn't make sense"    // a track list came back but gave no disc id
	discStepTrackRead = "a track couldn't be read"            // a track failed both cd-paranoia and the fallback
	discStepEncode    = "a track couldn't be saved"           // read fine, but encoding, tagging or landing it failed
	discStepRipFailed = "a rip saved no tracks"               // the whole rip ended with nothing saved
	// discStepCTDB is for the CD check's lookup or share failing. That code isn't on main yet (it lives on
	// claude/ctdb-ship and the 0.5.62 test builds); when it lands, its lookup and submit errors call
	// reportDiscTrouble(discStepCTDB, discID, err.Error(), false), and nothing else here changes.
	discStepCTDB = "the CD check couldn't reach CTDB"
)

// unreadDisc stands in for a disc id the hub never read.
const unreadDisc = "unread"

var (
	discTroubleMu   sync.Mutex
	discTroubleSent = map[string]bool{}
	// sendDiscTroubleFn sends one trouble report. Tests swap it; it runs off the rip's own goroutine.
	sendDiscTroubleFn = func(r diagnosticsReport) { go sendReport(r) }
)

// reportDiscTrouble sends one report for a disc step that went wrong, unless this disc already sent one for this
// step, or reporting is off. discID is the disc's id when the hub read one ("" for a disc it couldn't read);
// detail is the helper's or the step's own words; stalled says a helper ran past its limit and was stopped
// (rip_helper_limit.go), which the report files as a hang rather than an error.
func reportDiscTrouble(step, discID, detail string, stalled bool) {
	reportDiscTroubleWith(step, discID, detail, stalled, nil)
}

// reportDiscTroubleWith is reportDiscTrouble with extra facts for the report's context (a track's position, how
// many tracks failed). Never a name.
func reportDiscTroubleWith(step, discID, detail string, stalled bool, extra map[string]interface{}) {
	if !diagnosticsEnabled() {
		return
	}
	disc := strings.TrimSpace(discID)
	if disc == "" {
		disc = unreadDisc
	}
	key := step + "|" + disc
	discTroubleMu.Lock()
	if discTroubleSent[key] {
		discTroubleMu.Unlock()
		return
	}
	discTroubleSent[key] = true
	discTroubleMu.Unlock()

	ctx := map[string]interface{}{
		"step":     step,
		"platform": runtime.GOOS,
		"stalled":  stalled,
	}
	if disc != unreadDisc {
		ctx["disc_id"] = disc
	}
	if d := strings.TrimSpace(detail); d != "" {
		if len(d) > 600 {
			d = d[:600]
		}
		ctx["detail"] = string(redactLogTail([]byte(d)))
	}
	for k, v := range extra {
		ctx[k] = v
	}
	reportType := "unhandled_error"
	if stalled {
		reportType = "hang"
	}
	sendDiscTroubleFn(diagnosticsReport{
		ReportType:    reportType,
		Component:     "rip",
		Severity:      "error",
		Title:         "Disc: " + step,
		Fingerprint:   fmt.Sprintf("rip:%s:%s", runtime.GOOS, step),
		Context:       ctx,
		AttachLogTail: true,
		// the log tail only on a known yes from the person's switch (fails closed); the report itself goes as every
		// automatic report does
		LogNeedsConsent: true,
	})
}

// forgetUnreadDiscTrouble lets the next disc put in report again: an unread disc has no id to tell it from the
// last one, so the disc leaving the drive closes its reports.
func forgetUnreadDiscTrouble() {
	discTroubleMu.Lock()
	for k := range discTroubleSent {
		if strings.HasSuffix(k, "|"+unreadDisc) {
			delete(discTroubleSent, k)
		}
	}
	discTroubleMu.Unlock()
}

// forgetDiscTrouble clears every disc's reports. Tests only.
func forgetDiscTrouble() {
	discTroubleMu.Lock()
	discTroubleSent = map[string]bool{}
	discTroubleMu.Unlock()
}
