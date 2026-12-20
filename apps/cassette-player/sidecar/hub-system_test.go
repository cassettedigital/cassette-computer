package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// The navigator, 2026-12-19: a Windows computer's note reached us with no app version and no Windows version.
// These hold the three names every report and check-in carries, on each platform's reading.

func TestWindowsVersionFrom(t *testing.T) {
	cases := []struct {
		build   string
		ubr     uint64
		display string
		want    string
	}{
		{"22631", 4602, "23H2", "11 23H2 (build 22631.4602)"},
		{"26100", 0, "24H2", "11 24H2 (build 26100)"},
		{"19045", 5247, "22H2", "10 22H2 (build 19045.5247)"},
		{"19045", 0, "", "10 (build 19045)"},
		{"", 4602, "23H2", ""},
		{"not a build", 0, "", ""},
	}
	for _, c := range cases {
		if got := windowsVersionFrom(c.build, c.ubr, c.display); got != c.want {
			t.Errorf("windowsVersionFrom(%q, %d, %q) = %q, want %q", c.build, c.ubr, c.display, got, c.want)
		}
	}
}

func TestLinuxVersionFrom(t *testing.T) {
	fedora := "NAME=\"Fedora Linux\"\nVERSION=\"43 (Workstation Edition)\"\nID=fedora\nVERSION_ID=43\nPRETTY_NAME=\"Fedora Linux 43 (Workstation Edition)\"\n"
	if got := linuxVersionFrom(fedora); got != "Fedora Linux 43 (Workstation Edition)" {
		t.Errorf("fedora: %q", got)
	}
	noPretty := "# a comment\nNAME='Ubuntu'\nVERSION_ID=\"24.04\"\n"
	if got := linuxVersionFrom(noPretty); got != "Ubuntu 24.04" {
		t.Errorf("no PRETTY_NAME: %q", got)
	}
	if got := linuxVersionFrom(""); got != "" {
		t.Errorf("empty: %q", got)
	}
}

func TestMacOSVersionFrom(t *testing.T) {
	if got := macOSVersionFrom("15.4\n"); got != "15.4" {
		t.Errorf("got %q", got)
	}
}

func TestCleanSystemName(t *testing.T) {
	if got := cleanSystemName("  Fedora\tLinux\n43 "); got != "Fedora Linux 43" {
		t.Errorf("got %q", got)
	}
	if got := cleanSystemName(strings.Repeat("x", 200)); len(got) != 80 {
		t.Errorf("not capped: %d", len(got))
	}
}

// stubOSVersion swaps the platform reader for the test and forgets any kept answer either side.
func stubOSVersion(t *testing.T, read func() string) {
	t.Helper()
	was := readHubOSVersion
	readHubOSVersion = read
	forgetHubOSVersion()
	t.Cleanup(func() {
		readHubOSVersion = was
		forgetHubOSVersion()
	})
}

func TestHubOSVersionIsReadOnceAndKept(t *testing.T) {
	var mu sync.Mutex
	reads := 0
	stubOSVersion(t, func() string {
		mu.Lock()
		reads++
		mu.Unlock()
		return " 11 23H2 (build 22631.4602) "
	})
	for i := 0; i < 3; i++ {
		if got := hubOSVersion(); got != "11 23H2 (build 22631.4602)" {
			t.Fatalf("got %q", got)
		}
	}
	if reads != 1 {
		t.Errorf("read %d times, want once", reads)
	}
}

