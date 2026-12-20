// Sending music home (round satellite, part 2; the founder, 2026-12-13): a computer that receives the account's music
// takes a dropped folder or a ripped CD by sending a copy to the main computer over the home Wi-Fi, and the music then
// comes back to it the ordinary way, as a copy. The founder's rule: "We should ONLY offer to send when we're confident
// we can do it. Anything else absorbs too much risk. It's a nice-to-have, not a must have." So:
//
//   - The window offers to send only when the main computer has just said it will take this computer's music (the
//     ready door below, asked in the background and kept a minute: satCanSend). Otherwise it says the plain true thing
//     and offers nothing.
//   - Nothing is ever held to send later. A send lands whole or not at all; one cut short keeps nothing on the main
//     computer, and the receiving computer keeps nothing of a drop (a rip's temporary copy goes once the main computer
//     has answered, either way).
//   - The person's own files are only ever read. A drop is a copy; nothing on this computer is moved or changed.
//
// The main computer's side is doors on its Wi-Fi gateway (lan-tls.go), beside the phones' rescan door and guarded more
// (the security read of 2026-12-13): encrypted only; a sign-in to its music server; and the sender's own send key, made
// by the cloud for that one computer (apps/cassette lib/player-send-key.ts) and handed to the main computer with its
// list of receivers (POST /api/player/computer action "receivers", to the main computer's own sign-in only). A phone
// never holds one.
//
//   GET  /api/send/ready                         "I'll take your music"
//   POST /api/send/begin?batch=<id>              the whole send, listed: {files: [{path, size}]}. The main computer checks
//                                                the counts, the bytes and its room, and says what it already has
//   POST /api/send/upload?batch=<id>&path=<rel>  one listed file, staged, at its listed size (landUploadUnder: the drop-in
//                                                door's every check)
//   POST /api/send/commit?batch=<id>             exactly what was listed, into the music folder by renames that never
//                                                replace; any error takes back what it moved; then the usual read
//   POST /api/send/abort?batch=<id>              throw the staged send away (never while it is committing)
//   GET  /api/send/outcome?batch=<id>            what became of a send: for a commit whose answer was lost
//
// A send waits on the music folder's own drive, outside the music folder (sendStagingRoot), so a commit is renames and
// nothing reads half a send as library songs. A send nobody committed goes after an hour, and at the hub's start.
//
// The receiving computer's side: /api/send/paths (the window's drop, read from disk by its places), /api/send/status
// (how far it has got), and the rip's own send (finalizeSentRip, through sendTreeHome).

package main

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/text/unicode/norm"
)

const (
	sendDoorPrefix = "/api/send/"
	// sendComputerHeader names the sending computer, by its computer id; sendKeyHeader carries its own send key.
	sendComputerHeader = "X-Cassette-Computer"
	sendKeyHeader      = "X-Cassette-Send-Key"
	// sendReadyFor is how long the main computer's "I'll take your music" holds before it's asked again.
	sendReadyFor = time.Minute
	// One send at most: files, bytes, and the room it leaves on the main computer's music drive.
	sendMaxFiles  = 2000
	sendMaxBytes  = int64(20) << 30
	sendFreeFloor = int64(2) << 30
	// Sends coming in at once, from all of the account's receiving computers.
	sendMaxActive = 2
)

var sendBatchPattern = regexp.MustCompile(`^[0-9a-f]{16,64}$`)

// Variables a test can shorten or stand in for.
var (
	// sendStagingFor is how long a send nobody committed waits before it is thrown away.
	sendStagingFor = time.Hour
	// sendReceiversFor is how long the cloud's list of receiving computers (and their keys) holds: a computer taken
	// off the account stops being able to send within it.
	sendReceiversFor = time.Minute
	// sendCommitWait is how long a receiving computer waits for a commit's answer; sendOutcomeWait, how long it then
	// asks what became of it.
	sendCommitWait  = 10 * time.Minute
	sendOutcomeWait = 2 * time.Minute
	sendOutcomeStep = 2 * time.Second
	// sendFreeBytes is the room on a drive (disk-free_*.go).
	sendFreeBytes = diskFreeBytes
	// commitStep runs before each file of a commit moves; claimStep, between a name's claim and the song's rename onto
	// it (placeNoReplace, on a drive like exFAT on a Mac).
	commitStep = func(i int) {}
	claimStep  = func(dst string) {}
	// sendSweepEvery is how often the main computer throws away sends nobody is sending (startSendSweeps).
	sendSweepEvery = 10 * time.Minute
)

// errSendUnsure: the main computer's answer to a commit never came, and asking afterwards didn't say either.
var errSendUnsure = errors.New("couldn't tell whether the main computer took it")

// errSendTooMuch: a drop holds more than one send takes.
var errSendTooMuch = errors.New("more than one send takes")

// sendResult is what a commit did: songs that landed, songs already there (the same file), and songs the main computer
// already had its own different copy of, which it kept.
type sendResult struct {
	Landed  int `json:"landed"`
	Already int `json:"already"`
	Kept    int `json:"kept"`
	// arrived is each album folder the commit made and put songs in: the only folders a sent cover is placed in, and
	// the ones the main computer fills a cover for when none came (send-cover.go). Never on the wire.
	arrived []string
}

// ─── Names, for every computer the main one could be ─────────────────────────

// cleanSendRel cleans a dropped place the way a rip's names are cleaned (sanitizeFilename: no \ / : * ? " < > |, no
// control characters, no trailing dots or spaces), and never a name Windows keeps for a device, whatever this computer
// is: the main one may be Windows ("Who Are You?" lands as "Who Are You"). "" for a place that climbs out (..), or
// with nothing left.
func cleanSendRel(rel string) string {
	var parts []string
	for _, p := range strings.Split(strings.ReplaceAll(rel, "\\", "/"), "/") {
		if p == ".." {
			return ""
		}
		if p == "" || p == "." {
			continue
		}
		c := avoidWindowsDeviceName(sanitizeFilename(p))
		if c == "" {
			c = "_"
		}
		parts = append(parts, c)
	}
	return strings.Join(parts, "/")
}

// ─── The main computer: where a send waits ───────────────────────────────────

var stagingRoot struct {
	sync.Mutex
	// root is the choice, made for these music and data folders; a "none" is tried again after a minute (a drive
	// plugged in late), a place once for the whole run
	root, music, data string
	decided           bool
	at                time.Time
	// crossed: places a commit found on another drive after all (it copied); chosen again only when nothing else will do
	crossed map[string]bool
	// used: places a send has waited in this run, swept until they are empty (sweepSends)
	used map[string]bool
}

// sendStagingRoot is where a send waits on the main computer: on the music folder's own drive, so its commit is
// renames, and outside the music folder, so nothing reads half a send as library songs. The data folder when it is on
// the music folder's drive, else a folder beside the music folder; "" when neither is, and then the main computer isn't
// sure and says so at ready. Never a place inside the music folder (a Cassette folder that is a whole drive, E:\, has
// its "beside" inside it): then it is "" and the main computer takes no sends (the security read, 2026-12-13).
//
// Chosen once per run, and never by writing into the music folder: whether a place is on the music folder's drive is
// asked of the file system (sameVolume), and the only write is a test inside the place itself. The third security
// read, 2026-12-13: a choice made again every minute wrote a test file into the music folder, which on a Mac made the
// hub read the whole library again and kept its drive awake, every ten minutes on every main computer. A wrong guess
// stays safe: a commit across drives copies under a hidden name (moveNoReplace) and the place is chosen again.
func sendStagingRoot() string {
	stagingRoot.Lock()
	defer stagingRoot.Unlock()
	music, data := filepath.Clean(sidecarMusicDir), filepath.Clean(sidecarDataDir)
	if stagingRoot.decided && stagingRoot.music == music && stagingRoot.data == data &&
		(stagingRoot.root != "" || time.Since(stagingRoot.at) < time.Minute) {
		return stagingRoot.root
	}
	stagingRoot.root, stagingRoot.music, stagingRoot.data = "", music, data
	stagingRoot.decided, stagingRoot.at = true, time.Now()
	if info, err := os.Stat(music); err != nil || !info.IsDir() {
		return ""
	}
	candidates := stagingCandidates(music, data)
	// a place a commit found on another drive goes last
	sort.SliceStable(candidates, func(i, j int) bool {
		return !stagingRoot.crossed[candidates[i]] && stagingRoot.crossed[candidates[j]]
	})
	for _, root := range candidates {
		if onDriveOf(root, music) && stagingWorks(root) {
			stagingRoot.root = root
			break
		}
	}
	return stagingRoot.root
}

// stagingCandidates: the places a send may wait, in order, none of them inside the music folder or holding it
// (through links): the start sweep throws away what it finds in them.
func stagingCandidates(music, data string) []string {
	var out []string
	for _, root := range []string{filepath.Join(data, "incoming"), filepath.Join(filepath.Dir(music), ".cassette-incoming")} {
		m, r := realPath(music), realPath(root)
		if !pathWithin(m, r) && !pathWithin(r, m) {
			out = append(out, root)
		}
	}
	return out
}

// stagingCrossed: a commit moved from staging across drives (it copied). The place it waited in is chosen again, last.
func stagingCrossed(src string) {
	stagingRoot.Lock()
	defer stagingRoot.Unlock()
	for root := range stagingRoot.used {
		if pathWithin(root, src) {
			if stagingRoot.crossed == nil {
				stagingRoot.crossed = map[string]bool{}
			}
			stagingRoot.crossed[root] = true
			stagingRoot.decided = false
		}
	}
}

// stagingUsed: a send has a folder in root; the sweeps look there until it is empty.
func stagingUsed(root string) {
	stagingRoot.Lock()
	defer stagingRoot.Unlock()
	if stagingRoot.used == nil {
		stagingRoot.used = map[string]bool{}
	}
	stagingRoot.used[root] = true
}

// onDriveOf: root (or the nearest folder above it that exists) is on music's drive, asked of the file system.
func onDriveOf(root, music string) bool {
	d := filepath.Clean(root)
	for {
		if _, err := os.Stat(d); err == nil {
			return sameVolume(d, music)
		}
		up := filepath.Dir(d)
		if up == d {
			return false
		}
		d = up
	}
}

