package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/binary"
	"errors"
	"fmt"
	"net"
	"strings"
	"time"
)

// How a second computer reaches its main computer by the name the main gave the cloud (BUG-1580).
//
// A Mac names itself <name>.local (routableHostname), a name only the computers on the same Wi-Fi can answer, by
// multicast DNS. The Mac and Windows hubs ask the system, which knows how. The Linux hub is built without the C
// library lookup (bundle-linux.sh, CGO_ENABLED=0), and Go's own lookup then asks the router's DNS for a .local name
// and never the Wi-Fi itself, so a Linux second computer said "Paused while <Mac> is away" with the Mac on and
// answering. On Linux (localNameNeedsHelp) a .local name is asked three ways at once and the first answer wins:
// the system's own lookup (which still honours /etc/hosts), Avahi, the Linux desktop's name service, the way the
// C library would (it already gets past a firewall), and the Wi-Fi itself, for a Linux with no Avahi.

// mdnsGroup is where multicast DNS questions go (RFC 6762); a test points it at a stand-in.
var mdnsGroup = &net.UDPAddr{IP: net.IPv4(224, 0, 0, 251), Port: 5353}

// mainDialer dials the main computer, finding a .local name on the Wi-Fi where the system can't.
func mainDialer(timeout time.Duration) func(ctx context.Context, network, addr string) (net.Conn, error) {
	d := &net.Dialer{Timeout: timeout}
	return func(ctx context.Context, network, addr string) (net.Conn, error) {
		host, port, err := net.SplitHostPort(addr)
		if err != nil || !localNameNeedsHelp || !isLocalName(host) {
			return d.DialContext(ctx, network, addr)
		}
		ips, lerr := lookupLocalName(ctx, host)
		if lerr != nil {
			return nil, lerr
		}
		var last error
		for _, ip := range ips {
			c, err := d.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
			if err == nil {
				return c, nil
			}
			last = err
		}
		return nil, last
	}
}

func isLocalName(host string) bool {
	h := strings.TrimSuffix(strings.ToLower(host), ".")
	return strings.HasSuffix(h, ".local") && net.ParseIP(h) == nil
}

// lookupLocalName asks the system and the Wi-Fi at once, for at most a few seconds; the first to answer wins.
func lookupLocalName(ctx context.Context, host string) ([]net.IP, error) {
	ctx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	type answer struct {
		ips []net.IP
		err error
	}
	got := make(chan answer, 3)
	go func() {
		addrs, err := net.DefaultResolver.LookupIPAddr(ctx, host)
		var ips []net.IP
		for _, a := range addrs {
			if v4 := a.IP.To4(); v4 != nil {
				ips = append(ips, v4)
			}
		}
		got <- answer{ips, err}
	}()
	go func() {
		ips, err := avahiLookupV4(ctx, avahiResolveSocket, host)
		got <- answer{ips, err}
	}()
	go func() {
		ips, err := mdnsLookupV4(ctx, host)
		got <- answer{ips, err}
	}()
	var errs []error
	for i := 0; i < 3; i++ {
		a := <-got
		if len(a.ips) > 0 {
			return a.ips, nil
		}
		if a.err != nil {
			errs = append(errs, a.err)
		}
	}
	return nil, errors.Join(append([]error{errors.New("no computer on this network answers to " + host)}, errs...)...)
}

// avahiLookupV4 asks a running Avahi for host's IPv4 address, in its own line protocol (what nss-mdns sends):
// "RESOLVE-HOSTNAME-IPV4 <name>" answered by "+ <interface> <protocol> <name> <address>", or "-<code> <why>".
func avahiLookupV4(ctx context.Context, socket, host string) ([]net.IP, error) {
	if socket == "" {
		return nil, errors.New("no Avahi here")
	}
	var d net.Dialer
	c, err := d.DialContext(ctx, "unix", socket)
	if err != nil {
		return nil, err
	}
	defer c.Close()
	if dl, ok := ctx.Deadline(); ok {
		_ = c.SetDeadline(dl)
	}
	if strings.ContainsAny(host, " \r\n") {
		return nil, errors.New("not a name: " + host)
	}
	if _, err := fmt.Fprintf(c, "RESOLVE-HOSTNAME-IPV4 %s\n", host); err != nil {
		return nil, err
	}
	line, err := bufio.NewReader(c).ReadString('\n')
	if err != nil {
		return nil, err
	}
	f := strings.Fields(line)
	if len(f) == 5 && f[0] == "+" {
		if ip := net.ParseIP(f[4]).To4(); ip != nil {
			return []net.IP{ip}, nil
		}
	}
	return nil, errors.New("Avahi: " + strings.TrimSpace(line))
}