func TestHubOSVersionNeverWaitsPastItsLimit(t *testing.T) {
	was := osVersionReadLimit
	osVersionReadLimit = 50 * time.Millisecond
	t.Cleanup(func() { osVersionReadLimit = was })
	release := make(chan struct{})
	stubOSVersion(t, func() string { <-release; return "15.4" })
	start := time.Now()
	if got := hubOSVersion(); got != "" {
		t.Errorf("a read past its limit answered %q, want empty", got)
	}
	if time.Since(start) > time.Second {
		t.Errorf("waited %s past a 50ms limit", time.Since(start))
	}
	close(release)
	// the slow read lands later and is kept for the next caller
	deadline := time.Now().Add(2 * time.Second)
	for hubOSVersion() != "15.4" {
		if time.Now().After(deadline) {
			t.Fatal("the late read was never kept")
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestHubAppVersionPrefersTheShellsVersion(t *testing.T) {
	t.Setenv("CASSETTE_APP_VERSION", "0.5.63")
	if got := hubAppVersion(); got != "0.5.63" {
		t.Errorf("got %q", got)
	}
	t.Setenv("CASSETTE_APP_VERSION", "")
	if got := hubAppVersion(); got != buildVersion {
		t.Errorf("no shell version: got %q, want the build stamp %q", got, buildVersion)
	}
}

// reportCatcher stands up a cloud that keeps every report posted to it. Its account answer (/api/sync/account) is
// a 404, so the person's diagnostics switch can't be read; consentCloud answers it.
func reportCatcher(t *testing.T) (bodies func() []map[string]interface{}) {
	return consentCloud(t, "")
}

// consentCloud is reportCatcher with an account answer: account is the JSON /api/sync/account answers ("" for a 404).
func consentCloud(t *testing.T, account string) (bodies func() []map[string]interface{}) {
	t.Helper()
	var mu sync.Mutex
	var got []map[string]interface{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/sync/account" && account != "" {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(account))
			return
		}
		if r.URL.Path != diagnosticsEndpoint {
			http.NotFound(w, r)
			return
		}
		var b map[string]interface{}
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &b)
		mu.Lock()
		got = append(got, b)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"r1"}`))
	}))
	was := cassetteBase
	cassetteBase = srv.URL
	t.Cleanup(func() {
		cassetteBase = was
		srv.Close()
	})
	return func() []map[string]interface{} {
		mu.Lock()
		defer mu.Unlock()
		return append([]map[string]interface{}(nil), got...)
	}
}

// withHubLog points the hub's data folder at a temp one holding a sidecar.log.
func withHubLog(t *testing.T, log string) {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "sidecar.log"), []byte(log), 0o644); err != nil {
		t.Fatal(err)
	}
	was, wasState := sidecarDataDir, liveState
	sidecarDataDir, liveState = dir, nil
	t.Cleanup(func() { sidecarDataDir, liveState = was, wasState })
}

func stubNoteLog(t *testing.T, allowed bool) {
	t.Helper()
	was := noteLogAllowed
	noteLogAllowed = func(string) bool { return allowed }
	t.Cleanup(func() { noteLogAllowed = was })
}

func postNote(t *testing.T, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	handleDiagnosticsFeedback(rec, httptest.NewRequest(http.MethodPost, "/api/diagnostics/feedback", strings.NewReader(body)))
	return rec
}

func TestFeedbackNoteCarriesTheLogVersionAndSystem(t *testing.T) {
	for _, plat := range []struct{ name, version string }{
		{"windows", "11 23H2 (build 22631.4602)"},
		{"linux", "Fedora Linux 43 (Workstation Edition)"},
		{"macos", "15.4"},
	} {
		t.Run(plat.name, func(t *testing.T) {
			t.Setenv("CASSETTE_DIAGNOSTICS", "")
			t.Setenv("CASSETTE_APP_VERSION", "0.5.63")
			stubOSVersion(t, func() string { return plat.version })
			stubNoteLog(t, true)
			withHubLog(t, "rip: track 3 read fine\nauthorization: Bearer abc.def.ghi\n")
			bodies := reportCatcher(t)

			if rec := postNote(t, `{"message":"the disc read forever","surface":"desktop-window"}`); rec.Code != http.StatusOK {
				t.Fatalf("note answered %d", rec.Code)
			}
			b := sentAs(t, bodies(), "user_feedback")
			if b["report_type"] != "user_feedback" || b["app_version"] != "0.5.63" || b["app_build"] != buildVersion {
				t.Errorf("type/version: %v %v %v", b["report_type"], b["app_version"], b["app_build"])
			}
			if b["os_version"] != plat.version {
				t.Errorf("os_version = %v, want %q", b["os_version"], plat.version)
			}
			if ctx, _ := b["context"].(map[string]interface{}); ctx["surface"] != "desktop-window" {
				t.Errorf("surface = %v", ctx["surface"])
			}
			att, _ := b["attachments"].([]interface{})
			if len(att) != 1 || att[0].(map[string]interface{})["slot"] != "rolling_trace" {
				t.Fatalf("no log attached: %v", b["attachments"])
			}
			if c, _ := b["consent"].(map[string]interface{}); c["contains_pii"] != true || c["user_consented"] != true {
				t.Errorf("consent = %v (a log holds song and folder names: contains_pii, BUG-781)", c)
			}
		})
	}
}

func TestFeedbackNoteSendsWithoutTheLogWhenDiagnosticsAreOff(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "")
	stubOSVersion(t, func() string { return "15.4" })
	stubNoteLog(t, false) // the person turned diagnostics off in their account
	withHubLog(t, "rip: a line\n")
	bodies := reportCatcher(t)
	postNote(t, `{"message":"hello"}`)
	note := sentAs(t, bodies(), "user_feedback") // the note itself must still send
	if att, _ := note["attachments"].([]interface{}); len(att) != 0 {
		t.Errorf("a log went with the note of a person who turned diagnostics off: %v", att)
	}
	if ctx, _ := note["context"].(map[string]interface{}); ctx["surface"] != "menu-bar-agent" {
		t.Errorf("a note with no surface is the menu-bar agent's: %v", ctx["surface"])
	}
}

func TestNoteExtrasForTheWindow(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "")
	t.Setenv("CASSETTE_APP_VERSION", "0.5.63")
	stubOSVersion(t, func() string { return "11 23H2 (build 22631.4602)" })
	withHubLog(t, "disc: a line\ntoken=abcdefghijklmnop\n")

	read := func(query ...string) noteExtras {
		rec := httptest.NewRecorder()
		handleNoteExtras(rec, httptest.NewRequest(http.MethodGet, "/api/diagnostics/note-extras"+strings.Join(query, ""), nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("answered %d", rec.Code)
		}
		var x noteExtras
		if err := json.Unmarshal(rec.Body.Bytes(), &x); err != nil {
			t.Fatal(err)
		}
		return x
	}

	stubNoteLog(t, true)
	x := read()
	if x.AppVersion != "0.5.63" || x.OSName != hubOSName() || x.OSVersion != "11 23H2 (build 22631.4602)" {
		t.Errorf("extras = %+v", x)
	}
	if !strings.Contains(x.Log, "disc: a line") || strings.Contains(x.Log, "abcdefghijklmnop") {
		t.Errorf("log not carried, or carried unredacted: %q", x.Log)
	}
	if !x.LogAllowed {
		t.Error("the switch is on, but the box isn't told so")
	}
	// the box asks without the log when it opens, to choose its line
	if x := read("?log=0"); !x.LogAllowed || x.Log != "" {
		t.Errorf("?log=0 must answer the switch alone: %+v", x)
	}

	stubNoteLog(t, false)
	if x := read(); x.Log != "" || x.LogAllowed {
		t.Errorf("log lent, or the box told the switch is on, with diagnostics off: %+v", x)
	}

	t.Setenv("CASSETTE_DIAGNOSTICS", "off")
	stubNoteLog(t, true)
	if x := read(); x.Log != "" || x.LogAllowed {
		t.Errorf("log lent, or the box told the switch is on, with CASSETTE_DIAGNOSTICS=off: %+v", x)
	}
}

// withHubToken signs the hub in for the test, so a report reads the person's switch.
func withHubToken(t *testing.T) {
	t.Helper()
	was := liveState
	liveState = &SidecarState{BearerToken: "test-token", InstallID: "test-install"}
	t.Cleanup(func() { liveState = was })
}

// sentAs finds the one report of a type among those the test cloud kept (a stray report from elsewhere is ignored).
func sentAs(t *testing.T, got []map[string]interface{}, reportType string) map[string]interface{} {
	t.Helper()
	var found []map[string]interface{}
	for _, b := range got {
		if b["report_type"] == reportType {
			found = append(found, b)
		}
	}
	if len(found) != 1 {
		t.Fatalf("%d %s reports sent, want 1", len(found), reportType)
	}
	return found[0]
}

func attachedLog(b map[string]interface{}) bool {
	att, _ := b["attachments"].([]interface{})
	for _, a := range att {
		if m, _ := a.(map[string]interface{}); m["slot"] == "rolling_trace" {
			return true
		}
	}
	return false
}

// The navigator, 2026-12-19: a log goes with a note or a disc report only on a known yes from the person's switch.
// An unknown switch (no sign-in, a failed read, an answer without it) sends no log; a crash report keeps its log.
func TestUnknownConsentAttachesNoLog(t *testing.T) {
	crash := diagnosticsReport{ReportType: "crash", Severity: "fatal", Title: "panic", AttachLogTail: true}
	disc := diagnosticsReport{ReportType: "hang", Component: "rip", Title: "Disc: " + discStepRead, AttachLogTail: true, LogNeedsConsent: true}
	for _, c := range []struct {
		name, account string
		signedIn      bool
	}{
		{"a failed read", "", true},
		{"an answer without the switch", `{"ok":true}`, true},
		{"an answer that isn't JSON", `not json`, true},
		{"no sign-in", `{"diagnosticsConsent":true}`, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			t.Setenv("CASSETTE_DIAGNOSTICS", "")
			stubOSVersion(t, func() string { return "15.4" })
			withHubLog(t, "rip: a line\n")
			if c.signedIn {
				withHubToken(t)
			}
			bodies := consentCloud(t, c.account)

			postNote(t, `{"message":"the disc read forever"}`)
			sendReport(disc)
			sendReport(crash)
			got := bodies()
			if attachedLog(sentAs(t, got, "user_feedback")) {
				t.Error("an unknown switch sent the hub's log with a note")
			}
			if attachedLog(sentAs(t, got, "hang")) {
				t.Error("an unknown switch sent the hub's log with a disc report")
			}
			if !attachedLog(sentAs(t, got, "crash")) {
				t.Error("a crash report lost its log (it keeps today's behaviour)")
			}
		})
	}
}

func TestKnownConsentDecidesTheLog(t *testing.T) {
	disc := diagnosticsReport{ReportType: "unhandled_error", Component: "rip", Title: "Disc: " + discStepTrackRead, AttachLogTail: true, LogNeedsConsent: true}
	t.Run("on", func(t *testing.T) {
		t.Setenv("CASSETTE_DIAGNOSTICS", "")
		stubOSVersion(t, func() string { return "15.4" })
		withHubLog(t, "rip: a line\n")
		withHubToken(t)
		bodies := consentCloud(t, `{"diagnosticsConsent":true}`)
		postNote(t, `{"message":"hello"}`)
		sendReport(disc)
		got := bodies()
		if !attachedLog(sentAs(t, got, "user_feedback")) || !attachedLog(sentAs(t, got, "unhandled_error")) {
			t.Fatal("a known yes must send the log with both")
		}
	})
	t.Run("off", func(t *testing.T) {
		t.Setenv("CASSETTE_DIAGNOSTICS", "")
		stubOSVersion(t, func() string { return "15.4" })
		withHubLog(t, "rip: a line\n")
		withHubToken(t)
		bodies := consentCloud(t, `{"diagnosticsConsent":false}`)
		postNote(t, `{"message":"hello"}`)
		sendReport(disc)
		got := bodies()
		if attachedLog(sentAs(t, got, "user_feedback")) {
			t.Error("a known no sent the log with the note")
		}
		for _, b := range got {
			if b["component"] == "rip" {
				t.Error("a known no sent a disc report")
			}
		}
	})
}

func TestNoteExtrasLendNoLogOnAnUnknownSwitch(t *testing.T) {
	t.Setenv("CASSETTE_DIAGNOSTICS", "")
	stubOSVersion(t, func() string { return "15.4" })
	withHubLog(t, "disc: a line\n")
	withHubToken(t)
	reportCatcher(t) // the account answer is a 404
	rec := httptest.NewRecorder()
	handleNoteExtras(rec, httptest.NewRequest(http.MethodGet, "/api/diagnostics/note-extras", nil))
	var x noteExtras
	if err := json.Unmarshal(rec.Body.Bytes(), &x); err != nil {
		t.Fatal(err)
	}
	if x.Log != "" || x.LogAllowed {
		t.Errorf("the window was lent the log, or told the switch is on, on an unknown switch: %+v", x)
	}
	if x.AppVersion == "" || x.OSVersion != "15.4" {
		t.Errorf("the names still go: %+v", x)
	}
}