// stagingWorks makes root if it isn't there (one level: the folder above it must be) and writes and removes one empty
// file inside it. A root it made and can't use goes again. Nothing is written anywhere else.
func stagingWorks(root string) bool {
	_, statErr := os.Stat(root)
	made := os.IsNotExist(statErr)
	if made {
		if err := os.Mkdir(root, 0o755); err != nil {
			return false
		}
	}
	ok := false
	if f, err := os.CreateTemp(root, ".probe-*"); err == nil {
		name := f.Name()
		ok = f.Close() == nil
		if os.Remove(name) != nil {
			ok = false
		}
	}
	if !ok && made {
		_ = os.Remove(root)
	}
	return ok
}

// realPath is p read through every link on the way that exists (macOS's /var is /private/var), the rest as written.
func realPath(p string) string {
	p, _ = filepath.Abs(p)
	p = filepath.Clean(p)
	rest := ""
	for d := p; ; d = filepath.Dir(d) {
		if real, err := filepath.EvalSymlinks(d); err == nil {
			return filepath.Clean(filepath.Join(real, rest))
		}
		if filepath.Dir(d) == d {
			return p
		}
		rest = filepath.Join(filepath.Base(d), rest)
	}
}

// ─── The main computer: who may send ─────────────────────────────────────────

var receivers struct {
	sync.Mutex
	keys   map[string]string
	at     time.Time
	asked  time.Time
	asking bool
}

// receiversAsk is the cloud's list of this account's receiving computers and their send keys; a variable so a test can
// stand in for it.
var receiversAsk = func() (map[string]string, error) {
	var out struct {
		Computers []struct {
			ComputerID string `json:"computerId"`
			Key        string `json:"key"`
		} `json:"computers"`
	}
	if _, err := computerCall("receivers", nil, &out); err != nil {
		return nil, err
	}
	keys := map[string]string{}
	for _, c := range out.Computers {
		if computerIDPattern.MatchString(c.ComputerID) && c.Key != "" {
			keys[c.ComputerID] = c.Key
		}
	}
	return keys, nil
}

// receiverKey is the send key the cloud made for one of this account's receiving computers: "" for a computer it
// doesn't name, and for every computer once the list is older than sendReceiversFor and the cloud can't be asked (it
// fails closed). The cloud is asked with no lock held, one ask at a time; a computer it doesn't know yet is asked about
// again at most every 15 seconds.
func receiverKey(id string) string {
	if !computerIDPattern.MatchString(id) {
		return ""
	}
	receivers.Lock()
	fresh := receivers.keys != nil && time.Since(receivers.at) < sendReceiversFor
	key := receivers.keys[id]
	ask := !receivers.asking && (!fresh || (key == "" && time.Since(receivers.asked) >= 15*time.Second))
	if ask {
		receivers.asking, receivers.asked = true, time.Now()
	}
	receivers.Unlock()
	if ask {
		keys, err := receiversAsk()
		receivers.Lock()
		receivers.asking = false
		if err == nil {
			receivers.keys, receivers.at = keys, time.Now()
		} else {
			log.Printf("send: couldn't ask the cloud for this account's receiving computers: %v", err)
		}
		fresh = receivers.keys != nil && time.Since(receivers.at) < sendReceiversFor
		key = receivers.keys[id]
		receivers.Unlock()
	}
	if !fresh {
		return ""
	}
	return key
}

// senderAllowed: the request carries the send key the cloud made for the computer it names.
func senderAllowed(r *http.Request) bool {
	want := receiverKey(r.Header.Get(sendComputerHeader))
	got := r.Header.Get(sendKeyHeader)
	return want != "" && got != "" && subtle.ConstantTimeCompare([]byte(want), []byte(got)) == 1
}

// ─── The main computer: a send's life ────────────────────────────────────────

type sendEntry struct {
	Path string `json:"path"`
	Size int64  `json:"size"`
	// Sum is the song's SHA-256, hex, and every song has one: a song the main computer has at that place is "already
	// there" only when its bytes are these (the second security read, 2026-12-13: by size alone, the receiving computer
	// let its rip go on a wrong answer), and an upload whose bytes aren't these is refused (the third).
	Sum string `json:"sum"`
}

var sendSumPattern = regexp.MustCompile(`^[0-9a-f]{64}$`)

type sendBatch struct {
	// mu is held while a file lands, while the send commits, and while it is thrown away: an abort can't take it from
	// a commit (it only tries).
	mu      sync.Mutex
	staging string
	// files is what still has to arrive, by place and size; skip, what the music folder already has ("same": the same
	// size there; "differs": its own copy, kept).
	files map[string]int64
	skip  map[string]string
	// sums is each listed song's sum, by place; folders, the music folders the send writes into (or counts on), whose
	// commits go one at a time (lockSendFolders)
	sums    map[string]string
	folders []string
	// need is the room the send's songs take; staged, how much of it has arrived (begin counts what active sends still
	// need against the drive's room)
	need   int64
	staged atomic.Int64
	// arrived is each place whose file has landed in staging, whole and the listed bytes; a second upload of it is
	// taken as said and counted once (the third security read: a repeat read as room the send no longer owed)
	arrived map[string]bool
	// state is staged | committing | committed | failed | unsure | aborted, read and changed under mu, always through
	// set; live (staged or committing) is the same fact for beginSend, which counts sends coming in without their
	// locks (the third security read, 2026-12-13: a data race)
	state string
	live  atomic.Bool
	// touched is when the send last moved (begun, a file landed): an hour after it, nobody is sending it
	touched time.Time
	result  sendResult
	// asked: the receiving computer asked what became of this send while it was still staged (sendOutcome), so it has
	// heard the commit never started and is calling it off and saying it couldn't send. A commit that arrives after
	// that is refused, so a send the window called failed never lands (BUG-1393, card #1549).
	asked bool
}

var sendBatches = struct {
	sync.Mutex
	m map[string]*sendBatch
}{m: map[string]*sendBatch{}}

// errWaitsInMusic: the Cassette folder was moved over the place this send waits, after it began.
var errWaitsInMusic = errors.New("the Cassette folder now holds where this send waits")

// waitsInMusic: the music folder holds this send's folder (the person moved it over the place sends wait after this
// one began; the navigator's short check, 2026-12-13). The music folder is the person's: nothing of the send's is
// added there, or lands from there.
func (b *sendBatch) waitsInMusic() bool {
	return sidecarMusicDir != "" && pathWithin(realPath(sidecarMusicDir), realPath(b.staging))
}

// overlapsSendStaging: p is a place sends wait (or would, for this music folder), or a send's own folder, or is inside
// or holds one. The music folder never goes there.
func overlapsSendStaging(p string) bool {
	var places []string
	if sidecarMusicDir != "" {
		places = append(places, filepath.Join(filepath.Dir(filepath.Clean(sidecarMusicDir)), ".cassette-incoming"))
	}
	if sidecarDataDir != "" {
		places = append(places, filepath.Join(sidecarDataDir, "incoming"))
	}
	stagingRoot.Lock()
	for root := range stagingRoot.used {
		places = append(places, root)
	}
	stagingRoot.Unlock()
	sendBatches.Lock()
	for _, b := range sendBatches.m {
		places = append(places, b.staging)
	}
	sendBatches.Unlock()
	at := realPath(p)
	for _, place := range places {
		if r := realPath(place); pathWithin(r, at) || pathWithin(at, r) {
			return true
		}
	}
	return false
}

// set changes a send's state (under its mu) and keeps live in step.
func (b *sendBatch) set(state string) {
	b.state = state
	b.live.Store(state == "staged" || state == "committing")
}

func lookupSend(id string) *sendBatch {
	sendBatches.Lock()
	defer sendBatches.Unlock()
	return sendBatches.m[id]
}

type sendRefusal struct {
	code int
	why  string
}

func (e sendRefusal) Error() string { return e.why }

func refusal(code int, why string) error { return sendRefusal{code, why} }

