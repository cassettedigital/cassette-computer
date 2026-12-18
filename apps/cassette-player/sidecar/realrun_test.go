//go:build realrun

package main

// The real run of round satellite's send home (the second security read, 2026-12-13): the main computer's real send
// doors in their own process, on their own port, with their own data and music folders (one music folder on APFS, one
// on an exFAT disk image, one on a Mac OS Extended disk image), and this process as the receiving computer, sending over the pinned TLS gateway with its
// key. The main computer's hub is killed mid-commit and its drive pulled mid-commit, and each side's words and files are
// written down. Never the founder's hub: a random local port, folders under the scratch folder and one scratch disk
// image. Built and run only with -tags realrun; CI never sees it. On a Mac, from this folder:
//
//	hdiutil create -size 4g -fs ExFAT -volname SatExFAT -type SPARSE "$R/exfat-big"   # 4 GB: a main keeps 2 GB free
//	hdiutil create -size 4g -fs JHFS+ -volname SatHFS -type SPARSE "$R/hfs-big"       # Mac OS Extended
//	VOL=$(hdiutil attach -nobrowse "$R/exfat-big.sparseimage" | awk -F'\t' '/\/Volumes\//{print $NF}' | tail -1)
//	HFS=$(hdiutil attach -nobrowse "$R/hfs-big.sparseimage" | awk -F'\t' '/\/Volumes\//{print $NF}' | tail -1)
//	go test -tags realrun -c -o "$R/rr.test" . && mkdir -p "$R/out" "$R/tmp"
//	TMPDIR="$R/tmp" RR_ROLE=satellite RR_OUT="$R/out" RR_EXFAT="$VOL" RR_DMG="$R/exfat-big.sparseimage" RR_HFS="$HFS" \
//	  "$R/rr.test" -test.run '^TestRealRun$' -test.v -test.timeout 30m
//	hdiutil detach "$VOL"; hdiutil detach "$HFS"
//
// RR_PLACES (say "HFS+,exFAT") runs only those music folders, and RR_ONLY=accents only the accented album on each.
// $R is any scratch folder. TMPDIR matters: the hub's start sweeps old rip folders out of the temp folder, which a
// real hub on the same Mac uses too. The run writes report.txt, satellite.log and main.log into $R/out.

import (
	"bytes"
	"crypto/rand"
	"fmt"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"testing"
	"time"

	"golang.org/x/text/unicode/norm"
)

const (
	rrMainID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa"
	rrSatID  = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb"
	rrKey    = "real-run-send-key"
)

// TestRealRunMain is the main computer: the real send doors, until it is killed or its life ends.
func TestRealRunMain(t *testing.T) {
	if os.Getenv("RR_ROLE") != "main" {
		t.Skip("the real run's main computer, started by TestRealRun")
	}
	sidecarMusicDir, sidecarDataDir = os.Getenv("RR_MUSIC"), os.Getenv("RR_DATA")
	computerID = rrMainID
	satelliteOn.Store(false)
	receiversAsk = func() (map[string]string, error) { return map[string]string{rrSatID: rrKey}, nil }
	// what the hub does as it starts (main.go): sends and copies a stopped hub left go before the doors open, then the
	// rip folder, and the sweep timer runs (here every RR_SWEEP, so a run sees many ticks)
	sweepStagingAtStart()
	sweepStaleRipTemp()
	every, err := time.ParseDuration(os.Getenv("RR_SWEEP"))
	if err != nil || every <= 0 {
		every = sendSweepEvery
	}
	stop := startSendSweeps(every)
	defer stop()
	if at, _ := strconv.Atoi(os.Getenv("RR_STALL_AT")); at > 0 {
		pause, _ := time.ParseDuration(os.Getenv("RR_STALL_FOR"))
		commitStep = func(i int) {
			if i == at {
				fmt.Fprintf(os.Stderr, "main: song %d of the commit waits %s\n", i+1, pause)
				time.Sleep(pause)
			}
		}
	}
	nd := fakeNavidrome(t)
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { lanSendDoor(nd, w, r) }))
	srv.StartTLS()
	defer srv.Close()
	if err := os.WriteFile(os.Getenv("RR_READY"), []byte(srv.URL+"\n"+pinOf(srv)), 0o600); err != nil {
		t.Fatal(err)
	}
	life, _ := time.ParseDuration(os.Getenv("RR_LIFE"))
	time.Sleep(life)
}

