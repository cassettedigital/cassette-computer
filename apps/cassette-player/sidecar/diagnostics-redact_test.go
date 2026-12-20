package main

import (
	"os"
	"strings"
	"testing"
)

// TestRedactLogTail (BUG-781): a crash report's log keeps what helps debugging
// and loses the home folder and every secret.
func TestRedactLogTail(t *testing.T) {
	home, err := os.UserHomeDir()
	if err != nil {
		t.Skip("no home folder")
	}
	in := strings.Join([]string{
		"scan " + home + "/Music/Cassette/Bon Iver/SABLE/01.flac",
		"GET /rest/getSong?u=cassette&t=5f4dcc3b5aa765d61d8327deb882cf99&s=abc123&id=42",
		"Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
		`{"token":"tok_live_abcdefgh12345678","local_key":"0123456789abcdef"}`,
	}, "\n")
	out := string(redactLogTail([]byte(in)))

	for _, secret := range []string{home, "5f4dcc3b5aa765d61d8327deb882cf99", "abc123", "eyJhbGciOiJIUzI1NiJ9", "tok_live_abcdefgh12345678", "0123456789abcdef", "u=cassette"} {
		if strings.Contains(out, secret) {
			t.Errorf("redacted log still holds %q:\n%s", secret, out)
		}
	}
	for _, kept := range []string{"~/Music/Cassette/Bon Iver/SABLE/01.flac", "id=42", "getSong"} {
		if !strings.Contains(out, kept) {
			t.Errorf("redaction removed %q, which helps debugging:\n%s", kept, out)
		}
	}
}

// TestNavidromeExternalServicesForcedOff (BUG-781): whatever the launcher's
// environment says, Navidrome starts with its outside services off.
func TestNavidromeExternalServicesForcedOff(t *testing.T) {
	env := withoutExternalServices([]string{"ND_PORT=4533", "ND_ENABLEEXTERNALSERVICES=true", "nd_enableinsightscollector=true"})
	got := strings.Join(env, " ")
	if strings.Contains(got, "=true") {
		t.Errorf("a turned-on outside service survived: %v", env)
	}
	for _, want := range []string{"ND_PORT=4533", "ND_ENABLEEXTERNALSERVICES=false", "ND_ENABLEINSIGHTSCOLLECTOR=false"} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %s in %v", want, env)
		}
	}
}

// The navigator, 2026-12-19: a leaking line of every kind the cleaner must mask. Each secret must be gone; each
// line keeps the words around it.
var logLeaks = []struct {
	kind, line string
	secrets    []string
}{
	{"a short password", "settings: password=hunter2", []string{"hunter2"}},
	{"a password with symbols and spaces", `{"password":"p@ss w0rd!","user":"cassette"}`, []string{"p@ss", "w0rd!"}},
	{"a quoted password value", `navidrome: password="p@ss w0rd!" rejected`, []string{"p@ss", "w0rd!"}},
	{"an escaped quote in a password", `{"password":"a\"b c d","next":1}`, []string{`a\"b`, "c d"}},
	{"the Navidrome admin password", "env: NAVIDROME_ADMIN_PW=abcdefgh1234", []string{"abcdefgh1234"}},
	{"an env _PASS", "env: ND_DB_PASS=s3cr3t!", []string{"s3cr3t!"}},
	{"an env _PASSWORD", "env: SUBSONIC_PASSWORD=it is me", []string{"it is me"}},
	{"an env _SECRET", "env: ND_LASTFM_SECRET=0f0f0f", []string{"0f0f0f"}},
	{"an env _TOKEN", "env: CASSETTE_TOKEN=tok_abc", []string{"tok_abc"}},
	{"an env _KEY", "env: ND_SPOTIFY_KEY=spk123", []string{"spk123"}},
	{"the local key header", "proxy: X-Cassette-Local-Key: 0123456789abcdef", []string{"0123456789abcdef"}},
	{"the local key header in a printed map", "headers: map[X-Cassette-Local-Key:[0123456789abcdef]]", []string{"0123456789abcdef"}},
	{"Authorization: Basic", "Authorization: Basic dXNlcjpwYXNzd29yZA==", []string{"dXNlcjpwYXNzd29yZA=="}},
	{"Authorization: Bearer", "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig", []string{"eyJhbGciOiJIUzI1NiJ9", "payload.sig"}},
	{"Authorization with no scheme word", "Authorization: abc123 sent", []string{"abc123"}},
	{"Authorization in a printed map", "headers: map[Authorization:[Basic dXNlcjpwYXNz]]", []string{"dXNlcjpwYXNz"}},
	{"a bearer token outside a header", "cloud: retrying with Bearer eyJhbGci.x.y after a 401", []string{"eyJhbGci.x.y"}},
	{"a cookie", "Cookie: authjs.session-token=eyJabcdefghijk.lmn; other=1", []string{"eyJabcdefghijk"}},
	{"a sign-in inside a web address", `Get "http://admin:secretpass99@localhost:4533/rest/ping"`, []string{"admin", "secretpass99"}},
	{"Subsonic's u, t, s and p in a query", "GET /rest/getSong?u=cassette&t=5f4dcc3b5aa765d61d8327deb882cf99&s=abc123&p=enc:70617373&id=42", []string{"u=cassette", "5f4dcc3b5aa765d61d8327deb882cf99", "abc123", "enc:70617373"}},
	{"a JSON p", `{"p":"plainpassword"}`, []string{"plainpassword"}},
	{"a JSON pw as a number", `{"pw": 123456}`, []string{"123456"}},
	{"a JSON Pass in capitals", `{"Pass":"x y z"}`, []string{"x y z"}},
	{"a JSON SECRET", `{"SECRET":"sh!"}`, []string{"sh!"}},
	{"a JSON token", `{"token":"tok_live_abc"}`, []string{"tok_live_abc"}},
	{"a JSON key", `{"key":"k-1"}`, []string{"k-1"}},
	{"a JSON apiKey", `{"apiKey":"ak_123"}`, []string{"ak_123"}},
	{"a JSON local_key", `{"local_key":"0123"}`, []string{"0123"}},
	{"a single-quoted field", `{'password': 'p@ss word'}`, []string{"p@ss word"}},
	{"form fields", "body: u=cassette&p=hunter2&pass=x+y&pw=z&secret=s&key=k&apikey=a&local_key=l&v=1.16.1", []string{"hunter2", "x+y", "pw=z", "secret=s", "key=k", "apikey=a", "local_key=l"}},
	{"a Go struct print", "state: {BearerToken:eyJ.payload.sig SubsonicPassword:p@ss w0rd!}", []string{"eyJ.payload.sig", "p@ss", "w0rd!"}},
	{"password: in plain words", "login: password: p@ss w0rd", []string{"p@ss", "w0rd"}},
	{"TOKEN: in capitals", "TOKEN: tok_abc", []string{"tok_abc"}},
	{"the pairing code on the sign-in callback", "GET /callback?token=tok123&state=Zm9vYmFyYmF6cXV4", []string{"tok123", "Zm9vYmFyYmF6cXV4"}},
	{"the pairing code inside an escaped address", "open https://www.cassette.digital/auth/player?redirect_uri=http%3A%2F%2Flocalhost%3A47311%2Fcallback%3Fstate%3DZm9vYmFy&client=cassette-player&state=Zm9vYmFy", []string{"Zm9vYmFy"}},
	{"a pairing code in plain words", "pairing code: 482913", []string{"482913"}},
}