// beginSend takes a send's list: every place clean and music and inside the music folder (through any link), every
// size inside the drop-in cap, the whole inside one send's limits and the music drive's room left by the sends already
// coming in, and no more sends at once than sendMaxActive. What the music folder already has at a place is left out of
// what must arrive, and said back: "same" only when its bytes are the listed sum, else "differs" (its own copy, kept).
func beginSend(id string, entries []sendEntry) (map[string]string, error) {
	if len(entries) == 0 {
		return nil, refusal(http.StatusBadRequest, "nothing to send")
	}
	// one send's limits count its songs; the covers beside them have their own (send-cover.go), so a drop the window
	// takes is never refused for the covers it brought
	songCount := 0
	for _, e := range entries {
		if !isSendCover(e.Path) {
			songCount++
		}
	}
	if songCount > sendMaxFiles || len(entries)-songCount > sendMaxFiles {
		return nil, refusal(http.StatusRequestEntityTooLarge, errSendTooMuch.Error())
	}
	root := sendStagingRoot()
	if root == "" {
		return nil, refusal(http.StatusServiceUnavailable, "this computer can't take music on its music drive")
	}
	files := map[string]int64{}
	sums := map[string]string{}
	places := map[string]bool{}
	// an album folder's cover may come beside its songs, one to a folder that has a song in this send (send-cover.go)
	covers := map[string]bool{}
	songFolders := map[string]bool{}
	// coverFolders: folders with a song folder art may reach (FLAC or MP3). TODO(founder's call): folder art skips an
	// album of only M4A files today (docs/reference/CASSETTE_FILE_WRITEBACK.md, "An unsupported file must fail out
	// loud"), so a sent cover does too; widening that is the founder's decision, not this code's.
	coverFolders := map[string]bool{}
	for _, e := range entries {
		if isLibraryAudio(e.Path) {
			songFolders[sendFolderOf(e.Path)] = true
		}
		if isSupportedAudio(e.Path) {
			coverFolders[sendFolderOf(e.Path)] = true
		}
	}
	var total, coverTotal int64
	for _, e := range entries {
		rel := cleanSendRel(e.Path)
		if rel == "" || rel != e.Path {
			return nil, refusal(http.StatusBadRequest, "a name isn't clean: "+e.Path)
		}
		cover := isSendCover(rel)
		if _, err := sanitizeRelPath(rel); err != nil || (!cover && !isLibraryAudio(rel)) || hiddenRel(rel) {
			return nil, refusal(http.StatusBadRequest, "not music: "+e.Path)
		}
		if cover {
			if e.Size <= 0 || e.Size > sendMaxCoverBytes {
				return nil, refusal(http.StatusBadRequest, "a cover's size is out of bounds: "+e.Path)
			}
			if !songFolders[sendFolderOf(rel)] {
				return nil, refusal(http.StatusBadRequest, "a cover with no songs beside it: "+e.Path)
			}
			if covers[sendFolderOf(rel)] {
				return nil, refusal(http.StatusBadRequest, "two covers for one folder: "+e.Path)
			}
			covers[sendFolderOf(rel)] = true
		} else if e.Size <= 0 || e.Size > maxUploadBytesPerFile {
			return nil, refusal(http.StatusBadRequest, "a song's size is out of bounds: "+e.Path)
		}
		// two spellings of one accented name, or two names that differ only in case, are one place on a Mac or
		// Windows drive: the second would take the first's place in staging (the navigator's short check, 2026-12-13)
		key := strings.ToLower(norm.NFC.String(rel))
		if places[key] {
			return nil, refusal(http.StatusBadRequest, "listed twice: "+e.Path)
		}
		places[key] = true
		if !sendSumPattern.MatchString(e.Sum) {
			return nil, refusal(http.StatusBadRequest, "every song needs its sum: "+e.Path)
		}
		files[rel] = e.Size
		sums[rel] = e.Sum
		if cover {
			coverTotal += e.Size
		} else {
			total += e.Size
		}
	}
	if total > sendMaxBytes || coverTotal > sendMaxCoverTotal {
		return nil, refusal(http.StatusRequestEntityTooLarge, errSendTooMuch.Error())
	}
	skip := map[string]string{}
	// told is what the sender is told it needn't upload: skip, and every cover whose folder is already here, which keeps
	// what it has (a sent cover goes only into a folder the commit makes)
	told := map[string]string{}
	folders := map[string]bool{}
	var need int64
	for rel, size := range files {
		dest, err := safeDestUnder(sidecarMusicDir, rel)
		if err != nil {
			return nil, refusal(http.StatusBadRequest, err.Error())
		}
		if err := dirStaysUnder(sidecarMusicDir, filepath.Dir(dest)); err != nil {
			return nil, refusal(http.StatusBadRequest, err.Error())
		}
		folders[sendFolderKey(dest)] = true
		if isSendCover(rel) {
			// a folder already here keeps what it has, and an album of only M4A files gets no folder art
			if _, err := os.Lstat(filepath.Dir(dest)); err == nil || !coverFolders[sendFolderOf(rel)] {
				told[rel] = "kept"
				delete(files, rel)
				continue
			}
			need += size
			continue
		}
		if st, err := os.Stat(dest); err == nil {
			if emptySong(st) {
				return nil, refusal(http.StatusConflict, errEmptySong.Error()+": "+rel)
			}
			if fileSumHex(dest) == sums[rel] {
				skip[rel] = "same"
			} else {
				skip[rel] = "differs"
			}
			delete(files, rel)
			continue
		}
		need += size
	}
	sendBatches.Lock()
	defer sendBatches.Unlock()
	if _, exists := sendBatches.m[id]; exists {
		return nil, refusal(http.StatusConflict, "that send has begun already")
	}
	active := 0
	var reserved int64
	for _, b := range sendBatches.m {
		if b.live.Load() {
			active++
			reserved += max(b.need-b.staged.Load(), 0)
		}
	}
	if active >= sendMaxActive {
		return nil, refusal(http.StatusTooManyRequests, "another send is coming in")
	}
	// the room left once every send coming in has arrived; a drive that won't say how much room it has takes nothing,
	// as the main computer only takes what it is sure of (the founder's rule)
	free := sendFreeBytes(sidecarMusicDir)
	if free < 0 {
		return nil, refusal(http.StatusServiceUnavailable, "this computer can't tell how much room its music drive has")
	}
	if free-reserved-need < sendFreeFloor {
		return nil, refusal(http.StatusInsufficientStorage, "not enough room on this computer")
	}
	keys := make([]string, 0, len(folders))
	for k := range folders {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	b := &sendBatch{staging: filepath.Join(root, id), files: files, skip: skip, sums: sums, folders: keys, need: need,
		arrived: map[string]bool{}, touched: time.Now()}
	b.set("staged")
	sendBatches.m[id] = b
	for rel, why := range skip {
		told[rel] = why
	}
	return told, nil
}

// uploadSend stages one listed file, at its listed size and with its listed sum (hashed as it arrives). A file already
// staged is taken as said, once: its first copy was checked, and a song is never replaced.
func uploadSend(id, rel string, body io.Reader) error {
	b := lookupSend(id)
	if b == nil {
		return refusal(http.StatusNotFound, "no such send")
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.state != "staged" {
		return refusal(http.StatusConflict, "that send isn't taking files")
	}
	if b.waitsInMusic() {
		return refusal(http.StatusConflict, errWaitsInMusic.Error())
	}
	b.touched = time.Now()
	size, ok := b.files[rel]
	if !ok {
		return refusal(http.StatusBadRequest, "not in this send: "+rel)
	}
	if b.arrived[rel] {
		return nil
	}
	staged := filepath.Join(b.staging, filepath.FromSlash(rel))
	// whatever is at its place now didn't pass its checks; it goes first, as a file there is never replaced
	if err := os.Remove(staged); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return refusal(http.StatusServiceUnavailable, "this computer can't take music on its music drive")
	}
	// the send's own folder, one level at a time under its place (never a whole path made again: ensureDirUnder)
	root := filepath.Dir(b.staging)
	for _, d := range []string{root, b.staging} {
		if err := os.Mkdir(d, 0o755); err != nil && !errors.Is(err, fs.ErrExist) {
			return refusal(http.StatusServiceUnavailable, "this computer can't take music on its music drive")
		}
	}
	stagingUsed(root)
	h := sha256.New()
	land := landUploadUnder
	if isSendCover(rel) {
		land = landCoverUnder
	}
	if reason := land(b.staging, rel, io.TeeReader(io.LimitReader(body, size+1), h)); reason != "" {
		return refusal(http.StatusBadRequest, reason)
	}
	if st, err := os.Stat(staged); err != nil || st.Size() != size {
		_ = os.Remove(staged)
		return refusal(http.StatusBadRequest, "not the size it was listed at: "+rel)
	}
	if hex.EncodeToString(h.Sum(nil)) != b.sums[rel] {
		_ = os.Remove(staged)
		return refusal(http.StatusBadRequest, "not the song it was listed as: "+rel)
	}
	b.arrived[rel] = true
	b.staged.Add(size)
	return nil
}

// musicGate is held shared by every commit while it runs, and whole, for a moment, by a move of the Cassette folder as
// it starts: a move never starts under a commit, and a commit that starts after it hears the folder is moving (the
// third security read, 2026-12-13: a commit could land songs in the folder the move had just taken away).
var musicGate sync.RWMutex

// commitSend puts a whole send into the music folder (commitStaged), once: a second commit hears the first's result.
// Its music folders are held while it runs, so another send into the same album waits for it to land or be taken back
// (the security read, 2026-12-13: one send's take-back removed a song the other had counted as already there). A move
// of the Cassette folder waits for it, and it never starts during one (musicGate).
func commitSend(id string) (sendResult, error) {
	b := lookupSend(id)
	if b == nil {
		return sendResult{}, refusal(http.StatusNotFound, "no such send")
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	switch b.state {
	case "committed":
		return b.result, nil
	case "staged":
		if b.asked {
			return sendResult{}, refusal(http.StatusConflict, "that send was called off")
		}
	default:
		return sendResult{}, refusal(http.StatusConflict, "that send can't be committed now")
	}
	musicGate.RLock()
	defer musicGate.RUnlock()
	if folderMoveActive() {
		return sendResult{}, refusal(http.StatusConflict, "the Cassette folder is moving")
	}
	if b.waitsInMusic() {
		// nothing lands from inside the music folder, and nothing there is removed: it stays as it is
		return sendResult{}, refusal(http.StatusConflict, errWaitsInMusic.Error())
	}
	b.set("committing")
	unlock := lockSendFolders(b.folders)
	defer unlock() // a panic mid-commit never keeps these folders shut until the hub restarts
	res, err := commitStaged(b.staging, sidecarMusicDir, b.files, b.skip, b.sums)
	_ = removeTree(b.staging)
	_ = os.Remove(filepath.Dir(b.staging)) // a root beside the music folder goes once it's empty
	if errors.Is(err, errCommitUnsure) {
		b.set("unsure")
		log.Printf("send: a commit stopped and couldn't take back what it moved in: %v", err)
		return sendResult{}, refusal(http.StatusInternalServerError, sendUnsureWhy)
	}
	if err != nil {
		b.set("failed")
		return sendResult{}, refusal(http.StatusInternalServerError, err.Error())
	}
	b.set("committed")
	b.result = res
	log.Printf("send: a receiving computer's send landed: %d songs, %d already here, %d kept as they were", res.Landed, res.Already, res.Kept)
	if res.Landed > 0 {
		signalIngest()
	}
	if len(res.arrived) > 0 {
		afterSendLanded(res.arrived)
	}
	return res, nil
}

// abortSend throws a staged send away; never one that is committing (it only tries the lock) or has committed.
func abortSend(id string) error {
	b := lookupSend(id)
	if b == nil {
		return nil
	}
	if !b.mu.TryLock() {
		return refusal(http.StatusConflict, "that send is busy")
	}
	defer b.mu.Unlock()
	if b.state == "committed" {
		return refusal(http.StatusConflict, "that send has landed")
	}
	_ = removeTree(b.staging)
	_ = os.Remove(filepath.Dir(b.staging))
	b.set("aborted")
	return nil
}

// sendOutcome is what became of a send: "none" (never begun, or long gone), "busy" (a file landing or the commit
// running), or its state and result. A send found "staged" can't be committed after it: the receiving computer only
// asks once its commit went unanswered, and on "staged" it calls the send off and says it couldn't send, so a commit
// still on its way must not land it (BUG-1393, card #1549).
func sendOutcome(id string) (string, sendResult) {
	b := lookupSend(id)
	if b == nil {
		return "none", sendResult{}
	}
	if !b.mu.TryLock() {
		return "busy", sendResult{}
	}
	defer b.mu.Unlock()
	if b.state == "staged" {
		b.asked = true
	}
	return b.state, b.result
}

// commitStaged moves exactly what a send listed from staging into the music folder. First it checks that what arrived
// is what was listed (every file, at its size, nothing else), and that every song begin said the music folder has is
// still there (else the send isn't whole, and it stops); then each file moves by a rename that never replaces
// (moveNoReplace). A song already there counts as already there when its bytes are the send's, else as kept (the music
// folder's own copy). Any error takes back every file this commit put in, and every folder it made, so a send lands
// whole or not at all. When it can't be sure it took them back (the music folder's drive went mid-commit, so a song
// that moved in is on that drive and can't be removed or even seen), it fails with errCommitUnsure, never "nothing
// landed" (the real run, 2026-12-13: an exFAT drive pulled mid-commit). It stops before the next song if the music
// folder went, so nothing lands on this computer's own disk under the drive's name.
func commitStaged(staging, music string, files map[string]int64, skip, sums map[string]string) (sendResult, error) {
	var res sendResult
	// A drive that stores names decomposed (Mac OS Extended) gives the walk other bytes for an accented name than the
	// send listed (composed, as a rip's are), so names are matched composed. The fourth security read, 2026-12-13:
	// every accented album sent to such a main computer was refused here, and the receiving computer let its rip go.
	listed := make(map[string]string, len(files))
	for rel := range files {
		listed[norm.NFC.String(rel)] = rel
	}
	arrived := map[string]string{} // listed name -> where it is in staging
	walkErr := filepath.WalkDir(staging, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			if os.IsNotExist(err) && p == staging {
				return nil
			}
			return err
		}
		// the Mac's own notes on a drive without extended attributes (exFAT, FAT, a network share): "._" beside each
		// file and folder it makes, and .DS_Store. Never part of a send, and never moved (moves go by the list). The real
		// run, 2026-12-13: every send to a main computer on an exFAT drive was refused for "._Artist".
		if !d.Type().IsRegular() || strings.HasPrefix(d.Name(), ".upload-") || macNote(d.Name()) {
			return nil
		}
		walked, err := filepath.Rel(staging, p)
		if err != nil {
			return err
		}
		rel, ok := listed[norm.NFC.String(filepath.ToSlash(walked))]
		if !ok {
			return fmt.Errorf("something arrived that wasn't in the send: %s", filepath.ToSlash(walked))
		}
		if _, twice := arrived[rel]; twice {
			return fmt.Errorf("%s arrived twice", rel)
		}
		if info, err := d.Info(); err != nil || info.Size() != files[rel] {
			return fmt.Errorf("%s isn't the size it was listed at", rel)
		}
		arrived[rel] = p
		return nil
	})
	if walkErr != nil {
		return res, walkErr
	}
	for rel := range files {
		if _, ok := arrived[rel]; !ok {
			return res, fmt.Errorf("the send isn't all here: %s is missing", rel)
		}
	}
	for rel := range skip {
		dest, err := safeDestUnder(music, rel)
		if err != nil {
			return sendResult{}, err
		}
		st, err := os.Stat(dest)
		if err != nil {
			return sendResult{}, fmt.Errorf("%s isn't on this computer any more; send it again", rel)
		}
		if emptySong(st) {
			return sendResult{}, fmt.Errorf("%w: %s", errEmptySong, rel)
		}
		if fileSumHex(dest) == sums[rel] {
			res.Already++
		} else {
			res.Kept++
		}
	}
	rels := make([]string, 0, len(files))
	var coverRels []string
	for rel := range files {
		if isSendCover(rel) {
			coverRels = append(coverRels, rel)
			continue
		}
		rels = append(rels, rel)
	}
	sort.Strings(rels)
	sort.Strings(coverRels)
	// the journal (send-journal.go): a hub that stops mid-commit takes back what it placed at its next start. It goes
	// once the commit ends, landed or taken back; a landed commit whose journal won't go isn't sure (the next start
	// would take it back), and says so.
	journal, err := openCommitJournal(music)
	if err != nil {
		return sendResult{}, fmt.Errorf("this computer can't keep a note of the send: %w", err)
	}
	var moved, made []string
	// madeSet is every folder this commit made; landedDirs, the album folders among them that a song landed in
	madeSet := map[string]bool{}
	var landedDirs []string
	landedSet := map[string]bool{}
	// undo takes back what this commit moved in and made, and says whether it is sure it did
	undo := func() (sure bool) {
		sure = true
		for i := len(moved) - 1; i >= 0; i-- {
			if err := os.Remove(moved[i]); err != nil && !errors.Is(err, fs.ErrNotExist) {
				sure = false
			}
		}
		for i := len(made) - 1; i >= 0; i-- {
			_ = os.Remove(made[i])
		}
		// a song "not there" proves nothing when the drive it went to is away
		return sure && (len(moved) == 0 || musicFolderHere())
	}
	fail := func(err error) (sendResult, error) {
		sure := undo()
		// taken back or not, the journal goes now: what is left is said ("unsure"), and nothing that might land later in
		// this run at those places is removed at the next start
		_ = journal.drop()
		if !sure {
			return sendResult{}, fmt.Errorf("%w: %v", errCommitUnsure, err)
		}
		return sendResult{}, err
	}
	for i, rel := range rels {
		commitStep(i)
		if !musicFolderHere() {
			return fail(errors.New("the music folder went mid-commit"))
		}
		src := arrived[rel]
		dest, err := safeDestUnder(music, rel)
		if err != nil {
			return fail(err)
		}
		newDirs := missingDirs(music, filepath.Dir(dest))
		for _, d := range newDirs {
			if err := journal.note(journalLine{Dir: d}); err != nil {
				return fail(err)
			}
		}
		ours, err := makeDirsUnder(music, dest)
		// only a folder this commit's own os.Mkdir made counts as the send's (one made by someone else in the moment
		// between listing and making answers "exists")
		made = append(made, ours...)
		for _, d := range ours {
			madeSet[filepath.Clean(d)] = true
		}
		if err != nil {
			return fail(err)
		}
		if err := journal.note(journalLine{Place: dest, Size: files[rel], Sum: sums[rel]}); err != nil {
			return fail(err)
		}
		existed, err := moveNoReplace(src, dest)
		if err != nil {
			return fail(err)
		}
		if existed {
			if err := journal.note(journalLine{Kept: dest}); err != nil {
				return fail(err)
			}
			if st, err := os.Stat(dest); err != nil || emptySong(st) {
				return fail(fmt.Errorf("%w: %s", errEmptySong, rel))
			}
			if sameFile(src, dest) {
				res.Already++
			} else {
				res.Kept++
			}
			continue
		}
		moved = append(moved, dest)
		res.Landed++
		if d := filepath.Clean(filepath.Dir(dest)); madeSet[d] && !landedSet[d] {
			landedSet[d] = true
			landedDirs = append(landedDirs, d)
		}
	}
	// the covers, once every song is in: each only into a folder this commit made and only where no picture is. A cover
	// that can't be placed never costs a song (the main computer fills that folder instead).
	for _, rel := range coverRels {
		dest, err := safeDestUnder(music, rel)
		if err != nil {
			continue
		}
		if err := placeSentCover(arrived[rel], dest, landedSet, journal, files[rel], sums[rel]); err != nil {
			if !errors.Is(err, errCoverNotPlaced) {
				log.Printf("send: a sent cover didn't go in beside its songs: %v", err)
			}
		}
	}
	res.arrived = landedDirs
	if err := journal.drop(); err != nil {
		// the songs are in, but the next start would take them back: not sure, never "landed"
		return sendResult{}, fmt.Errorf("%w: the commit's note wouldn't go: %v", errCommitUnsure, err)
	}
	return res, nil
}

