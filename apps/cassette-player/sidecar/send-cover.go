// An album sent from another of the account's computers lands with its cover (BUG-1613, card #1903).
//
// A send used to carry songs only, and the main computer was left to find the cover itself the way it does for any
// folder added there: the art inside the songs, else the cloud's copy of the album the person's library resolves to.
// A rip on a receiving computer has neither: it is sent before any of the rip's cover steps run, and its songs carry no
// picture, and the cloud has not heard of the album seconds after it lands, so the folder stayed bare (and the miss was
// held for a day). The founder's Trouble Will Find Me, 2026-12-19.
//
// Now, in order of preference:
//
//  1. The sender's own cover travels with the songs. A dropped folder's cover.<ext>, folder.<ext> or front.<ext>
//     picture goes as it is, its own name and its own bytes (the person's picture, kept at its original; never a
//     ladder size). A rip on a receiving computer first puts its disc's own cover in its rip folder, the same steps a
//     rip on the main computer takes (sentRipCover), and that goes along.
//  2. Where the sender had none, the main computer fills the folder as the new arrival it is (the forward rule,
//     docs/reference/CASSETTE_FILE_WRITEBACK.md): the art inside the songs, else the cover of the release the songs
//     name (MUSICBRAINZ_ALBUMID), asked the way a rip asks for its disc's (discOwnCover).
//
// Both reach only a folder the commit itself made, by its own os.Mkdir (makeDirsUnder): a folder that was already on the
// main computer, or that someone else made in the same moment, keeps exactly what it had. A picture already in the
// folder is never replaced, and a cover never lands at the top of the music folder. A sent cover is a JPEG, PNG, GIF or
// WebP whose header decodes as the kind its name says, at most 64 MB, beside FLAC or MP3 songs (an album of only M4A
// files gets no folder art today), and covers count against their own allowance, never one send's songs.
// A Linux main computer can't read a folder's creation time (folder-born_other.go), so it never fills a cover; it
// places only a cover the sender brought.
//
// A main computer says it takes covers in its ready answer ("covers": true); a receiving computer sends one only to a
// main computer that said so, as an older main computer refuses a send that lists anything but songs.

package main

import (
	"bufio"
	"errors"
	"fmt"
	"image"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"golang.org/x/text/unicode/norm"
)

// sendMaxCoverBytes bounds one sent cover, and sendMaxCoverTotal every cover of one send. Neither counts against one
// send's songs (sendMaxFiles, sendMaxBytes): a drop the window takes is never refused for its covers. A cover past
// either stays behind on the receiving computer, and the main computer fills that folder instead. Variables so a test
// can shrink them.
var (
	sendMaxCoverBytes = int64(64) << 20
	sendMaxCoverTotal = int64(1) << 30
)

