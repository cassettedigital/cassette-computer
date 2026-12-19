package main

import (
	"context"
	"encoding/binary"
	"net"
	"os"
	"testing"
	"time"
)

// answerFor is a multicast DNS answer the way a Mac sends one: the question echoed, the name written once and
// pointed back to, the cache-flush bit set, and an unrelated record beside it.
func answerFor(id uint16, name string, ip net.IP) []byte {
	q, _ := mdnsQuestion(id, name)
	b := append([]byte{}, q...)
	b[2] = 0x84                                                              // an authoritative answer
	binary.BigEndian.PutUint16(b[6:], 2)                                     // two answers
	b = append(b, 0xC0, 12, 0, 16, 0x80, 1, 0, 0, 0, 120, 0, 3, 2, 'h', 'i') // a TXT record under the same name
	b = append(b, 0xC0, 12, 0, 1, 0x80, 1, 0, 0, 0, 120, 0, 4)
	return append(b, ip.To4()...)
}

func TestLocalNamesAreTheOnesTheWiFiAnswers(t *testing.T) {
	for host, want := range map[string]bool{
		"Studio-Mac.local": true, "Studio.LOCAL.": true, "192.168.1.4": false,
		"www.cassette.digital": false, "localhost": false, "local": false,
	} {
		if got := isLocalName(host); got != want {
			t.Errorf("isLocalName(%q) = %v, want %v", host, got, want)
		}
	}
}

func TestMdnsAnswerGivesTheMainsAddress(t *testing.T) {
	msg := answerFor(7, "studio-mac.local", net.IPv4(192, 168, 68, 68))
	got := mdnsAnswersV4(msg, "studio-mac.local")
	if len(got) != 1 || !got[0].Equal(net.IPv4(192, 168, 68, 68)) {
		t.Fatalf("got %v, want 192.168.68.68", got)
	}
	if got := mdnsAnswersV4(msg, "someone-else.local"); len(got) != 0 {
		t.Fatalf("another computer's name gave %v", got)
	}
	q, _ := mdnsQuestion(7, "studio-mac.local")
	if got := mdnsAnswersV4(q, "studio-mac.local"); len(got) != 0 {
		t.Fatalf("a question read as an answer: %v", got)
	}
	for cut := 0; cut < len(msg); cut++ { // never reads past a short message
		_ = mdnsAnswersV4(msg[:cut], "studio-mac.local")
	}
	loop := append([]byte{}, msg...)
	loop[12+len("studio-mac.local")+2+4] = 0xC0 // a pointer into itself must not hang
	_ = mdnsAnswersV4(loop, "studio-mac.local")
}

// The whole question and answer, against a stand-in for the Mac on this computer.
func TestMdnsLookupFindsTheMainOnTheNetwork(t *testing.T) {
	mac, err := net.ListenUDP("udp4", &net.UDPAddr{IP: net.IPv4(127, 0, 0, 1)})
	if err != nil {
		t.Fatal(err)
	}
	defer mac.Close()
	go func() {
		buf := make([]byte, 1500)
		for {
			n, from, err := mac.ReadFromUDP(buf)
			if err != nil {
				return
			}
			if n < 12 {
				continue
			}
			name, _, ok := dnsName(buf[:n], 12)
			if ok && name == "studio.local" {
				_, _ = mac.WriteToUDP(answerFor(binary.BigEndian.Uint16(buf), name, net.IPv4(10, 1, 2, 3)), from)
			}
		}
	}()
	was := mdnsGroup
	mdnsGroup = mac.LocalAddr().(*net.UDPAddr)
	defer func() { mdnsGroup = was }()

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	ips, err := mdnsLookupV4(ctx, "Studio.local")
	if err != nil || len(ips) != 1 || !ips[0].Equal(net.IPv4(10, 1, 2, 3)) {
		t.Fatalf("got %v, %v; want 10.1.2.3", ips, err)
	}
	ctx2, cancel2 := context.WithTimeout(context.Background(), 1500*time.Millisecond)
	defer cancel2()
	if ips, err := mdnsLookupV4(ctx2, "nobody.local"); err == nil {
		t.Fatalf("a name nobody holds gave %v", ips)
	}
}

// Avahi's own answer, from a stand-in on a socket here.
func TestAvahiAnswerGivesTheMainsAddress(t *testing.T) {
	dir, err := os.MkdirTemp("/tmp", "avahi") // a Unix socket's path must stay short
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(dir)
	sock := dir + "/s"
	l, err := net.Listen("unix", sock)
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	go func() {
		for {
			c, err := l.Accept()
			if err != nil {
				return
			}
			buf := make([]byte, 200)
			n, _ := c.Read(buf)
			if string(buf[:n]) == "RESOLVE-HOSTNAME-IPV4 studio.local\n" {
				_, _ = c.Write([]byte("+ 5 1 studio.local 10.1.2.3\n"))
			} else {
				_, _ = c.Write([]byte("-15 Timeout reached\n"))
			}
			c.Close()
		}
	}()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if ips, err := avahiLookupV4(ctx, sock, "studio.local"); err != nil || len(ips) != 1 || !ips[0].Equal(net.IPv4(10, 1, 2, 3)) {
		t.Fatalf("got %v, %v; want 10.1.2.3", ips, err)
	}
	if ips, err := avahiLookupV4(ctx, sock, "nobody.local"); err == nil {
		t.Fatalf("Avahi's refusal gave %v", ips)
	}
	if _, err := avahiLookupV4(ctx, "", "studio.local"); err == nil {
		t.Fatal("no Avahi still answered")
	}
}