// errEmptySong: the main computer has an empty file at a song's place. It is never the main computer's own copy of the
// song: an empty file is what a hub that stopped mid-place leaves (placeNoReplace claims a name with one on a drive like
// exFAT on a Mac, then renames the song onto it). A send that meets one stops, and the receiving computer keeps its own
// copy; the empty file is left as it is, as nothing in a music folder is removed on a guess (BUG-1397, card #1556).
var errEmptySong = errors.New("the main computer has an empty file where a song goes")

// emptySong: a file at a song's place holds nothing (or isn't a file at all), so it can't count as a copy of any song.
func emptySong(st fs.FileInfo) bool { return !st.Mode().IsRegular() || st.Size() == 0 }

// macNote: a file the Mac writes beside others on drives that can't keep its notes in the file itself.
func macNote(name string) bool { return strings.HasPrefix(name, "._") || name == ".DS_Store" }

// hiddenRel: some part of a place is hidden (starts with "."). A send never carries one: a drop's walk leaves them out,
// and so does a rip's.
func hiddenRel(rel string) bool {
	for _, part := range strings.Split(filepath.ToSlash(rel), "/") {
		if strings.HasPrefix(part, ".") {
			return true
		}
	}
	return false
}

// sendUnsureWhy is the commit's answer when it can't be sure what landed; the receiving computer reads it as errSendUnsure.
const sendUnsureWhy = "UNSURE"

// errCommitUnsure: a commit failed and couldn't be sure it took back what it moved in. The send's state is "unsure", and
// the receiving computer keeps its own copy and says it isn't sure (errSendUnsure).
var errCommitUnsure = errors.New("not sure what landed")

// One commit per music folder at a time.
var sendFolders = struct {
	sync.Mutex
	m map[string]*sendFolderLock
}{m: map[string]*sendFolderLock{}}

type sendFolderLock struct {
	sync.Mutex
	users int
}

// sendFolderKey is the music folder a song goes into, as one name whatever its case and however its letters are
// spelled: "é" as one letter or as "e" and its accent are one folder on a Mac and on Windows (the third security read,
// 2026-12-13: two spellings took two locks on one album).
func sendFolderKey(dest string) string {
	return strings.ToLower(norm.NFC.String(filepath.Clean(filepath.Dir(dest))))
}

// lockSendFolders holds every folder named (sorted, so two commits never wait on each other) until unlock.
func lockSendFolders(keys []string) (unlock func()) {
	held := make([]*sendFolderLock, 0, len(keys))
	for _, k := range keys {
		sendFolders.Lock()
		l := sendFolders.m[k]
		if l == nil {
			l = &sendFolderLock{}
			sendFolders.m[k] = l
		}
		l.users++
		sendFolders.Unlock()
		l.Lock()
		held = append(held, l)
	}
	return func() {
		for i, l := range held {
			l.Unlock()
			sendFolders.Lock()
			if l.users--; l.users == 0 {
				delete(sendFolders.m, keys[i])
			}
			sendFolders.Unlock()
		}
	}
}

