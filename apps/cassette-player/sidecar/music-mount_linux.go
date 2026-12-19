package main

import "golang.org/x/sys/unix"

func init() {
	mountDev = func(path string) (uint64, bool) {
		var st unix.Stat_t
		if unix.Stat(path, &st) != nil {
			return 0, false
		}
		return uint64(st.Dev), true
	}
}
