//go:build linux

package main

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestAvahiName(t *testing.T) {
	sock := filepath.Join(t.TempDir(), "socket")
	if err := os.WriteFile(sock, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	named := func(n string) func() (string, error) { return func() (string, error) { return n, nil } }

	cases := []struct {
		socket, host, want string
		ok                 bool
	}{
		{sock, "studio-pc", "studio-pc.local", true},
		{sock, "studio-pc.lan", "studio-pc.local", true}, // a domain the router added is not the published name
		{sock, "localhost", "", false},
		{sock, "has space", "", false},
		{sock, "", "", false},
		{filepath.Join(t.TempDir(), "none"), "studio-pc", "", false}, // no Avahi: nothing answers to .local
	}
	for _, c := range cases {
		got, ok := avahiName(c.socket, named(c.host))
		if got != c.want || ok != c.ok {
			t.Errorf("avahiName(%q) = %q, %v; want %q, %v", c.host, got, ok, c.want, c.ok)
		}
	}
	if _, ok := avahiName(sock, func() (string, error) { return "", errors.New("no name") }); ok {
		t.Error("a computer with no name got one")
	}
}
