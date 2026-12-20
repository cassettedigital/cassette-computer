// A send's commit journal (card #1548): a commit moves songs into the music folder one at a time and takes them all back
// on an error, but only while its hub keeps running. So before each folder it makes and each song it places, the commit
// writes (and flushes) a line saying so to a journal in the hub's own data folder, and the journal goes the moment the
// commit ends. A journal still there at the next start is a commit the hub stopped in the middle of (quit, crash,
// update): before the Wi-Fi gateway opens, and before anything else can land a file, the hub takes back exactly what
// that commit placed, so a send is whole or nothing across a stop too. The receiving computer was never told it landed
// (it heard no answer, then "none", and kept its own copy: errSendUnsure).
//
// Only the commit's own files go: a song still at its place with the bytes the send listed (its size and sum), or an
// empty file where it was placing one (the name claim on a drive like exFAT on a Mac, BUG-1397). Anything else at a
// listed place is the person's and stays. A journal whose music folder isn't here at that start is let go without
// taking anything back: later in that run other things may land at those places, and nothing in a music folder is
// removed on a guess (CLAUDE.md: never retroactively mutate a person's library).

package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
)

// sendJournalNote starts the name of every journal a commit writes.
const sendJournalNote = "commit-"

func sendJournalDir() string { return filepath.Join(sidecarDataDir, "send-journal") }

// journalLine is one line of a commit's journal: the music folder (the first line), a folder about to be made, a song
// about to be placed (with the bytes it will hold), or a place that turned out to hold the music folder's own file.
// Cover is a sent album cover about to be placed in a folder the commit made (send-cover.go), with its bytes.
type journalLine struct {
	Music string `json:"music,omitempty"`
	Dir   string `json:"dir,omitempty"`
	Place string `json:"place,omitempty"`
	Cover string `json:"cover,omitempty"`
	Size  int64  `json:"size,omitempty"`
	Sum   string `json:"sum,omitempty"`
	Kept  string `json:"kept,omitempty"`
}

type commitJournal struct {
	f *os.File
}

// journalSync flushes a journal line to the drive; a test can stand in for it.
var journalSync = func(f *os.File) error { return f.Sync() }

// openCommitJournal starts a commit's journal, naming the music folder it writes into.
func openCommitJournal(music string) (*commitJournal, error) {
	if sidecarDataDir == "" {
		return nil, errors.New("no place for the commit's journal")
	}
	if err := os.MkdirAll(sendJournalDir(), 0o755); err != nil {
		return nil, err
	}
	f, err := os.CreateTemp(sendJournalDir(), sendJournalNote+"*")
	if err != nil {
		return nil, err
	}
	j := &commitJournal{f: f}
	if err := j.note(journalLine{Music: filepath.Clean(music)}); err != nil {
		_ = j.drop()
		return nil, err
	}
	return j, nil
}

// note writes one line and flushes it, before the step it names.
func (j *commitJournal) note(l journalLine) error {
	b, err := json.Marshal(l)
	if err != nil {
		return err
	}
	if _, err := j.f.Write(append(b, '\n')); err != nil {
		return err
	}
	return journalSync(j.f)
}

// drop ends the journal: the commit is over, landed or taken back. An error says it is still there, so the next start
// would take the commit back.
func (j *commitJournal) drop() error {
	_ = j.f.Close()
	if err := os.Remove(j.f.Name()); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	return nil
}

// takeBackHalfLanded takes back every commit a stopped hub left half done (sweepStagingAtStart), and drops its journal.
func takeBackHalfLanded() {
	entries, err := os.ReadDir(sendJournalDir())
	if err != nil {
		return
	}
	for _, e := range entries {
		// only a journal openCommitJournal wrote
		if !e.Type().IsRegular() || !strings.HasPrefix(e.Name(), sendJournalNote) {
			continue
		}
		p := filepath.Join(sendJournalDir(), e.Name())
		removed, left := takeBackJournal(p)
		if removed > 0 || left > 0 {
			log.Printf("send: a commit the hub stopped in the middle of was taken back: %d songs removed, %d places left as they were", removed, left)
		}
		_ = os.Remove(p)
	}
}

// takeBackJournal takes back what one journal says its commit placed: removed, the commit's own songs (and empty claims)
// taken away; left, places that hold something else, or that wouldn't go.
func takeBackJournal(p string) (removed, left int) {
	f, err := os.Open(p)
	if err != nil {
		return 0, 0
	}
	defer f.Close()
	var lines []journalLine
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 64<<10), 1<<20)
	for sc.Scan() {
		var l journalLine
		// a line cut short by the stop was never followed by its step (each line is flushed before it): it stops here
		if json.Unmarshal(sc.Bytes(), &l) != nil {
			break
		}
		lines = append(lines, l)
	}
	if len(lines) == 0 || lines[0].Music == "" || !filepath.IsAbs(lines[0].Music) {
		return 0, 0
	}
	music := lines[0].Music
	if !dirHere(music) {
		log.Printf("send: a commit the hub stopped in the middle of wrote into %s, which isn't here; nothing there is taken back", music)
		return 0, 0
	}
	kept := map[string]bool{}
	for _, l := range lines {
		if l.Kept != "" {
			kept[filepath.Clean(l.Kept)] = true
		}
	}
	inside := func(at string) bool {
		at = filepath.Clean(at)
		return filepath.IsAbs(at) && at != music && pathWithin(music, at)
	}
	for i := len(lines) - 1; i >= 1; i-- {
		l := lines[i]
		switch {
		case l.Place != "":
			at := filepath.Clean(l.Place)
			rel, err := filepath.Rel(music, at)
			if kept[at] || !inside(at) || err != nil || !isLibraryAudio(at) || hiddenRel(filepath.ToSlash(rel)) {
				continue
			}
			st, err := os.Lstat(at)
			if errors.Is(err, fs.ErrNotExist) {
				continue
			}
			if err != nil || !st.Mode().IsRegular() {
				left++
				continue
			}
			// the commit's own: its empty claim, or the song it placed, still the bytes the send listed
			ours := st.Size() == 0 || (st.Size() == l.Size && fileSumHex(at) == l.Sum)
			if !ours {
				left++
				continue
			}
			if err := os.Remove(at); err != nil && !errors.Is(err, fs.ErrNotExist) {
				left++
				continue
			}
			removed++
		case l.Cover != "":
			// a sent cover goes the way a song does: only the commit's own, at a cover's name, still its bytes
			at := filepath.Clean(l.Cover)
			rel, err := filepath.Rel(music, at)
			if kept[at] || !inside(at) || err != nil || !isSendCover(filepath.ToSlash(rel)) {
				continue
			}
			st, err := os.Lstat(at)
			if errors.Is(err, fs.ErrNotExist) {
				continue
			}
			if err != nil || !st.Mode().IsRegular() {
				left++
				continue
			}
			if !(st.Size() == 0 || (st.Size() == l.Size && fileSumHex(at) == l.Sum)) {
				left++
				continue
			}
			if err := os.Remove(at); err != nil && !errors.Is(err, fs.ErrNotExist) {
				left++
			}
		case l.Dir != "":
			// a folder the commit made goes only if it is empty (the person's own things in it keep it)
			if at := filepath.Clean(l.Dir); inside(at) {
				_ = os.Remove(at)
			}
		}
	}
	return removed, left
}