// missingDirs is the folders from dir up to (not including) root that don't exist yet, the deepest last.
func missingDirs(root, dir string) []string {
	var out []string
	root = filepath.Clean(root)
	under := root // a root that is a whole drive (/, E:\) ends in its separator already
	if !strings.HasSuffix(under, string(filepath.Separator)) {
		under += string(filepath.Separator)
	}
	for d := filepath.Clean(dir); d != root && strings.HasPrefix(d, under); d = filepath.Dir(d) {
		if _, err := os.Stat(d); err == nil {
			break
		}
		out = append([]string{d}, out...)
	}
	return out
}

// moveNoReplace moves src to dst only if nothing is at dst, in steps the file system decides (placeNoReplace), so a
// song is never replaced and never sits half-written under its own name. src on another drive is copied first, whole
// and flushed, under a hidden name beside dst that no scan reads (copyBeside), then placed the same way. existed says
// dst was there; src is left where it was then.
func moveNoReplace(src, dst string) (existed bool, err error) {
	existed, err = placeNoReplace(src, dst)
	if err == nil || !isCrossDevice(err) {
		return existed, err
	}
	stagingCrossed(src)
	tmp, note, err := copyBeside(src, dst)
	if err != nil {
		return false, err
	}
	// placed, the copy's name is gone (or a second link to the song, which goes); otherwise the copy goes
	defer dropSendPart(tmp, note)
	existed, err = placeNoReplace(tmp, dst)
	if err != nil || existed {
		return existed, err
	}
	_ = os.Remove(src)
	return false, nil
}

// Steps a test can stand in for: the hard link, and the rename that refuses a file already there (rename-noreplace_*.go).
var (
	linkFile        = os.Link
	renameNoReplace = renameNoReplaceOS
)

// errNoReplaceUnsupported: the drive can't rename "only if nothing is there" (exFAT on a Mac, 2026-12-13: it refuses
// onto a song already there, and says it can't when the place is empty).
var errNoReplaceUnsupported = errors.New("this drive can't rename without replacing")

// placeNoReplace puts src at dst, on the same drive, only if nothing is there: a hard link (refused onto a file already
// there), then the staged name goes; on a drive without hard links (exFAT, some network shares), a rename the file
// system refuses onto a file already there; on a drive with neither (exFAT on a Mac), the name is claimed by a file made
// only if none is there, and the whole song is renamed onto that claim. Never a copy into the song's own name.
func placeNoReplace(src, dst string) (existed bool, err error) {
	err = linkFile(src, dst)
	if err == nil {
		_ = os.Remove(src)
		return false, nil
	}
	if errors.Is(err, fs.ErrExist) {
		return true, nil
	}
	if isCrossDevice(err) {
		return false, err
	}
	err = renameNoReplace(src, dst)
	switch {
	case err == nil:
		return false, nil
	case errors.Is(err, fs.ErrExist):
		return true, nil
	case !errors.Is(err, errNoReplaceUnsupported):
		return false, err
	}
	claim, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if errors.Is(err, fs.ErrExist) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	_ = claim.Close()
	claimStep(dst)
	if err := os.Rename(src, dst); err != nil {
		_ = os.Remove(dst)
		return false, err
	}
	return false, nil
}

// sendPartPrefix and sendPartExt name a copy on its way into the music folder: hidden, and no kind of music, so neither
// the hub's scan (isLibraryAudio) nor the music server's reads it.
const (
	sendPartPrefix = ".cassette-send-"
	sendPartExt    = ".part"
)

// copyBeside copies src to a new hidden file in dst's folder, whole and flushed, and returns its name and its note
// (noteSendPart), which the caller forgets once the copy is placed or gone.
func copyBeside(src, dst string) (name, note string, err error) {
	in, err := os.Open(src)
	if err != nil {
		return "", "", err
	}
	defer in.Close()
	var tag [8]byte
	if _, err := rand.Read(tag[:]); err != nil {
		return "", "", err
	}
	name = filepath.Join(filepath.Dir(dst), sendPartPrefix+hex.EncodeToString(tag[:])+sendPartExt)
	if note, err = noteSendPart(name); err != nil {
		return "", "", err
	}
	fail := func(err error) (string, string, error) {
		dropSendPart(name, note)
		return "", "", err
	}
	out, err := os.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return fail(err)
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return fail(err)
	}
	if err := out.Sync(); err != nil {
		_ = out.Close()
		return fail(err)
	}
	if err := out.Close(); err != nil {
		return fail(err)
	}
	return name, note, nil
}

// sendPartNote starts the name of every note noteSendPart writes.
const sendPartNote = "part-"

// sendPartsDir holds a note of every copy on its way into the music folder, written (and flushed) before the copy is
// made, so a hub that stops mid-copy takes the copy away at its next start (sweepStagingAtStart) without walking the
// library to find it (the third security read, 2026-12-13: nothing swept them).
func sendPartsDir() string { return filepath.Join(sidecarDataDir, "send-parts") }

// noteSendPart writes the note for a copy at name and returns the note's own path.
func noteSendPart(name string) (string, error) {
	dir := sendPartsDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	f, err := os.CreateTemp(dir, sendPartNote+"*")
	if err != nil {
		return "", err
	}
	_, werr := f.WriteString(name)
	serr := f.Sync()
	cerr := f.Close()
	if err := errors.Join(werr, serr, cerr); err != nil {
		_ = os.Remove(f.Name())
		return "", err
	}
	return f.Name(), nil
}

// forgetSendPart drops a copy's note.
func forgetSendPart(note string) {
	if note != "" {
		_ = os.Remove(note)
	}
}

// dropSendPart takes a copy away, and forgets its note only once the copy is surely gone: removed, or not there while
// its folder is. A copy that won't go, or whose folder isn't here (a drive pulled mid-copy), keeps its note for the
// next start (the fourth security read, 2026-12-13: a pulled drive left a copy with no note).
func dropSendPart(name, note string) {
	err := os.Remove(name)
	if err == nil || (errors.Is(err, fs.ErrNotExist) && dirHere(filepath.Dir(name))) {
		forgetSendPart(note)
	}
}

// dirHere: p is a folder that is there now.
func dirHere(p string) bool {
	info, err := os.Stat(p)
	return err == nil && info.IsDir()
}

// sweepSendParts takes away every copy a note names that is still there, and the note. A note whose copy's folder
// isn't here (its drive is away) waits for the next start. Only ever a name this hub gives a copy.
func sweepSendParts() {
	notes, err := os.ReadDir(sendPartsDir())
	if err != nil {
		return
	}
	for _, n := range notes {
		// only a note noteSendPart wrote: whatever else is in the folder isn't the sweep's to touch (the fourth
		// security read, 2026-12-13: a Cassette folder placed here would have lost every song at its top)
		if !n.Type().IsRegular() || !strings.HasPrefix(n.Name(), sendPartNote) {
			continue
		}
		note := filepath.Join(sendPartsDir(), n.Name())
		raw, err := os.ReadFile(note)
		if err != nil {
			continue
		}
		part := string(raw)
		base := filepath.Base(part)
		if !filepath.IsAbs(part) || !(strings.HasPrefix(base, sendPartPrefix) || strings.HasPrefix(base, uploadPartPrefix)) || !strings.HasSuffix(base, sendPartExt) {
			_ = os.Remove(note)
			continue
		}
		if _, err := os.Stat(filepath.Dir(part)); err != nil {
			continue
		}
		if err := os.Remove(part); err != nil && !errors.Is(err, fs.ErrNotExist) {
			continue
		}
		_ = os.Remove(note)
	}
}

// removeTree is os.RemoveAll for a place a send waits, on any drive. The hub makes every name there composed (NFC, as
// a send lists it); macOS's exFAT then lists an accented name decomposed and won't remove it by that spelling, only by
// the one it was made with, though it finds it by either. os.RemoveAll removes by the listed names, so an accented
// send stayed where it waited for good, songs and all (the fourth security read's real run, 2026-12-13). Here each
// name that isn't there as listed is removed by its other spellings.
//
// Like os.RemoveAll it never follows a link: everything is done inside the folder that holds p (os.Root), each folder
// is emptied through its own handle, and a folder is emptied only if it is the one that was looked at. A folder
// swapped for a link mid-way leads nowhere; before, a removal by path went through such a link into the music folder
// (the navigator's short check, 2026-12-13).
func removeTree(p string) error {
	dir, err := os.OpenRoot(filepath.Dir(p))
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer dir.Close()
	return removeIn(dir, filepath.Base(p))
}

// errFolderSwapped: a folder was something else by the time it was opened; it is left as it is.
var errFolderSwapped = errors.New("a folder changed while it was being removed")

// removeIn removes name (one path part, never a path) from the folder dir holds, and everything under it.
func removeIn(dir *os.Root, name string) error {
	info, err := dir.Lstat(name)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	var first error
	if info.IsDir() {
		first = emptyFolderIn(dir, name, info)
	}
	if err := removeSpelledIn(dir, name); err != nil && first == nil {
		first = err
	}
	return first
}

// emptyFolderIn removes everything in the folder name, which was looked at as info: opened through dir, and only if
// it is still that folder (never one a link leads to).
func emptyFolderIn(dir *os.Root, name string, info fs.FileInfo) error {
	sub, err := dir.OpenRoot(name)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer sub.Close()
	if at, err := sub.Stat("."); err != nil || !os.SameFile(info, at) {
		return errFolderSwapped
	}
	f, err := sub.Open(".")
	if err != nil {
		return err
	}
	entries, err := f.ReadDir(-1)
	f.Close()
	var first error
	if err != nil {
		first = err
	}
	for _, e := range entries {
		if err := removeIn(sub, e.Name()); err != nil && first == nil {
			first = err
		}
	}
	return first
}

// removeName removes one file, link or empty folder, name, from the folder dir holds (a test stands in for a drive's
// ways).
var removeName = func(dir *os.Root, name string) error { return dir.Remove(name) }

