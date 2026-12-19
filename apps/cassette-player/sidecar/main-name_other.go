//go:build !linux

package main

// localNameNeedsHelp: the Mac and Windows hubs ask the system, which finds .local names itself (main-name.go).
const localNameNeedsHelp = false

// avahiResolveSocket is where main-name.go asks Avahi for a .local name.
var avahiResolveSocket = ""