// mdnsLookupV4 asks the Wi-Fi who is <host> (one A question, from an ordinary port, so the computer that holds the
// name answers this one directly, RFC 6762 §6.7), asking again once a second until the context ends.
func mdnsLookupV4(ctx context.Context, host string) ([]net.IP, error) {
	name := strings.TrimSuffix(strings.ToLower(host), ".")
	conn, err := net.ListenUDP("udp4", &net.UDPAddr{})
	if err != nil {
		return nil, err
	}
	defer conn.Close()
	var idb [2]byte
	_, _ = rand.Read(idb[:])
	id := binary.BigEndian.Uint16(idb[:])
	q, err := mdnsQuestion(id, name)
	if err != nil {
		return nil, err
	}
	deadline, ok := ctx.Deadline()
	if !ok {
		deadline = time.Now().Add(3 * time.Second)
	}
	buf := make([]byte, 9000)
	for next := time.Now(); time.Now().Before(deadline); {
		if !time.Now().Before(next) {
			if _, err := conn.WriteToUDP(q, mdnsGroup); err != nil {
				return nil, err
			}
			next = time.Now().Add(time.Second)
		}
		wait := next
		if deadline.Before(wait) {
			wait = deadline
		}
		_ = conn.SetReadDeadline(wait)
		n, _, err := conn.ReadFromUDP(buf)
		if err != nil {
			var ne net.Error
			if errors.As(err, &ne) && ne.Timeout() {
				if ctx.Err() != nil {
					break
				}
				continue
			}
			return nil, err
		}
		if ips := mdnsAnswersV4(buf[:n], name); len(ips) > 0 {
			return ips, nil
		}
	}
	return nil, errors.New("no answer on the network for " + host)
}

// mdnsQuestion is one DNS question for name's IPv4 address.
func mdnsQuestion(id uint16, name string) ([]byte, error) {
	b := make([]byte, 12, 12+len(name)+6)
	binary.BigEndian.PutUint16(b[0:], id)
	binary.BigEndian.PutUint16(b[4:], 1) // one question
	for _, label := range strings.Split(name, ".") {
		if label == "" || len(label) > 63 {
			return nil, errors.New("not a name: " + name)
		}
		b = append(b, byte(len(label)))
		b = append(b, label...)
	}
	b = append(b, 0, 0, 1, 0, 1) // end of name, type A, class IN
	return b, nil
}

// mdnsAnswersV4 is every IPv4 address an answer gives for name, in its answers and its extra records alike.
func mdnsAnswersV4(msg []byte, name string) []net.IP {
	if len(msg) < 12 || msg[2]&0x80 == 0 { // too short, or a question rather than an answer
		return nil
	}
	qd := int(binary.BigEndian.Uint16(msg[4:]))
	rr := int(binary.BigEndian.Uint16(msg[6:])) + int(binary.BigEndian.Uint16(msg[8:])) + int(binary.BigEndian.Uint16(msg[10:]))
	off := 12
	for i := 0; i < qd; i++ {
		_, next, ok := dnsName(msg, off)
		if !ok || next+4 > len(msg) {
			return nil
		}
		off = next + 4
	}
	var ips []net.IP
	for i := 0; i < rr; i++ {
		n, next, ok := dnsName(msg, off)
		if !ok || next+10 > len(msg) {
			break
		}
		typ := binary.BigEndian.Uint16(msg[next:])
		class := binary.BigEndian.Uint16(msg[next+2:]) &^ 0x8000 // the top bit is mDNS's "flush the cache"
		size := int(binary.BigEndian.Uint16(msg[next+8:]))
		data := next + 10
		if data+size > len(msg) {
			break
		}
		if typ == 1 && class == 1 && size == 4 && n == name {
			ips = append(ips, net.IPv4(msg[data], msg[data+1], msg[data+2], msg[data+3]).To4())
		}
		off = data + size
	}
	return ips
}

// dnsName reads the (possibly compressed) name at off, lowercased, and where the record carries on after it.
func dnsName(msg []byte, off int) (string, int, bool) {
	var labels []string
	end := -1
	for jumps := 0; jumps < 32; {
		if off >= len(msg) {
			return "", 0, false
		}
		l := int(msg[off])
		switch {
		case l == 0:
			if end < 0 {
				end = off + 1
			}
			return strings.ToLower(strings.Join(labels, ".")), end, true
		case l&0xC0 == 0xC0:
			if off+1 >= len(msg) {
				return "", 0, false
			}
			if end < 0 {
				end = off + 2
			}
			off = int(binary.BigEndian.Uint16(msg[off:]) & 0x3FFF)
			jumps++
		case l&0xC0 != 0:
			return "", 0, false
		default:
			if off+1+l > len(msg) {
				return "", 0, false
			}
			labels = append(labels, string(msg[off+1:off+1+l]))
			off += 1 + l
		}
	}
	return "", 0, false
}