// removeSpelledIn removes the one file, link or empty folder name from dir by its name as given, else composed, else
// decomposed (a spelling of one path part is still one path part), else by a plain name it is first renamed to: macOS's
// exFAT removes a name only by the spelling it was made with, and a name mixing the two (one accent composed, another
// not) is neither, while a rename finds it by any (seen on a real exFAT image, 2026-12-16; BUG-1404, card 1567). Gone
// already (as the Mac's "._" note goes with its file) is done.
func removeSpelledIn(dir *os.Root, name string) error {
	err := removeName(dir, name)
	if err == nil || !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	for _, spelled := range []string{norm.NFC.String(name), norm.NFD.String(name)} {
		if spelled == name {
			continue
		}
		if e := removeName(dir, spelled); e == nil || !errors.Is(e, fs.ErrNotExist) {
			return e
		}
	}
	if _, serr := dir.Lstat(name); errors.Is(serr, fs.ErrNotExist) {
		return nil
	}
	var tag [8]byte
	if _, rerr := rand.Read(tag[:]); rerr == nil {
		plain := ".cassette-gone-" + hex.EncodeToString(tag[:])
		if dir.Rename(name, plain) == nil {
			return removeName(dir, plain)
		}
	}
	return err
}

// sameFile: the same bytes.
func sameFile(a, b string) bool {
	ha, errA := fileSum(a)
	hb, errB := fileSum(b)
	return errA == nil && errB == nil && bytes.Equal(ha, hb)
}

// fileSumHex is a file's SHA-256 in hex, "" when it can't be read.
func fileSumHex(p string) string {
	if s, err := fileSum(p); err == nil {
		return hex.EncodeToString(s)
	}
	return ""
}

func fileSum(p string) ([]byte, error) {
	f, err := os.Open(p)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return nil, err
	}
	return h.Sum(nil), nil
}

// sweepSends forgets sends that haven't moved for sendStagingFor and that nobody is using, throws their staging away,
// and throws away any staging folder no send owns (a hub that stopped mid-send). A big send over slow Wi-Fi keeps
// going as long as its files keep arriving.
func sweepSends() {
	sendBatches.Lock()
	for id, b := range sendBatches.m {
		if !b.mu.TryLock() {
			continue
		}
		if time.Since(b.touched) < sendStagingFor {
			b.mu.Unlock()
			continue
		}
		_ = removeTree(b.staging)
		b.mu.Unlock()
		delete(sendBatches.m, id)
	}
	owned := map[string]bool{}
	for id := range sendBatches.m {
		owned[id] = true
	}
	sendBatches.Unlock()
	// only the places sends waited in this run, and only until they are empty: the sweep chooses nothing and makes
	// nothing, and a main computer nobody sends to touches no drive (the third security read, 2026-12-13)
	stagingRoot.Lock()
	roots := make([]string, 0, len(stagingRoot.used))
	for root := range stagingRoot.used {
		roots = append(roots, root)
	}
	stagingRoot.Unlock()
	for _, root := range roots {
		if sweepStaging(root, owned) {
			stagingRoot.Lock()
			delete(stagingRoot.used, root)
			stagingRoot.Unlock()
		}
	}
}

// sweepStagingAtStart throws away every send a hub that stopped left in either place a send may wait, and every copy
// it left on its way into the music folder (sweepSendParts). It runs before the Wi-Fi gateway opens, so no send of
// this run is there yet (the third security read, 2026-12-13), and it chooses and makes nothing.
func sweepStagingAtStart() {
	for _, root := range stagingCandidates(filepath.Clean(sidecarMusicDir), filepath.Clean(sidecarDataDir)) {
		sweepStaging(root, nil)
	}
	sweepSendParts()
	takeBackHalfLanded() // a commit the hub stopped in the middle of (send-journal.go)
}

// startSendSweeps runs sweepSends every interval on the main computer, so a send nobody committed goes within an hour
// and a bit even when nobody asks ready or begin (the security read, 2026-12-13). stop ends it and waits for it.
func startSendSweeps(every time.Duration) (stop func()) {
	done, stopped := make(chan struct{}), make(chan struct{})
	go func() {
		defer close(stopped)
		t := time.NewTicker(every)
		defer t.Stop()
		for {
			select {
			case <-done:
				return
			case <-t.C:
				if !satelliteOn.Load() {
					sweepSends()
				}
			}
		}
	}()
	var once sync.Once
	return func() { once.Do(func() { close(done); <-stopped }) }
}

// sweepStaging throws away every send folder under root that no send owns, and a place test left by a stop; empty says
// nothing is left in root (or root isn't there). Only names the hub makes there are touched: a send's folder (its
// id), the Mac's note beside it on a drive like exFAT ("._" and the id), and a place test. Anything else stays
// (the fourth security read, 2026-12-13: a Cassette folder inside a place a send waits would have been thrown away).
func sweepStaging(root string, owned map[string]bool) (empty bool) {
	entries, err := os.ReadDir(root)
	if err != nil {
		return os.IsNotExist(err)
	}
	empty = true
	for _, e := range entries {
		name := e.Name()
		id := strings.TrimPrefix(name, "._")
		probe := strings.HasPrefix(name, ".probe-") && e.Type().IsRegular()
		if !probe && !sendBatchPattern.MatchString(id) {
			empty = false
			continue
		}
		if owned[id] {
			empty = false
			continue
		}
		if probe {
			// one being made now is never a minute old (stagingWorks)
			if info, err := e.Info(); err == nil && time.Since(info.ModTime()) < time.Minute {
				empty = false
				continue
			}
		}
		// a send that began after the list of sends was read has its folder here by now: asked again, just before
		// (the fourth security read, 2026-12-13: one was thrown away, and the receiving computer let its rip go)
		if !probe && lookupSend(id) != nil {
			empty = false
			continue
		}
		if removeTree(filepath.Join(root, name)) != nil {
			empty = false
		}
	}
	return empty
}

