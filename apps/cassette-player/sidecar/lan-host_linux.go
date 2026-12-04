//go:build linux

package main

import (
	"net"
	"os"
	"regexp"
	"strings"
)

// platformLANHost is how a Linux computer names itself to its phones. Without a name the hub refuses to link to
// the account at all (BUG-909, the gap the Windows port closed), so the phones could never find the computer and
// its library never reached the cloud.
//
// Like a Mac, by its name on the network (<hostname>.local) when something on this computer answers to it: Avahi,
// which Ubuntu's desktop and most others run. A name survives the router handing out a new address, and the
// account window shows it as the computer's name (an address reads as a Windows PC there, BUG-1055). Without
// Avahi, its address on the Wi-Fi, as on Windows (lan-host_windows.go); the heartbeat sends it again every few
// minutes, so a new address reaches the phones by the next beat.
func platformLANHost() (string, bool) {
	if name, ok := avahiName(avahiSocket, os.Hostname); ok {
		return name, true
	}
	return lanAddress()
}

// avahiSocket is where a running Avahi daemon listens; its presence is how the hub knows <hostname>.local answers.
const avahiSocket = "/run/avahi-daemon/socket"

// One DNS label: what Avahi publishes a host name as.
var dnsLabel = regexp.MustCompile(`^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$`)

// avahiName is <hostname>.local when Avahi is running and the computer's name can be published as one, else false.
func avahiName(socket string, hostname func() (string, error)) (string, bool) {
	if _, err := os.Stat(socket); err != nil {
		return "", false
	}
	h, err := hostname()
	if err != nil {
		return "", false
	}
	h = strings.TrimSuffix(strings.SplitN(strings.TrimSpace(h), ".", 2)[0], ".")
	if h == "" || h == "localhost" || !dnsLabel.MatchString(h) {
		return "", false
	}
	return h + ".local", true
}

// lanAddress is the address this computer reaches the rest of the network from: the one the system would send
// from toward the internet. Dialling UDP sends nothing; it only asks the system which address it would use.
// A computer on no network has none.
func lanAddress() (string, bool) {
	c, err := net.Dial("udp4", "192.0.2.1:9") // a documentation address: never routed, never answered
	if err != nil {
		return "", false
	}
	defer c.Close()
	a, ok := c.LocalAddr().(*net.UDPAddr)
	if !ok || a.IP == nil || a.IP.IsLoopback() || a.IP.IsUnspecified() {
		return "", false
	}
	return a.IP.String(), true
}
