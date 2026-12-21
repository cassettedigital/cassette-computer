package disccopy

import (
	"bytes"
	"testing"
)

func TestShardOf(t *testing.T) {
	if got := ShardOf("AAnQEEZq4nyybySx7IGHj.fB9I4-"); got != 0 {
		t.Fatalf("AA -> %d", got)
	}
	if got := ShardOf("__nQEEZq4nyybySx7IGHj.fB9I4-"); got != ShardCount-1 {
		t.Fatalf("__ -> %d", got)
	}
	if ShardOf("short") != -1 || ShardOf("+/nQEEZq4nyybySx7IGHj.fB9I4-") != -1 {
		t.Fatal("bad ids must give -1")
	}
	if ShardName(0) != "000.json.gz" || ShardName(ShardCount-1) != "fff.json.gz" {
		t.Fatal(ShardName(0), ShardName(ShardCount-1))
	}
}

func TestShardRoundTrip(t *testing.T) {
	in := &Shard{Version: Version, Copy: "x", Discs: map[string][]Release{"d": {{Release: "r", Tracks: []Track{{Title: "t", Recording: "rec"}}}}}}
	var buf bytes.Buffer
	if err := WriteShard(&buf, in); err != nil {
		t.Fatal(err)
	}
	out, err := ReadShard(&buf)
	if err != nil || out.Discs["d"][0].Tracks[0].Title != "t" {
		t.Fatal(out, err)
	}
	in.Version = 2
	buf.Reset()
	_ = WriteShard(&buf, in)
	if _, err := ReadShard(&buf); err == nil {
		t.Fatal("another version must be refused")
	}
}