// lanSendDoor is the main computer's side of a send, reached only through the Wi-Fi gateway (lan-tls.go).
func lanSendDoor(navidrome *url.URL, w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	answer := func(code int, body map[string]any) {
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(body)
	}
	refuse := func(err error) {
		code := http.StatusInternalServerError
		var sr sendRefusal
		if errors.As(err, &sr) {
			code = sr.code
		}
		answer(code, map[string]any{"ok": false, "error": err.Error()})
	}
	if r.TLS == nil {
		refuse(refusal(http.StatusForbidden, "encrypted only"))
		return
	}
	if asSpare() {
		refuse(refusal(http.StatusConflict, "this computer isn't the main one"))
		return
	}
	if !lanSignedIn(r.Context(), navidrome, r.URL.Query()) {
		refuse(refusal(http.StatusUnauthorized, "sign in to this computer's music first"))
		return
	}
	if !senderAllowed(r) {
		refuse(refusal(http.StatusForbidden, "only this account's own computers can send it music"))
		return
	}
	door := strings.TrimPrefix(r.URL.Path, sendDoorPrefix)
	// a door that writes into the music folder, or says it will, waits while the folder moves and refuses while its
	// drive is away (musicFolderReady, as the drop-in door): nothing lands on this computer's own disk under the drive's
	// name. What became of a send, and calling one off, are always answered.
	if door != "outcome" && door != "abort" {
		if folderMoveActive() {
			refuse(refusal(http.StatusConflict, "the Cassette folder is moving"))
			return
		}
		if !musicFolderHere() {
			refuse(refusal(http.StatusServiceUnavailable, "the Cassette folder's drive isn't connected"))
			return
		}
	}
	if door == "ready" {
		if r.Method != http.MethodGet {
			refuse(refusal(http.StatusMethodNotAllowed, "GET only"))
			return
		}
		sweepSends()
		if sendStagingRoot() == "" {
			refuse(refusal(http.StatusServiceUnavailable, "this computer can't take music on its music drive"))
			return
		}
		if sendFreeBytes(sidecarMusicDir) < 0 {
			refuse(refusal(http.StatusServiceUnavailable, "this computer can't tell how much room its music drive has"))
			return
		}
		// "covers": this computer takes an album folder's cover beside its songs (send-cover.go, BUG-1613)
		answer(http.StatusOK, map[string]any{"ok": true, "version": buildVersion, "covers": true})
		return
	}
	batch := r.URL.Query().Get("batch")
	if !sendBatchPattern.MatchString(batch) {
		refuse(refusal(http.StatusBadRequest, "batch required"))
		return
	}
	if door == "outcome" {
		state, res := sendOutcome(batch)
		answer(http.StatusOK, map[string]any{"ok": true, "state": state, "result": res})
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		refuse(refusal(http.StatusMethodNotAllowed, "POST only"))
		return
	}
	switch door {
	case "begin":
		var req struct {
			Files []sendEntry `json:"files"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&req); err != nil {
			refuse(refusal(http.StatusBadRequest, "a list of files, please"))
			return
		}
		sweepSends()
		skip, err := beginSend(batch, req.Files)
		if err != nil {
			refuse(err)
			return
		}
		answer(http.StatusOK, map[string]any{"ok": true, "skip": skip})
	case "upload":
		if err := uploadSend(batch, r.URL.Query().Get("path"), r.Body); err != nil {
			refuse(err)
			return
		}
		answer(http.StatusOK, map[string]any{"ok": true})
	case "commit":
		res, err := commitSend(batch)
		if err != nil {
			refuse(err)
			return
		}
		answer(http.StatusOK, map[string]any{"ok": true, "result": res})
	case "abort":
		if err := abortSend(batch); err != nil {
			refuse(err)
			return
		}
		answer(http.StatusOK, map[string]any{"ok": true})
	default:
		http.NotFound(w, r)
	}
}

// ─── The receiving computer: is the main one sure to take it, and the sending ─

// redactURLError takes the query (the main computer's signed music login) out of an error that names an address, so
// it never reaches a log or the window (the security read of 2026-12-13).
func redactURLError(err error) error {
	var ue *url.Error
	if errors.As(err, &ue) {
		if i := strings.IndexByte(ue.URL, '?'); i >= 0 {
			c := *ue
			c.URL = ue.URL[:i] + "?…"
			return &c
		}
	}
	return err
}

// sendURL is a door on the main computer's gateway, signed the way restURL signs a Subsonic call.
func (l *mainLink) sendURL(door string, q url.Values) string {
	if q == nil {
		q = url.Values{}
	}
	salt := newUUID()[:12]
	q.Set("u", l.user)
	q.Set("t", subsonicToken(l.pass, salt))
	q.Set("s", salt)
	q.Set("v", "1.16.1")
	q.Set("c", satelliteClientName)
	return l.base + sendDoorPrefix + door + "?" + q.Encode()
}

// satSendKey is this computer's own send key, from its last role ask (the cloud's, for this computer only); "" while
// it has none.
var satSendKey = func() string {
	satMu.Lock()
	f, at := satLive.Facts, satLive.FactsAt
	satMu.Unlock()
	if f == nil || time.Since(at) > 10*time.Minute {
		var err error
		if f, err = askRole(); err != nil {
			return ""
		}
	}
	return f.SendKey
}

// errNoAnswer marks a call to the main computer that never got an answer (no connection, or no reply in time), as
// against one it answered with a refusal.
type errNoAnswer struct{ err error }

func (e errNoAnswer) Error() string { return e.err.Error() }
func (e errNoAnswer) Unwrap() error { return e.err }

// errNotPinned: the main computer's address isn't encrypted and checked against its key, so the send key isn't shown.
var errNotPinned = errors.New("the main computer's address isn't encrypted and checked, so this computer won't send to it")

// sendCall asks one of the main computer's send doors, naming this computer and showing its key, and reads the JSON
// answer. Only over the encrypted gateway whose key the cloud pinned (theMain); never plain, where the key would cross
// the Wi-Fi readable (the security read, 2026-12-13). An answer that isn't ok is an error; no answer at all is an
// errNoAnswer.
func (l *mainLink) sendCall(method, door string, q url.Values, body io.Reader, timeout time.Duration) (map[string]any, error) {
	if !l.pinned || !strings.HasPrefix(l.base, "https://") {
		return nil, errNotPinned
	}
	key := satSendKey()
	if key == "" {
		return nil, errors.New("this computer has no send key yet")
	}
	req, err := http.NewRequest(method, l.sendURL(door, q), body)
	if err != nil {
		return nil, redactURLError(err)
	}
	req.Header.Set(sendComputerHeader, computerID)
	req.Header.Set(sendKeyHeader, key)
	if body != nil {
		req.Header.Set("Content-Type", "application/octet-stream")
	}
	client := l.client
	if timeout > 0 {
		c := *l.client
		c.Timeout = timeout
		client = &c
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, errNoAnswer{redactURLError(err)}
	}
	defer resp.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&out)
	if resp.StatusCode != http.StatusOK || out["ok"] != true {
		why, _ := out["error"].(string)
		if why == "" {
			why = fmt.Sprintf("HTTP %d", resp.StatusCode)
		}
		return out, fmt.Errorf("%s: %s", door, why)
	}
	return out, nil
}

var sendReady struct {
	sync.Mutex
	ok     bool
	at     time.Time
	asking bool
}

// satCanSend is whether the main computer said, within the last minute, that it will take this computer's music: it
// answered, it is new enough to have the doors, it knows this computer's key, and it can stage on its music drive. It
// never makes the window wait: a stale answer starts a new ask in the background and stands, or is false, meanwhile.
func satCanSend() bool {
	if !satelliteOn.Load() {
		return false
	}
	sendReady.Lock()
	ok, at, asking := sendReady.ok, sendReady.at, sendReady.asking
	stale := time.Since(at) >= sendReadyFor
	if stale && !asking {
		sendReady.asking = true
	}
	sendReady.Unlock()
	if stale && !asking {
		go askSendReady()
	}
	return ok && time.Since(at) < 2*sendReadyFor
}

// satSureNow asks the main computer right now, for a send about to start: a sure answer is a fresh one.
func satSureNow() bool {
	if !satelliteOn.Load() {
		return false
	}
	return askSendReady()
}

func askSendReady() bool {
	ok := false
	if link, err := theMain(); err == nil {
		_, err := link.sendCall(http.MethodGet, "ready", nil, nil, 5*time.Second)
		ok = err == nil
	}
	sendReady.Lock()
	sendReady.ok, sendReady.at, sendReady.asking = ok, time.Now(), false
	sendReady.Unlock()
	return ok
}

// sendFile is one file to send: where it is on this computer, where it goes under the main computer's music folder,
// and its size.
type sendFile struct {
	src  string
	rel  string
	size int64
}

// sendJob is how far the one send in progress has got, for the window (/api/send/status).
type sendJob struct {
	Phase   string `json:"phase"` // idle | sending | done | error
	Album   string `json:"album,omitempty"`
	Done    int    `json:"done"`
	Total   int    `json:"total"`
	Landed  int    `json:"landed"`
	Already int    `json:"already"`
	Kept    int    `json:"kept"`
	Error   string `json:"error,omitempty"`
	At      string `json:"at,omitempty"`
}

var sendState struct {
	sync.Mutex
	job sendJob
}

func setSendJob(mutate func(j *sendJob)) {
	sendState.Lock()
	mutate(&sendState.job)
	sendState.job.At = time.Now().UTC().Format(time.RFC3339Nano)
	sendState.Unlock()
}

func newSendBatch() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// sendToMain sends files to the main computer as one send. errSendUnsure when the main computer's answer to the commit
// never came and asking didn't tell.
func sendToMain(files []sendFile, progress func(done int)) (sendResult, error) {
	if len(files) == 0 {
		return sendResult{}, errors.New("no music in it")
	}
	link, err := theMain()
	if err != nil {
		return sendResult{}, redactURLError(err)
	}
	return sendVia(link, files, progress)
}

// sendVia is sendToMain over a given link: the list first (the main computer says what it already has), each file it
// doesn't, then the commit. A failure before the commit calls the send off; a commit the main computer refused is called
// off too; a commit whose answer never came is asked about (sendOutcome), never called off while it may be running.
func sendVia(link *mainLink, files []sendFile, progress func(done int)) (sendResult, error) {
	batch := newSendBatch()
	q := func(extra ...string) url.Values {
		v := url.Values{"batch": {batch}}
		for i := 0; i+1 < len(extra); i += 2 {
			v.Set(extra[i], extra[i+1])
		}
		return v
	}
	abort := func() { _, _ = link.sendCall(http.MethodPost, "abort", q(), nil, 30*time.Second) }
	// each album folder's own cover goes along, to a main computer that takes covers (send-cover.go, BUG-1613); the
	// progress the window shows counts the songs
	songs := len(files)
	if mainTakesCovers(link) {
		files = append(append([]sendFile(nil), files...), folderCoversFor(files)...)
	}
	list := make([]sendEntry, len(files))
	for i, f := range files {
		sum := fileSumHex(f.src)
		if sum == "" {
			return sendResult{}, fmt.Errorf("couldn't read %s", f.rel)
		}
		list[i] = sendEntry{Path: f.rel, Size: f.size, Sum: sum}
	}
	body, _ := json.Marshal(map[string]any{"files": list})
	out, err := link.sendCall(http.MethodPost, "begin", q(), bytes.NewReader(body), time.Minute)
	if err != nil {
		return sendResult{}, err
	}
	skip, _ := out["skip"].(map[string]any)
	for i, f := range files {
		if _, has := skip[f.rel]; !has {
			file, err := os.Open(f.src)
			if err != nil {
				abort()
				return sendResult{}, err
			}
			_, err = link.sendCall(http.MethodPost, "upload", q("path", f.rel), file, 0)
			_ = file.Close()
			if err != nil {
				abort()
				return sendResult{}, err
			}
		}
		if progress != nil && i < songs {
			progress(i + 1)
		}
	}
	out, err = link.sendCall(http.MethodPost, "commit", q(), nil, sendCommitWait)
	if err == nil {
		return resultOf(out["result"]), nil
	}
	if why, _ := out["error"].(string); why == sendUnsureWhy {
		return sendResult{}, errSendUnsure
	}
	var none errNoAnswer
	if !errors.As(err, &none) {
		abort()
		return sendResult{}, err
	}
	// no answer: ask what became of it, for a while
	for deadline := time.Now().Add(sendOutcomeWait); time.Now().Before(deadline); time.Sleep(sendOutcomeStep) {
		o, err := link.sendCall(http.MethodGet, "outcome", q(), nil, 15*time.Second)
		if err != nil {
			continue
		}
		switch o["state"] {
		case "committed":
			return resultOf(o["result"]), nil
		case "none", "unsure":
			// "unsure": the commit stopped and couldn't take back what it moved in.
			// the main computer has no record of the send: its hub stopped, crashed, updated or lost its drive while it
			// may have been moving songs in, and only a running commit can take them back. Not sure, never "nothing landed"
			// (the security read, 2026-12-13).
			return sendResult{}, errSendUnsure
		case "staged", "failed", "aborted":
			abort()
			return sendResult{}, fmt.Errorf("commit: %v", o["state"])
		}
	}
	return sendResult{}, errSendUnsure
}

func resultOf(v any) sendResult {
	var res sendResult
	if b, err := json.Marshal(v); err == nil {
		_ = json.Unmarshal(b, &res)
	}
	return res
}

// sendFilesFor is what a drop sends: every library audio file under the dropped places, a folder's under its own name,
// a lone file at the top, as the drop-in door lays out a browser's drop, each name cleaned for every computer the main
// one could be (two that clean to one name are told apart). Hidden files and anything not music are left; more than
// one send takes is errSendTooMuch.
func sendFilesFor(paths []string) ([]sendFile, error) {
	var out []sendFile
	seen := map[string]bool{}
	used := map[string]bool{}
	tooMuch := false
	add := func(src, rel string) {
		if seen[src] || !isLibraryAudio(src) {
			return
		}
		info, err := os.Stat(src)
		if err != nil || !info.Mode().IsRegular() {
			return
		}
		seen[src] = true
		if len(out) >= sendMaxFiles {
			tooMuch = true
			return
		}
		clean := cleanSendRel(rel)
		if clean == "" {
			return
		}
		for n := 2; used[strings.ToLower(clean)]; n++ {
			ext := filepath.Ext(clean)
			clean = fmt.Sprintf("%s %d%s", strings.TrimSuffix(cleanSendRel(rel), ext), n, ext)
		}
		used[strings.ToLower(clean)] = true
		out = append(out, sendFile{src: src, rel: clean, size: info.Size()})
	}
	for _, p := range paths {
		info, err := os.Stat(p)
		if err != nil {
			continue
		}
		if !info.IsDir() {
			add(p, filepath.Base(p))
			continue
		}
		parent := filepath.Dir(p)
		_ = filepath.WalkDir(p, func(q string, d fs.DirEntry, err error) error {
			if err != nil {
				return nil
			}
			if tooMuch {
				return filepath.SkipAll
			}
			if strings.HasPrefix(d.Name(), ".") && q != p {
				if d.IsDir() {
					return filepath.SkipDir
				}
				return nil
			}
			if d.Type().IsRegular() {
				if rel, err := filepath.Rel(parent, q); err == nil {
					add(q, rel)
				}
			}
			return nil
		})
		if tooMuch {
			break
		}
	}
	if tooMuch {
		return nil, errSendTooMuch
	}
	sort.Slice(out, func(i, j int) bool { return out[i].rel < out[j].rel })
	return out, nil
}

// sendAlbumName is what a send is called before the main computer has read it: the one folder dropped, else "".
func sendAlbumName(files []sendFile) string {
	if len(files) == 0 {
		return ""
	}
	top := strings.SplitN(files[0].rel, "/", 2)[0]
	for _, f := range files[1:] {
		if strings.SplitN(f.rel, "/", 2)[0] != top {
			return ""
		}
	}
	return strings.TrimSuffix(top, filepath.Ext(top))
}

// handleSendPaths is POST /api/send/paths {paths}: the window's drop or picked files on a receiving computer, sent home.
// Refused unless the main computer says, right now, that it will take them; one send at a time.
func handleSendPaths(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	refuse := func(code int, why string) {
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]any{"ok": false, "error": why})
	}
	if !satelliteOn.Load() {
		refuse(http.StatusConflict, "This is the main computer.")
		return
	}
	var req struct {
		Paths []string `json:"paths"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil || len(req.Paths) == 0 || len(req.Paths) > sendMaxFiles {
		refuse(http.StatusBadRequest, "paths required")
		return
	}
	files, err := sendFilesFor(req.Paths)
	if errors.Is(err, errSendTooMuch) {
		refuse(http.StatusRequestEntityTooLarge, "TOO_MUCH")
		return
	}
	if len(files) == 0 {
		refuse(http.StatusBadRequest, "There's no music in that.")
		return
	}
	sendState.Lock()
	busy := sendState.job.Phase == "sending"
	if !busy {
		sendState.job = sendJob{Phase: "sending", Album: sendAlbumName(files), Total: len(files), At: time.Now().UTC().Format(time.RFC3339Nano)}
	}
	sendState.Unlock()
	if busy {
		refuse(http.StatusConflict, "Music is already on its way.")
		return
	}
	if !satSureNow() {
		setSendJob(func(j *sendJob) { *j = sendJob{Phase: "idle"} })
		refuse(http.StatusConflict, "NOT_SURE")
		return
	}
	go func() {
		res, err := sendToMain(files, func(done int) { setSendJob(func(j *sendJob) { j.Done = done }) })
		setSendJob(func(j *sendJob) {
			if err != nil {
				log.Printf("send: a drop didn't go to the main computer: %v", err)
				j.Phase, j.Error = "error", "didn't send"
				if errors.Is(err, errSendUnsure) {
					j.Error = "unsure"
				}
				return
			}
			j.Phase, j.Done, j.Landed, j.Already, j.Kept = "done", j.Total, res.Landed, res.Already, res.Kept
		})
	}()
	w.WriteHeader(http.StatusAccepted)
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "total": len(files), "album": sendAlbumName(files)})
}

