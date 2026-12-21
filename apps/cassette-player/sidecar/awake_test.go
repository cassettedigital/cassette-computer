package main

import (
	"errors"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"testing"
)

// fakeInhibitor counts what the OS would be holding.
type fakeInhibitor struct {
	mu       sync.Mutex
	taken    int // holds asked of the OS
	released int
	fail     error
}

func (f *fakeInhibitor) hold(string) (func(), error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.fail != nil {
		return nil, f.fail
	}
	f.taken++
	return func() { f.mu.Lock(); f.released++; f.mu.Unlock() }, nil
}

func (f *fakeInhibitor) held() int { f.mu.Lock(); defer f.mu.Unlock(); return f.taken - f.released }

// no test ever takes a real claim with the OS, except the platform smoke test below, which swaps it back itself
func init() { awakeOS = &fakeInhibitor{} }

func withFake(t *testing.T) *fakeInhibitor {
	t.Helper()
	f := &fakeInhibitor{}
	prev := awakeOS
	awakeOS = f
	t.Cleanup(func() { releaseAllAwake(); endRip(); awakeOS = prev })
	return f
}

func TestAwakeRefCountSharesOneHold(t *testing.T) {
	f := withFake(t)
	a := holdAwake("rip")
	b := holdAwake("send")
	if f.taken != 1 || f.held() != 1 {
		t.Fatalf("two overlapping holds should take one claim, took %d", f.taken)
	}
	a()
	if f.held() != 1 {
		t.Fatal("the claim went when only one of two holds let go")
	}
	a() // twice is no worse than once
	if f.held() != 1 {
		t.Fatal("a second release of the same hold let go of the other's claim")
	}
	b()
	if f.held() != 0 {
		t.Fatal("the claim stayed after the last hold let go")
	}
	c := holdAwake("again")
	if f.taken != 2 {
		t.Fatal("a new hold after a full release should ask the OS again")
	}
	c()
}

func TestAwakeFailureNeverBlocks(t *testing.T) {
	f := withFake(t)
	f.fail = errors.New("no logind")
	rel := holdAwake("rip")
	rel() // must not panic or hang
	if f.held() != 0 {
		t.Fatal("nothing was taken, nothing should be held")
	}
}

func TestReleaseAllAwakeLetsGoOfEverything(t *testing.T) {
	f := withFake(t)
	holdAwake("a")
	holdAwake("b")
	releaseAllAwake()
	if f.held() != 0 {
		t.Fatal("hub shutdown left the claim held")
	}
}

// claimRip holds, and endRip lets go; a refused claim holds nothing.
func TestClaimRipHoldsUntilEndRip(t *testing.T) {
	f := withFake(t)
	if !claimRip() {
		t.Fatal("claim refused")
	}
	if f.held() != 1 {
		t.Fatal("a claimed rip should be holding the computer awake")
	}
	if claimRip() {
		t.Fatal("a second rip claimed while one runs")
	}
	if f.held() != 1 || f.taken != 1 {
		t.Fatalf("a refused claim must not take or drop a hold (taken %d, held %d)", f.taken, f.held())
	}
	endRip()
	if f.held() != 0 || ripActive.Load() {
		t.Fatal("endRip should let go and free the slot")
	}
	endRip() // a stray second end changes nothing
	if f.held() != 0 {
		t.Fatal("double endRip broke the count")
	}
}

// A rip that ends on any path, error included, lets go: runRipJob's first failure is a folder it can't make.
func TestRunRipJobReleasesWhenItFailsEarly(t *testing.T) {
	f := withFake(t)
	prev := sidecarDataDir
	defer func() { sidecarDataDir = prev }()
	sidecarDataDir = t.TempDir()
	runRipJob(&MatchedRelease{Album: "x", AlbumArtist: "y"}) // no tracks: ends through finalizeRip or an early return
	if f.held() != 0 || ripActive.Load() {
		t.Fatalf("a finished rip left the computer held awake (held %d)", f.held())
	}
	if f.taken < 1 {
		t.Fatal("the rip never asked to stay awake")
	}
}

// Every way out of a rip goes through endRip. A bare ripActive.Store(false) would free the slot and forget the hold.
func TestNoPathFreesTheRipSlotWithoutLettingGo(t *testing.T) {
	bare := regexp.MustCompile(`ripActive\.Store\(false\)`)
	entries, _ := os.ReadDir(".")
	for _, e := range entries {
		n := e.Name()
		if !strings.HasSuffix(n, ".go") || strings.HasSuffix(n, "_test.go") {
			continue
		}
		b, _ := os.ReadFile(n)
		lines := strings.Split(string(b), "\n")
		for i, line := range lines {
			if !bare.MatchString(line) {
				continue
			}
			// the two sanctioned spots: endRip itself, and claimRip's refusal before it holds anything
			if n == "awake.go" || (n == "rip.go" && i > 0 && strings.Contains(lines[i-1], "if folderMoveActive() {")) {
				continue
			}
			t.Errorf("%s:%d frees the rip slot without endRip(), so the hold would never let go", n, i+1)
		}
	}
	// and every claimRip has an endRip beside it in the same file
	for _, n := range []string{"rip.go", "rip_repair.go"} {
		b, _ := os.ReadFile(n)
		if strings.Count(string(b), "endRip()") == 0 {
			t.Errorf("%s claims a rip but never calls endRip", n)
		}
	}
}

// Smoke test of the real OS call: take it, see it, let go. Skips where the OS has nothing to ask (a Linux with no logind).
func TestRealInhibitorTakesAndLetsGo(t *testing.T) {
	rel, err := osSleepInhibitor{}.hold("Cassette test, ripping a CD")
	if err != nil {
		if runtime.GOOS == "linux" {
			t.Skipf("no logind here: %v", err)
		}
		t.Fatalf("the OS refused: %v", err)
	}
	if runtime.GOOS == "darwin" {
		out, _ := exec.Command("pmset", "-g", "assertions").Output()
		if !strings.Contains(string(out), "Cassette test, ripping a CD") {
			t.Errorf("pmset does not list the assertion:\n%s", out)
		}
	}
	rel()
	if runtime.GOOS == "darwin" {
		out, _ := exec.Command("pmset", "-g", "assertions").Output()
		if strings.Contains(string(out), "Cassette test, ripping a CD") {
			t.Error("pmset still lists the assertion after release")
		}
	}
}