type rrMain struct {
	cmd         *exec.Cmd
	link        *mainLink
	music, data string
}

// startMain starts a main computer's hub in its own process; stallAt > 0 holds that song of each commit for stallFor.
func startMain(t *testing.T, music, data string, stallAt int, stallFor time.Duration) *rrMain {
	t.Helper()
	ready := filepath.Join(t.TempDir(), "ready")
	logf, _ := os.OpenFile(filepath.Join(os.Getenv("RR_OUT"), "main.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	cmd := exec.Command(os.Args[0], "-test.run", "^TestRealRunMain$", "-test.timeout", "0")
	cmd.Env = append(os.Environ(), "RR_ROLE=main", "RR_MUSIC="+music, "RR_DATA="+data, "RR_READY="+ready,
		"RR_STALL_AT="+strconv.Itoa(stallAt), "RR_STALL_FOR="+stallFor.String(), "RR_LIFE=10m", "RR_SWEEP=2s")
	cmd.Stdout, cmd.Stderr = logf, logf
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	var b []byte
	for end := time.Now().Add(30 * time.Second); time.Now().Before(end); time.Sleep(50 * time.Millisecond) {
		if b, _ = os.ReadFile(ready); len(b) > 0 && bytes.Contains(b, []byte("\n")) {
			break
		}
	}
	parts := strings.SplitN(string(b), "\n", 2)
	if len(parts) != 2 {
		_ = cmd.Process.Kill()
		t.Fatal("the main computer never came up")
	}
	m := &rrMain{cmd: cmd, music: music, data: data,
		link: &mainLink{base: parts[0], user: "cassette", pass: "secret", client: pinnedClient(parts[1], 0), pinned: true}}
	t.Cleanup(func() { m.kill() })
	return m
}

func (m *rrMain) kill() {
	if m.cmd.ProcessState == nil {
		_ = m.cmd.Process.Kill()
		_, _ = m.cmd.Process.Wait()
	}
}

// rrQuiet watches a main computer's music folder while nobody sends: its sweeps tick and a receiving window asks
// "ready" every ten seconds. It says whether the folder's date and its top level stayed as they were.
func rrQuiet(m *rrMain, d time.Duration) string {
	top := func() string {
		entries, _ := os.ReadDir(m.music)
		var names []string
		for _, e := range entries {
			names = append(names, e.Name())
		}
		return strings.Join(names, ", ")
	}
	st, err := os.Stat(m.music)
	if err != nil {
		return "the music folder isn't there: " + err.Error()
	}
	date, names, asked, ready := st.ModTime(), top(), 0, 0
	for end := time.Now().Add(d); time.Now().Before(end); time.Sleep(10 * time.Second) {
		asked++
		if readyAt(m.link) {
			ready++
		}
	}
	st, _ = os.Stat(m.music)
	verdict := "the music folder's date stayed put"
	if !st.ModTime().Equal(date) {
		verdict = fmt.Sprintf("THE MUSIC FOLDER CHANGED: %s, then %s", date.Format(time.RFC3339Nano), st.ModTime().Format(time.RFC3339Nano))
	}
	if now := top(); now != names {
		verdict += fmt.Sprintf("; ITS TOP LEVEL CHANGED: [%s], then [%s]", names, now)
	}
	return fmt.Sprintf("%s (%s); asked ready %d times, ready %d", verdict, date.Format("15:04:05.000000000"), asked, ready)
}

// rrRip writes a ripped album into this computer's rip folder and returns what the rip knows of it.
func rrRip(t *testing.T, artist, album string, songs int) (*RipProgress, *MatchedRelease, map[string][]byte) {
	t.Helper()
	titles := make([]string, songs)
	for i := range titles {
		titles[i] = fmt.Sprintf("Song %d", i+1)
	}
	return rrRipTitled(t, artist, album, titles)
}

// rrRipTitled is rrRip with each song's title, every name composed (NFC), as a rip's names are.
func rrRipTitled(t *testing.T, artist, album string, titles []string) (*RipProgress, *MatchedRelease, map[string][]byte) {
	t.Helper()
	artist, album = norm.NFC.String(artist), norm.NFC.String(album)
	songs := len(titles)
	rel := &MatchedRelease{Album: album, AlbumArtist: artist}
	prog := &RipProgress{TrackCount: songs}
	dir := filepath.Join(sendOutRoot(), artist, album)
	_ = os.MkdirAll(dir, 0o755)
	want := map[string][]byte{}
	for i := 1; i <= songs; i++ {
		tr := RippedTrackMeta{Position: i, Title: norm.NFC.String(titles[i-1])}
		rel.Tracks = append(rel.Tracks, tr)
		prog.Tracks = append(prog.Tracks, TrackRipStatus{Position: i, State: "done"})
		data := make([]byte, 2<<20)
		_, _ = rand.Read(data)
		data = append([]byte("fLaC\x00\x00\x00\x22"), data...)
		p := landedPath(dir, rel, tr)
		if err := os.WriteFile(p, data, 0o644); err != nil {
			t.Fatal(err)
		}
		rr, _ := filepath.Rel(sendOutRoot(), p)
		want[filepath.ToSlash(rr)] = data
	}
	prog.LandedDir = dir
	return prog, rel, want
}

// rrFolder lists a folder: every file, its size, and whether it is the song sent.
func rrFolder(root string, want map[string][]byte) string {
	var lines []string
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return nil
		}
		rel, _ := filepath.Rel(root, p)
		rel = filepath.ToSlash(rel)
		got, _ := os.ReadFile(p)
		note := ""
		if w, ok := want[norm.NFC.String(rel)]; ok {
			if bytes.Equal(got, w) {
				note = " (the song, whole)"
			} else {
				note = " (NOT the song sent)"
			}
		}
		if !norm.NFC.IsNormalString(rel) {
			note += " [its name stored decomposed]"
		}
		lines = append(lines, fmt.Sprintf("    %s  %d bytes%s", rel, len(got), note))
		return nil
	})
	sort.Strings(lines)
	if len(lines) == 0 {
		return "    (empty)"
	}
	return strings.Join(lines, "\n")
}