// handleSendStatus is GET /api/send/status: the send in progress, or the last one's end.
func handleSendStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	sendState.Lock()
	job := sendState.job
	sendState.Unlock()
	if job.Phase == "" {
		job.Phase = "idle"
	}
	_ = json.NewEncoder(w).Encode(job)
}

// sendTreeHome sends the music under root to the main computer, each file at its place under root (a rip's
// "<artist>/<album>/..."), as one send: the songs, and the cover beside them to a main computer that takes covers
// (sendVia; sentRipCover put it there). The rip's own send (finalizeSentRip).
func sendTreeHome(root string) (sendResult, error) { return sendToMain(treeFiles(root), nil) }

// treeFiles is every song under root, as a send.
func treeFiles(root string) []sendFile {
	var files []sendFile
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || !d.Type().IsRegular() || !isLibraryAudio(p) || strings.HasPrefix(d.Name(), ".") {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return nil
		}
		if rel, err := filepath.Rel(root, p); err == nil {
			if clean := cleanSendRel(rel); clean != "" {
				files = append(files, sendFile{src: p, rel: clean, size: info.Size()})
			}
		}
		return nil
	})
	sort.Slice(files, func(i, j int) bool { return files[i].rel < files[j].rel })
	return files
}

// sendRipHome is the rip's send (sendTreeHome); a variable so a test can stand in for the main computer's answer.
var sendRipHome = sendTreeHome

// sendOutRoot is where a receiving computer rips before it sends: its own data folder, never its music folders.
func sendOutRoot() string { return filepath.Join(sidecarDataDir, "send-out") }

// keepOnlyRip empties the rip folder of everything but one album's folder: a rip of the same disc again (after a Stop)
// carries on past the songs it already has, as on the main computer; any other disc starts clean.
func keepOnlyRip(root, keep string) {
	keep = filepath.Clean(keep)
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil || p == root {
			return nil
		}
		p = filepath.Clean(p)
		if p == keep || strings.HasPrefix(keep, p+string(filepath.Separator)) {
			return nil // keep itself, or a folder on the way to it
		}
		if strings.HasPrefix(p, keep+string(filepath.Separator)) {
			return filepath.SkipDir
		}
		_ = os.RemoveAll(p)
		if d.IsDir() {
			return filepath.SkipDir
		}
		return nil
	})
}

// ripOnDisk marks a song the rip counts as done but whose file isn't in the rip folder as not ripped.
func ripOnDisk(prog *RipProgress, rel *MatchedRelease) {
	dir := prog.LandedDir
	if dir == "" && rel != nil {
		dir = albumDir(rel)
	}
	for i := range prog.Tracks {
		if prog.Tracks[i].State != "done" {
			continue
		}
		if rel == nil || i >= len(rel.Tracks) || !fileNonEmpty(landedPath(dir, rel, rel.Tracks[i])) {
			prog.Tracks[i].State, prog.Tracks[i].Error = "error", "Not on this computer any more."
		}
	}
}

// mainOrSending lets a receiving computer rip when the main computer says, right now, that it will take the rip
// (finalizeSentRip sends it home); otherwise it is mainOnly's refusal, as before.
func mainOrSending(next http.HandlerFunc) http.HandlerFunc {
	refused := mainOnly(next)
	return func(w http.ResponseWriter, r *http.Request) {
		if satelliteOn.Load() && satSureNow() {
			next(w, r)
			return
		}
		refused(w, r)
	}
}

// satelliteReset: on a receiving computer the disc-gone signal always lands (it changes nothing but the rip's state);
// elsewhere it is mainOnly's, as before. The rip waiting here goes only once handleRipReset has checked the disc is
// really gone (dropRipHere): a drive winding down says "gone" too, and a rip still on screen after one must still have
// its songs (the security read, 2026-12-13).
func satelliteReset(next http.HandlerFunc) http.HandlerFunc {
	refused := mainOnly(next)
	return func(w http.ResponseWriter, r *http.Request) {
		if !satelliteOn.Load() {
			refused(w, r)
			return
		}
		next(w, r)
	}
}

// dropRipHere throws away a receiving computer's rip that can't be finished now: the disc is gone, or the person
// started over.
func dropRipHere() {
	if satelliteOn.Load() && !ripActive.Load() {
		_ = os.RemoveAll(sendOutRoot())
	}
}

// finalizeSentRip is a receiving computer's end of a rip: every song goes to the main computer as one send. Its copy
// here goes once the main computer has answered, either way: kept only when the commit's answer never came (then the
// next rip or the hub's next start empties it). A rip missing songs waits for its retries. A song counts as ripped only
// when its file is here (ripOnDisk): a retry after the folder went would otherwise send one song as the album (the
// security read, 2026-12-13).
func finalizeSentRip(prog *RipProgress, rel *MatchedRelease) {
	progUpdate(prog, func() {
		ripOnDisk(prog, rel)
		prog.CompletedTracks = countTracksInState(prog, "done")
	})
	main := notMain()
	if main == "" {
		main = "your main computer"
	}
	defer clearRipMarker()
	switch {
	case prog.CompletedTracks == 0:
		_ = os.RemoveAll(sendOutRoot())
		progUpdate(prog, func() { prog.State = "error"; prog.Message = "Nothing was ripped." })
		return
	case prog.CompletedTracks < prog.TrackCount:
		progUpdate(prog, func() {
			prog.State = "incomplete"
			prog.Message = incompleteMessage(prog) + " It goes to " + main + " once every song is ripped."
		})
		return
	}
	progUpdate(prog, func() { prog.State = "registering"; prog.Message = "Sending to " + main + "…" })
	// the disc's own cover goes beside the songs, found the way a rip on the main computer finds it (BUG-1613)
	ripDir := prog.LandedDir
	if ripDir == "" && rel != nil {
		ripDir = albumDir(rel)
	}
	sentRipCover(ripDir, rel)
	res, err := sendRipHome(sendOutRoot())
	if !errors.Is(err, errSendUnsure) {
		_ = os.RemoveAll(sendOutRoot())
	}
	progUpdate(prog, func() {
		prog.Kept = res.Kept
		switch {
		case errors.Is(err, errSendUnsure):
			log.Printf("rip: couldn't tell whether %q reached the main computer", rel.Album)
			prog.State, prog.SendEnd = "error", "unsure"
			prog.Message = fmt.Sprintf("Couldn't tell if %s reached %s. Look there before you rip it again.", rel.Album, main)
		case err != nil:
			log.Printf("rip: couldn't send %q to the main computer: %v", rel.Album, err)
			prog.State, prog.SendEnd = "error", "failed"
			prog.Message = fmt.Sprintf("Couldn't send %s. Rip it on %s.", rel.Album, main)
		case res.Landed == 0 && res.Kept > 0:
			prog.State, prog.SendEnd = "done", "had"
			prog.Message = fmt.Sprintf("%s already has %s, so it kept its own copy.", main, rel.Album)
		case res.Kept > 0:
			prog.State, prog.SendEnd = "done", "sent"
			prog.Message = fmt.Sprintf("Sent to %s. It kept its own copy of %d songs.", main, res.Kept)
		default:
			prog.State, prog.SendEnd = "done", "sent"
			prog.Message = "Sent to " + main + ". A copy comes here next."
		}
	})
}
