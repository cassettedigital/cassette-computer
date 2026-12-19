//go:build linux

package main

// localNameNeedsHelp: the Linux hub's own lookup can't find a .local name (main-name.go, BUG-1580).
const localNameNeedsHelp = true

// avahiResolveSocket is where main-name.go asks Avahi for a .local name.
var avahiResolveSocket = avahiSocket