// lines that carry nothing secret and must come through the cleaner exactly as written
var logKept = []string{
	`rip: track 3 "The Secret: Part 1" landed in Music/Cassette/Bon Iver/SABLE`,
	`rip: track 4 "Whiskey: Live at the Fillmore" encoded (FLAC, 4m12s)`,
	`rip: track 5 "Key": exit status 1`,
	`rip: track 2 "Token: Alone" verified (CTDB match 42)`,
	`rip: retry pass 2/3 over 1 failed track(s): exit status 1`,
	`library: 1,204 albums in 14 folders: Music/Cassette, /Volumes/Records/Guns N' Roses/Use Your Illusion I`,
	`MBID resolver pass error (continuing with sync): context deadline exceeded`,
	`Warning: could not load state, starting fresh: EOF`,
	`detect: a disc is in the drive but couldn't be read (timeout); showing the error state`,
	`GET http://localhost:4533/rest/getSong?id=42&f=json`,
	`Signed in as a second computer: Living room Mac`,
}

func TestRedactLogTailMasksEveryKnownLeak(t *testing.T) {
	for _, c := range logLeaks {
		out := string(redactLogTail([]byte(c.line)))
		for _, secret := range c.secrets {
			if strings.Contains(out, secret) {
				t.Errorf("%s: %q survived the cleaner:\n  in:  %s\n  out: %s", c.kind, secret, c.line, out)
			}
		}
		if !strings.Contains(out, "[redacted]") {
			t.Errorf("%s: nothing was masked: %s", c.kind, out)
		}
	}
	for _, line := range logKept {
		if out := string(redactLogTail([]byte(line))); out != line {
			t.Errorf("a line with no secret changed:\n  in:  %s\n  out: %s", line, out)
		}
	}
}

// Every pattern earns its place: dropping any one lets a line in the table through.
func TestEveryRedactionPatternIsHeldByTheTable(t *testing.T) {
	all := logRedactions
	t.Cleanup(func() { logRedactions = all })
	for i, r := range all {
		logRedactions = append(append([]logRedaction{}, all[:i]...), all[i+1:]...)
		leaked := false
		for _, c := range logLeaks {
			out := string(redactLogTail([]byte(c.line)))
			for _, secret := range c.secrets {
				if strings.Contains(out, secret) {
					leaked = true
				}
			}
		}
		if !leaked {
			t.Errorf("without the %q pattern nothing in the table leaks: add the line it exists for", r.name)
		}
	}
	logRedactions = all
}
