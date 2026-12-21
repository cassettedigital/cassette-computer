// Package disccopy is the file format of Cassette's own copy of MusicBrainz's CD
// fingerprints (board card #1891, founder 2026-12-19). One definition, used by the
// builder (cmd/disccopy-build, which reads MusicBrainz's core dump) and by the hub's
// rip ladder (which reads one file when a CD goes in, or the whole set on Sync only).
//
// The copy is ShardCount files. A disc lands in the file named by the first two
// characters of its MusicBrainz disc ID, so fetching one file says only "one of
// about 300 discs". Each file is gzip'd JSON: a Shard.
//
// MusicBrainz core data is CC0.
package disccopy

import (
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
)

// Version is the format number. A reader refuses a shard of another version.
const Version = 1

// ShardCount is the number of files in a copy: 64 x 64, one per pair of leading
// disc ID characters.
const ShardCount = 64 * 64

// discIDAlphabet is MusicBrainz's disc ID alphabet: base64 with '.', '_' in
// place of '+', '/' ('-' is padding and never leads).
const discIDAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._"

func charIndex(c byte) int {
	for i := 0; i < len(discIDAlphabet); i++ {
		if discIDAlphabet[i] == c {
			return i
		}
	}
	return -1
}

// ShardOf returns the shard number (0..ShardCount-1) for a disc ID, or -1 when the
// ID is not a MusicBrainz disc ID.
func ShardOf(discID string) int {
	if len(discID) != 28 {
		return -1
	}
	a, b := charIndex(discID[0]), charIndex(discID[1])
	if a < 0 || b < 0 {
		return -1
	}
	return a*64 + b
}

// ShardName is a shard's file name: three hex digits, so no name starts with a dot.
func ShardName(shard int) string { return fmt.Sprintf("%03x.json.gz", shard) }

// Track is one audio track on the disc, in order (position = index + 1; MusicBrainz's
// pregap and data tracks are left out, as the web service leaves them out of "tracks").
type Track struct {
	Title     string `json:"t"`
	Recording string `json:"r"`           // recording MBID
	LengthMs  int    `json:"l,omitempty"` // track length, else the recording's
	Artist    string `json:"a,omitempty"` // only when it differs from the release's artist
}

// Release is one release whose medium carries the disc ID: what the hub's
// MatchedRelease needs, field for field.
type Release struct {
	Release      string  `json:"r"` // release MBID
	ReleaseGroup string  `json:"g"` // release group MBID
	Title        string  `json:"t"`
	Artist       string  `json:"a"`           // the release's artist credit, as credited
	Date         string  `json:"d,omitempty"` // earliest release date: YYYY, YYYY-MM or YYYY-MM-DD
	MediumPos    int     `json:"p"`
	MediumCount  int     `json:"n"`
	MediumTitle  string  `json:"m,omitempty"`
	Tracks       []Track `json:"k"`
}

// Shard is one file of the copy.
type Shard struct {
	Version int    `json:"v"`
	Copy    string `json:"copy"` // the MusicBrainz dump it was made from, e.g. 20261216-002810
	// Discs maps a disc ID to every release carrying it, in MusicBrainz's release order.
	Discs map[string][]Release `json:"discs"`
}

// Stamp is the small file beside the shards naming the copy, so a hub re-fetches a
// shard only when the copy changes.
type Stamp struct {
	Version int    `json:"v"`
	Copy    string `json:"copy"`
	Discs   int    `json:"discs"`
	Shards  int    `json:"shards"`
}

// StampName is the stamp's file name.
const StampName = "stamp.json"

// WriteShard writes s as gzip'd JSON.
func WriteShard(w io.Writer, s *Shard) error {
	zw, err := gzip.NewWriterLevel(w, gzip.BestCompression)
	if err != nil {
		return err
	}
	if err := json.NewEncoder(zw).Encode(s); err != nil {
		return err
	}
	return zw.Close()
}

// maxShardBytes bounds a shard once unpacked, so a bad file can't take the hub's memory.
const maxShardBytes = 64 << 20

// ReadShard reads one gzip'd JSON shard and checks its version.
func ReadShard(r io.Reader) (*Shard, error) {
	zr, err := gzip.NewReader(r)
	if err != nil {
		return nil, fmt.Errorf("disc copy shard: %w", err)
	}
	defer zr.Close()
	var s Shard
	if err := json.NewDecoder(io.LimitReader(zr, maxShardBytes)).Decode(&s); err != nil {
		return nil, fmt.Errorf("disc copy shard: %w", err)
	}
	if s.Version != Version {
		return nil, fmt.Errorf("disc copy shard: version %d, this hub reads %d", s.Version, Version)
	}
	return &s, nil
}
