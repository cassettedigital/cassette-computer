// Rung 1, first half: our own copy of MusicBrainz's disc IDs (board card #1891,
// founder 2026-12-19: "Hell yeah, let's do it").
//
// The copy is disccopy.ShardCount small files made monthly from MusicBrainz's core
// dump (cmd/disccopy-build). A disc's file is named by the first two characters of
// its disc ID, so fetching it says only "one of about 300 discs". A hub holding the
// whole set in a folder (Sync only) asks no one at all. A hit is the same evidence as
// musicbrainz.org's own disc ID answer (it is MusicBrainz's data), so it carries the
// same source and confidence; musicbrainz.org is asked only when the copy misses, for
// a pressing added since the copy was made.
//
// Safe before the copy is published: the media host answers 404, this rung records
// "unavailable", and the ladder asks musicbrainz.org exactly as before.

package main

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/cassette/player-sidecar/disccopy"
)

var (
	// discCopyDir is a folder holding the whole copy (Sync only; the proof rig).
	discCopyDir = os.Getenv("CASSETTE_DISC_COPY_DIR")
	// discCopyBase is the address the files are fetched from, one per disc: the
	// media host, where the monthly job (apps/cassette/scripts/disc-copy-job.ts)
	// puts them. CASSETTE_DISC_COPY_URL points elsewhere, or "off" turns the rung off.
	// Before the first copy is published the media host answers 404 and the ladder
	// asks musicbrainz.org exactly as before.
	discCopyBase = discCopyAddress(os.Getenv("CASSETTE_DISC_COPY_URL"))
)

const discCopyDefaultBase = "https://media.cassette.digital/disc-copy/v1/current"

func discCopyAddress(env string) string {
	switch env {
	case "":
		return discCopyDefaultBase
	case "off":
		return ""
	}
	return strings.TrimRight(env, "/")
}

var (
	errDiscCopyOff  = errors.New("disc copy: not set up")
	errDiscCopyMiss = errors.New("disc copy: disc not in our copy")
)

// discCopyTimeout bounds the one fetch so a slow media host never stalls disc
// detection; on a timeout the ladder asks musicbrainz.org as before.
const discCopyTimeout = 5 * time.Second

// lookupDiscCopy is lookupDiscID's twin, answered from our copy: the best release
// (the first whose medium has the TOC's track count, else the first) and all of them.
func lookupDiscCopy(discID string, tocTrackCount int) (best *MatchedRelease, candidates []*MatchedRelease, err error) {
	shard := disccopy.ShardOf(discID)
	if shard < 0 {
		return nil, nil, fmt.Errorf("disc copy: %q is not a disc ID", discID)
	}
	s, err := readDiscCopyShard(shard)
	if err != nil {
		return nil, nil, err
	}
	rels := s.Discs[discID]
	if len(rels) == 0 {
		return nil, nil, errDiscCopyMiss
	}
	for i := range rels {
		candidates = append(candidates, matchedFromCopy(&rels[i], discID))
	}
	best = candidates[0]
	for _, c := range candidates {
		if c.TrackCount == tocTrackCount {
			best = c
			break
		}
	}
	return best, candidates, nil
}

func readDiscCopyShard(shard int) (*disccopy.Shard, error) {
	name := disccopy.ShardName(shard)
	if discCopyDir != "" {
		f, err := os.Open(filepath.Join(discCopyDir, name))
		if err != nil {
			return nil, fmt.Errorf("disc copy: %w", err)
		}
		defer f.Close()
		return disccopy.ReadShard(f)
	}
	if discCopyBase == "" {
		return nil, errDiscCopyOff
	}
	req, err := http.NewRequest(http.MethodGet, discCopyBase+"/"+name, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", mbUserAgent)
	resp, err := (&http.Client{Timeout: discCopyTimeout}).Do(req)
	if err != nil {
		return nil, fmt.Errorf("disc copy: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		return nil, fmt.Errorf("disc copy: media host answered %d", resp.StatusCode)
	}
	return disccopy.ReadShard(resp.Body)
}

// matchedFromCopy builds the same MatchedRelease buildMatchedRelease builds from the
// web service's answer.
func matchedFromCopy(r *disccopy.Release, discID string) *MatchedRelease {
	m := &MatchedRelease{
		ReleaseMBID:      r.Release,
		ReleaseGroupMBID: r.ReleaseGroup,
		Album:            r.Title,
		AlbumArtist:      r.Artist,
		Date:             r.Date,
		DiscID:           discID,
		MediumPos:        r.MediumPos,
		MediumTitle:      r.MediumTitle,
		MediumCount:      r.MediumCount,
		TrackCount:       len(r.Tracks),
	}
	for i, t := range r.Tracks {
		artist := t.Artist
		if artist == "" {
			artist = m.AlbumArtist
		}
		m.Tracks = append(m.Tracks, RippedTrackMeta{
			Position:      i + 1,
			Title:         t.Title,
			Artist:        artist,
			RecordingMBID: t.Recording,
			LengthMs:      t.LengthMs,
		})
	}
	return m
}

// discCopyNegative names a copy miss in the disc's profile: "off" (not set up),
// "not_found" (a pressing newer than our copy, or one MusicBrainz lacks), or
// "unavailable" (the file couldn't be read).
func discCopyNegative(err error) string {
	switch {
	case errors.Is(err, errDiscCopyOff):
		return "off"
	case errors.Is(err, errDiscCopyMiss):
		return "not_found"
	default:
		return "unavailable"
	}
}