// sendCoverExts are the pictures a send carries, by extension, and the format each must decode as: the ones the hub
// can read to the end and check (cover-art.go registers their decoders). A person's cover.tif or cover.heic stays
// behind, and the main computer fills the folder instead.
var sendCoverExts = map[string]string{".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".gif": "gif", ".webp": "webp"}

// isSendCover: a send's place is an album folder's cover picture (cover, folder or front, a picture extension a send
// carries), below the top of the music folder and never hidden.
func isSendCover(rel string) bool {
	rel = filepath.ToSlash(rel)
	base := path.Base(rel)
	_, carried := sendCoverExts[strings.ToLower(path.Ext(base))]
	return carried && path.Dir(rel) != "." && !hiddenRel(rel) && isStemImage(base, coverBaseNames)
}

// sendFolderOf is a send place's folder, as one name whatever its case and accent spelling (as sendFolderKey).
func sendFolderOf(rel string) string {
	return strings.ToLower(norm.NFC.String(path.Dir(filepath.ToSlash(rel))))
}

// pictureAsNamed: the file at p is a picture whose header decodes (image.DecodeConfig, with a size), and its format is
// the one its name says (named is the place it goes by, whose extension is checked). Anything else, a song or a note
// renamed cover.jpg, a PNG called cover.jpg, is refused.
func pictureAsNamed(p, named string) bool {
	want, ok := sendCoverExts[strings.ToLower(filepath.Ext(named))]
	if !ok {
		return false
	}
	f, err := os.Open(p)
	if err != nil {
		return false
	}
	defer f.Close()
	cfg, format, err := image.DecodeConfig(bufio.NewReader(f))
	return err == nil && format == want && cfg.Width > 0 && cfg.Height > 0
}

// landCoverUnder stages one sent cover at rel under root: a picture by its first bytes, at most sendMaxCoverBytes,
// written whole under a hidden name and then moved into place (as landUploadUnder does a song). "" when it landed.
func landCoverUnder(root, rel string, body io.Reader) (reason string) {
	dest, err := safeDestUnder(root, rel)
	if err != nil {
		return "rejected destination: " + err.Error()
	}
	if !isSendCover(rel) {
		return "not a cover: " + rel
	}
	br := bufio.NewReaderSize(body, 1<<16)
	if err := ensureDirUnder(root, dest); err != nil {
		return "could not prepare destination: " + err.Error()
	}
	tmp, note, err := createUploadPart(root, filepath.Dir(dest))
	if err != nil {
		return "could not create temp file: " + err.Error()
	}
	tmpName := tmp.Name()
	defer dropSendPart(tmpName, note)
	n, copyErr := io.Copy(tmp, io.LimitReader(br, sendMaxCoverBytes+1))
	syncErr := tmp.Sync()
	_ = tmp.Close()
	switch {
	case copyErr != nil:
		_ = os.Remove(tmpName)
		return "upload stream error: " + copyErr.Error()
	case syncErr != nil:
		_ = os.Remove(tmpName)
		return "could not flush file: " + syncErr.Error()
	case n > sendMaxCoverBytes || n == 0:
		_ = os.Remove(tmpName)
		return "a cover's size is out of bounds: " + rel
	case !pictureAsNamed(tmpName, rel):
		// read to its header once it is all here, before it takes its name
		_ = os.Remove(tmpName)
		return "not a picture: " + rel
	}
	existed, err := moveNoReplace(tmpName, dest)
	if err != nil {
		_ = os.Remove(tmpName)
		return "could not finalize: " + err.Error()
	}
	if existed {
		_ = os.Remove(tmpName)
	}
	return ""
}

// ─── The receiving computer ──────────────────────────────────────────────────

// mainTakesCovers asks the main computer whether it takes a send's covers: only one that says so in its ready answer.
func mainTakesCovers(link *mainLink) bool {
	out, err := link.sendCall(http.MethodGet, "ready", nil, nil, 15*time.Second)
	if err != nil {
		return false
	}
	takes, _ := out["covers"].(bool)
	return takes
}

// folderCoversFor is each sent album folder's own cover, as a send: the picture already beside the songs on this
// computer (cover, folder or front), at the same place under the main computer's music folder, its own name and bytes.
// One per folder; none for songs at the top of a send; none that isn't a picture or is past sendMaxCoverBytes. Read
// only: nothing on this computer changes.
func folderCoversFor(songs []sendFile) []sendFile {
	type folder struct {
		relDir, srcDir string
		writable       bool
	}
	var order []string
	folders := map[string]*folder{}
	for _, f := range songs {
		relDir := path.Dir(filepath.ToSlash(f.rel))
		if relDir == "." {
			continue // never a cover at the top of the music folder
		}
		key := strings.ToLower(norm.NFC.String(relDir))
		fo := folders[key]
		if fo == nil {
			fo = &folder{relDir: relDir, srcDir: filepath.Dir(f.src)}
			folders[key] = fo
			order = append(order, key)
		}
		// TODO(founder's call): an album of only M4A files gets no folder art today
		// (docs/reference/CASSETTE_FILE_WRITEBACK.md, "An unsupported file must fail out loud"), so no cover is sent
		// for one either; widening that is the founder's decision.
		if isSupportedAudio(f.src) {
			fo.writable = true
		}
	}
	var out []sendFile
	for _, key := range order {
		fo := folders[key]
		if !fo.writable {
			continue
		}
		src := existingFolderCoverPath(fo.srcDir)
		if src == "" {
			continue
		}
		info, err := os.Stat(src)
		if err != nil || !info.Mode().IsRegular() || info.Size() <= 0 || info.Size() > sendMaxCoverBytes {
			continue
		}
		rel := fo.relDir + "/" + cleanSendRel(filepath.Base(src))
		if !isSendCover(rel) || !pictureAsNamed(src, rel) {
			continue
		}
		out = append(out, sendFile{src: src, rel: rel, size: info.Size()})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].rel < out[j].rel })
	// every cover together stays inside one send's cover allowance; past it the rest stay behind, and the songs go
	var total int64
	kept := out[:0]
	for _, c := range out {
		if total+c.size > sendMaxCoverTotal {
			continue
		}
		total += c.size
		kept = append(kept, c)
	}
	return kept
}

