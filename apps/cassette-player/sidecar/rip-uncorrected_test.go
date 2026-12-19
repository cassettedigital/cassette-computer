package main

import (
	"encoding/binary"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

// A drive stand-in on which cd-paranoia hangs on the tracks in hang, and macOS's own reader reads every track.
type fallbackDrive struct {
	discPlatform
	hang map[int]bool
}

func (fallbackDrive) enhancedLastTrackBound() (int, int) { return 0, 0 }
func (d fallbackDrive) ripTrackToWAV(position, _ int, wav string) (int, error) {
	if d.hang[position] {
		return 3, errors.New("cd-paranoia stopped answering")
	}
	return 1, os.WriteFile(wav, silentWAV(), 0o644)
}
func (fallbackDrive) ripTrackFallbackToWAV(_ int, wav string) error {
	return os.WriteFile(wav, silentWAV(), 0o644)
}

// silentWAV is a tenth of a second of CD audio, all silence.
func silentWAV() []byte {
	const frames = 4410
	data := frames * 4
	b := make([]byte, 44+data)
	copy(b, "RIFF")
	binary.LittleEndian.PutUint32(b[4:], uint32(36+data))
	copy(b[8:], "WAVEfmt ")
	binary.LittleEndian.PutUint32(b[16:], 16)
	binary.LittleEndian.PutUint16(b[20:], 1)
	binary.LittleEndian.PutUint16(b[22:], 2)
	binary.LittleEndian.PutUint32(b[24:], 44100)
	binary.LittleEndian.PutUint32(b[28:], 44100*4)
	binary.LittleEndian.PutUint16(b[32:], 4)
	binary.LittleEndian.PutUint16(b[34:], 16)
	copy(b[36:], "data")
	binary.LittleEndian.PutUint32(b[40:], uint32(data))
	return b
}

// BUG-1452, card 1642: when cd-paranoia hangs on a track the Mac reads it again through its own CD reader, which has
// no error correction, and nothing said which tracks came that way. The rip panel's track and the album's
// .cassette-rip.json now both mark it; a fresh read clears the mark. (A stand-in drive: no disc is read.)
func TestATrackReadWithoutErrorCorrectionIsMarked(t *testing.T) {
	if _, err := exec.LookPath(flacBin); err != nil {
		t.Skip("no flac here")
	}
	prevOS := discOS
	discOS = fallbackDrive{hang: map[int]bool{2: true}}
	t.Cleanup(func() { discOS = prevOS })

	rel := &MatchedRelease{Album: "Album", AlbumArtist: "Artist", TrackCount: 2, Tracks: []RippedTrackMeta{
		{Position: 1, Title: "One", Artist: "Artist"}, {Position: 2, Title: "Two", Artist: "Artist"},
	}}
	prog := matchedProgress(rel, nil)
	dest := filepath.Join(t.TempDir(), "Artist", "Album")
	if err := os.MkdirAll(dest, 0o755); err != nil {
		t.Fatal(err)
	}
	ripTrackSet(prog, rel, []int{0, 1}, dest, t.TempDir(), false)

	if prog.Tracks[0].State != "done" || prog.Tracks[1].State != "done" {
		t.Fatalf("tracks didn't land: %+v", prog.Tracks)
	}
	if prog.Tracks[0].Uncorrected || !prog.Tracks[1].Uncorrected {
		t.Fatalf("marks %v %v, want only track 2 marked", prog.Tracks[0].Uncorrected, prog.Tracks[1].Uncorrected)
	}
	rec := buildCompletenessRecord(prog, rel, true)
	if len(rec.UncorrectedPositions) != 1 || rec.UncorrectedPositions[0] != 2 {
		t.Fatalf("the album's record lists %v as read without error correction, want [2]", rec.UncorrectedPositions)
	}

	// read again (a retry or a repair): the mark goes with the old read
	setTrack(prog, 1, "ripping", 0, "")
	if prog.Tracks[1].Uncorrected {
		t.Fatal("a fresh read kept the old read's mark")
	}
}