// rrLeft counts everything under root, folders and the Mac's "._" notes too.
func rrLeft(root string) (n int) {
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err == nil && p != root {
			n++
		}
		return nil
	})
	return n
}

func rrSays(prog *RipProgress) string {
	return fmt.Sprintf("state %q, send end %q: %q", prog.State, prog.SendEnd, prog.Message)
}

// TestRealRun is the receiving computer, and the run.
func TestRealRun(t *testing.T) {
	if os.Getenv("RR_ROLE") != "satellite" {
		t.Skip("run by scratchpad/realrun/run.sh")
	}
	out := os.Getenv("RR_OUT")
	report, _ := os.Create(filepath.Join(out, "report.txt"))
	defer report.Close()
	say := func(f string, a ...any) {
		line := fmt.Sprintf(f, a...)
		fmt.Fprintln(report, line)
		t.Log(line)
	}
	sidecarDataDir = filepath.Join(out, "satellite-data")
	_ = os.MkdirAll(sidecarDataDir, 0o755)
	satelliteOn.Store(true)
	computerID = rrSatID
	satSendKey = func() string { return rrKey }
	notMainName.Store("Main")
	// the waits, shortened so the run takes minutes (the product waits 10 minutes for a commit, 2 for its outcome)
	sendCommitWait, sendOutcomeWait, sendOutcomeStep = time.Minute, 20*time.Second, time.Second

	type place struct{ kind, music, data string }
	places := []place{
		{"APFS", filepath.Join(out, "apfs", "Music"), filepath.Join(out, "main-data-apfs")},
		{"exFAT", filepath.Join(os.Getenv("RR_EXFAT"), "Music"), filepath.Join(out, "main-data-exfat")},
	}
	if hfs := os.Getenv("RR_HFS"); hfs != "" {
		places = append(places, place{"HFS+", filepath.Join(hfs, "Music"), filepath.Join(out, "main-data-hfs")})
	}
	if only := os.Getenv("RR_PLACES"); only != "" {
		var keep []place
		for _, pl := range places {
			if strings.Contains(","+only+",", ","+pl.kind+",") {
				keep = append(keep, pl)
			}
		}
		places = keep
	}
	// 2c. an accented album (accents in the artist's, the album's and the songs' names), composed as a rip's are
	accents := func(pl place, m *rrMain) {
		prog, rel, want := rrRipTitled(t, "Sigur Rós", "Ágætis byrjun "+pl.kind, []string{"Svefn-g-englar", "Starálfur", "Ný batterí"})
		finalizeSentRip(prog, rel)
		say("2c. An accented album (Sigur Rós, Ágætis byrjun). The receiving computer says %s; its rip kept: %v", rrSays(prog), exists(sendOutRoot()))
		say("   The main computer's music folder (the accented album's songs marked):\n%s", rrFolder(pl.music, want))
		staging := sendStagingRootFor(pl.music, pl.data)
		say("   Left where its sends wait (%s), folders and the Mac's notes too: %d", staging, rrLeft(staging))
	}
	for _, pl := range places {
		_ = os.MkdirAll(pl.music, 0o755)
		_ = os.MkdirAll(pl.data, 0o755)
		say("\n=== The main computer's music folder on %s (%s)", pl.kind, pl.music)
		m := startMain(t, pl.music, pl.data, 0, 0)
		sendRipHome = func(root string) (sendResult, error) { return sendVia(m.link, treeFiles(root), nil) }
		if os.Getenv("RR_ONLY") == "accents" {
			accents(pl, m)
			m.kill()
			_ = os.RemoveAll(sendOutRoot())
			continue
		}

		// 1. a rip goes home whole
		prog, rel, want := rrRip(t, "Alvvays", "Blue Rev "+pl.kind, 3)
		finalizeSentRip(prog, rel)
		say("1. A rip goes home. The receiving computer says %s; its rip kept: %v", rrSays(prog), exists(sendOutRoot()))
		say("   The main computer's music folder:\n%s", rrFolder(pl.music, want))

		// 2. the same rip again: the main computer has every song
		prog, rel, _ = rrRip(t, "Alvvays", "Blue Rev "+pl.kind, 3)
		for rp, b := range want {
			_ = os.WriteFile(filepath.Join(sendOutRoot(), filepath.FromSlash(rp)), b, 0o644)
		}
		finalizeSentRip(prog, rel)
		say("2. The same rip again. The receiving computer says %s; its rip kept: %v", rrSays(prog), exists(sendOutRoot()))

		// 2b. a quiet main computer: its sweep ticks every 2 seconds and a receiving window asks "ready" every 10, for
		// longer than the minute the old choice of where sends wait lasted. Its music folder's date must stay put.
		say("2b. Quiet for 70 seconds: %s", rrQuiet(m, 70*time.Second))
		accents(pl, m)

		// 3. the main computer's hub is killed mid-commit, after its first song moved in
		m.kill()
		m = startMain(t, pl.music, pl.data, 1, 30*time.Second)
		sendRipHome = func(root string) (sendResult, error) { return sendVia(m.link, treeFiles(root), nil) }
		// an accented album, so a send of one that stopped is cleared at the next start (on exFAT it couldn't be before)
		prog, rel, want = rrRipTitled(t, "Sigur Rós", "Takk "+pl.kind, []string{"Glósóli", "Hoppípolla", "Sæglópur"})
		first := filepath.Join(pl.music, filepath.FromSlash(sortedKeys(want)[0]))
		done := make(chan struct{})
		go func() { finalizeSentRip(prog, rel); close(done) }()
		if !rrUntil(30*time.Second, func() bool { return exists(first) }) {
			say("3. (the first song never moved in; the kill didn't happen mid-commit)")
		}
		m.kill()
		say("3. The main computer's hub killed mid-commit, its first song in")
		<-done
		say("   The receiving computer says %s; its rip kept: %v", rrSays(prog), exists(sendOutRoot()))
		say("   The main computer's music folder:\n%s", rrFolder(pl.music, want))
		staging := sendStagingRootFor(pl.music, pl.data)
		say("   Where its sends wait (%s):\n%s", staging, rrFolder(staging, nil))

		// 4. its hub starts again; the receiving computer sends the rip it kept
		m = startMain(t, pl.music, pl.data, 0, 0)
		sendRipHome = func(root string) (sendResult, error) { return sendVia(m.link, treeFiles(root), nil) }
		say("4. Its hub starts again. Where its sends wait:\n%s", rrFolder(staging, nil))
		say("   Left there, folders and the Mac's notes too: %d", rrLeft(staging))
		if exists(sendOutRoot()) {
			prog2 := &RipProgress{TrackCount: prog.TrackCount, LandedDir: prog.LandedDir}
			for range prog.Tracks {
				prog2.Tracks = append(prog2.Tracks, TrackRipStatus{State: "done"})
			}
			finalizeSentRip(prog2, rel)
			say("   The kept rip sent again: %s; its rip kept: %v", rrSays(prog2), exists(sendOutRoot()))
			say("   The main computer's music folder:\n%s", rrFolder(pl.music, want))
		}

		if pl.kind == "exFAT" {
			// 5. the drive pulled mid-commit, after the first song moved in
			m.kill()
			m = startMain(t, pl.music, pl.data, 1, 8*time.Second)
			sendRipHome = func(root string) (sendResult, error) { return sendVia(m.link, treeFiles(root), nil) }
			prog, rel, want = rrRip(t, "Big Thief", "Dragon "+pl.kind, 3)
			first = filepath.Join(pl.music, filepath.FromSlash(sortedKeys(want)[0]))
			done = make(chan struct{})
			go func() { finalizeSentRip(prog, rel); close(done) }()
			rrUntil(30*time.Second, func() bool { return exists(first) })
			pull := exec.Command("hdiutil", "detach", "-force", os.Getenv("RR_EXFAT"))
			b, err := pull.CombinedOutput()
			say("5. The exFAT drive pulled mid-commit, its first song in: %s %v", strings.TrimSpace(string(b)), err)
			<-done
			say("   The receiving computer says %s; its rip kept: %v", rrSays(prog), exists(sendOutRoot()))
			att := exec.Command("hdiutil", "attach", "-nobrowse", os.Getenv("RR_DMG"))
			b, err = att.CombinedOutput()
			say("   The drive back: %v", err)
			_ = b
			say("   The main computer's music folder once the drive is back:\n%s", rrFolder(pl.music, want))
			say("   Where its sends wait:\n%s", rrFolder(staging, nil))
		}
		m.kill()
		_ = os.RemoveAll(sendOutRoot())
	}

	if os.Getenv("RR_ONLY") != "" || os.Getenv("RR_PLACES") != "" {
		return
	}
	// 6. the other way: a drop from a folder on the exFAT drive goes to a main computer on APFS
	say("\n=== A drop from the exFAT drive to a main computer on APFS")
	src := filepath.Join(os.Getenv("RR_EXFAT"), "Drop", "Big Thief", "Capacity")
	_ = os.MkdirAll(src, 0o755)
	want := map[string][]byte{}
	for i := 1; i <= 3; i++ {
		data := make([]byte, 1<<20)
		_, _ = rand.Read(data)
		data = append([]byte("fLaC\x00\x00\x00\x22"), data...)
		name := fmt.Sprintf("%02d - Song %d.flac", i, i)
		_ = os.WriteFile(filepath.Join(src, name), data, 0o644)
		want["Capacity/"+name] = data
	}
	_ = os.WriteFile(filepath.Join(src, "._01 - Song 1.flac"), []byte("Mac's own note about the file"), 0o644)
	say("   The folder dropped:\n%s", rrFolder(src, nil))
	music := filepath.Join(out, "apfs", "Music")
	m := startMain(t, music, filepath.Join(out, "main-data-apfs"), 0, 0)
	files, err := sendFilesFor([]string{src})
	if err != nil {
		say("   The drop couldn't be read: %v", err)
	}
	res, err := sendVia(m.link, files, nil)
	say("6. The drop: %d files read (the ._ note left out: %v); landed %d, already %d, kept %d, error %v", len(files), !rrHas(files, "._"), res.Landed, res.Already, res.Kept, err)
	say("   The main computer's music folder:\n%s", rrFolder(music, want))
	m.kill()
}

func rrHas(files []sendFile, part string) bool {
	for _, f := range files {
		if strings.Contains(f.rel, part) {
			return true
		}
	}
	return false
}

func rrUntil(d time.Duration, cond func() bool) bool {
	for end := time.Now().Add(d); time.Now().Before(end); time.Sleep(20 * time.Millisecond) {
		if cond() {
			return true
		}
	}
	return cond()
}

func sortedKeys(m map[string][]byte) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

// sendStagingRootFor is where the main computer with these folders keeps its sends.
func sendStagingRootFor(music, data string) string {
	pm, pd := sidecarMusicDir, sidecarDataDir
	sidecarMusicDir, sidecarDataDir = music, data
	defer func() { sidecarMusicDir, sidecarDataDir = pm, pd }()
	forgetStagingChoice()
	return sendStagingRoot()
}