// sentRipCover puts a rip's own cover into its rip folder on a receiving computer before it is sent, by the first two
// steps a rip on the main computer takes (rip.go): the art in its files, else the disc's own cover. Only into the rip
// folder in this computer's own data folder, never a music folder; a folder with a cover keeps it.
func sentRipCover(dir string, rel *MatchedRelease) {
	if dir == "" || !pathWithin(sendOutRoot(), dir) {
		return
	}
	if wrote, err := materializeEmbeddedCover(dir); err != nil || wrote || hasFolderCover(dir) {
		return
	}
	if data, mime, ok, _ := ripCoverSource(rel); ok {
		if _, err := writeFolderCover(dir, data, mime); err != nil {
			log.Printf("rip: couldn't put the disc's cover beside the songs to send: %v", err)
		}
	}
}

// ripCoverSource is the disc's own cover (discOwnCover); a variable so a test stands in for the network.
var ripCoverSource = discOwnCover

// ─── The main computer: filling a folder that arrived with no cover ──────────

// arrivedRelease is the album a folder's songs name, read from the first song that names one: its release MBID, album
// and album artist. nil when no song names a release (then the resolver's own fill is all there is).
func arrivedRelease(dir string) *MatchedRelease {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	for _, e := range entries {
		if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		p := filepath.Join(dir, e.Name())
		if !isSupportedAudio(p) {
			continue
		}
		tags, err := readTags(p)
		if err != nil || tags == nil || tags.ReleaseMBID == "" {
			continue
		}
		artist := tags.AlbumArtist
		if artist == "" {
			artist = tags.Artist
		}
		return &MatchedRelease{ReleaseMBID: tags.ReleaseMBID, Album: tags.Album, AlbumArtist: artist}
	}
	return nil
}

// arrivalCoverSource is where a folder that arrived with no cover gets one by its release: the disc's own cover, asked
// the way a rip asks (discOwnCover). A variable so a test stands in for the network.
var arrivalCoverSource = discOwnCover

// fillArrivedCover gives a folder that just arrived a cover when it has none: the art inside its songs, else the cover
// of the release they name. Only a folder the forward rule lets folder art reach (folderArtAllowed); a picture already
// there stays. The write waits for any resolver pass, so the two never both write one. Reports whether it wrote.
func fillArrivedCover(dir string) bool {
	if hasFolderCover(dir) || !folderArtAllowed(dir) {
		return false
	}
	if _, data, mime, err := embeddedCoverInDir(dir); err == nil && len(data) > 0 {
		return writeArrivedCover(dir, data, mime)
	}
	rel := arrivedRelease(dir)
	if rel == nil {
		return false
	}
	data, mime, ok, _ := arrivalCoverSource(rel)
	if !ok {
		return false
	}
	return writeArrivedCover(dir, data, mime)
}

func writeArrivedCover(dir string, data []byte, mime string) bool {
	resolverMu.Lock()
	defer resolverMu.Unlock()
	if hasFolderCover(dir) {
		return false
	}
	wrote, err := writeFolderCover(dir, data, mime)
	if err != nil {
		log.Printf("send: couldn't write the cover for %q: %v", dir, err)
		return false
	}
	return wrote
}

// fillArrivedCovers is fillArrivedCover for each folder a send made; it says how many it wrote, and a written one is
// rescanned so the music server shows it.
func fillArrivedCovers(dirs []string) (wrote int) {
	for _, d := range dirs {
		if fillArrivedCover(d) {
			wrote++
			log.Printf("send: filled the cover for %q, which arrived with none", d)
		}
	}
	if wrote > 0 {
		signalIngest()
	}
	return wrote
}

// afterSendLanded runs fillArrivedCovers in the background; a variable so a test can wait for it.
var afterSendLanded = func(dirs []string) {
	goSafe("send-arrived-covers", func() { fillArrivedCovers(dirs) })
}

// errCoverNotPlaced is a sent cover the commit didn't place: its folder was already here, or already has a picture.
var errCoverNotPlaced = errors.New("cover not placed")

// placeSentCover places one staged cover at dest, only into a folder the commit made and only where no picture is.
func placeSentCover(src, dest string, made map[string]bool, journal *commitJournal, size int64, sum string) error {
	dir := filepath.Dir(dest)
	if !made[filepath.Clean(dir)] || hasFolderCover(dir) {
		return errCoverNotPlaced
	}
	if st, err := os.Lstat(src); err != nil || !st.Mode().IsRegular() {
		return fmt.Errorf("staged cover: %w", fs.ErrNotExist)
	}
	if err := journal.note(journalLine{Cover: dest, Size: size, Sum: sum}); err != nil {
		return err
	}
	existed, err := moveNoReplace(src, dest)
	if err != nil {
		return err
	}
	if existed {
		return errCoverNotPlaced
	}
	return nil
}
