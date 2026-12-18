//go:build darwin

package main

// #cgo LDFLAGS: -framework CoreServices
// #include <stdlib.h>
// #include <CoreServices/CoreServices.h>
// void *cassetteWatchDir(const char *path);
// void *cassetteWatchLinked(const char *path);
// void *cassetteWatchFeed(const char *path, int feed);
// void cassetteStopWatch(void *handle);
import "C"
import (
	"sync"
	"unsafe"
)

//export cassetteMusicDirChanged
func cassetteMusicDirChanged() { noteMusicDirChanged() }

// musicWatches are the music folder watches this process started, so a test can end the one it started
// (stopMusicDirWatches); the hub's own lives for the whole process.
var musicWatches struct {
	sync.Mutex
	list []unsafe.Pointer
}

// watchMusicDir asks macOS to say when anything under dir changes, so the hub
// stops re-reading the whole folder every few seconds (BUG-789). False when the
// watch couldn't start; the caller falls back to polling.
func watchMusicDir(dir string) bool {
	cs := C.CString(dir)
	defer C.free(unsafe.Pointer(cs))
	h := C.cassetteWatchDir(cs)
	if h == nil {
		return false
	}
	musicWatches.Lock()
	musicWatches.list = append(musicWatches.list, h)
	musicWatches.Unlock()
	return true
}

// stopMusicDirWatches ends every music folder watch this process started. Only tests call it: a watch a test leaves
// running sends its folder's notices (its removal, too) to the hub's one channel, where a later test hears them.
func stopMusicDirWatches() {
	musicWatches.Lock()
	list := musicWatches.list
	musicWatches.list = nil
	musicWatches.Unlock()
	for _, h := range list {
		C.cassetteStopWatch(h)
	}
}

//export cassetteLinkedFolderChanged
func cassetteLinkedFolderChanged() { noteLinkedFolderChanged() }

// watchLinkedFolder is watchMusicDir for a folder Cassette only reads: its notices go to the linked
// folders' own watcher (library-folders.go). The watch lives for the whole process; one left on a folder
// that was later removed only wakes a look that finds nothing to do.
func watchLinkedFolder(dir string) bool {
	cs := C.CString(dir)
	defer C.free(unsafe.Pointer(cs))
	return C.cassetteWatchLinked(cs) != nil
}

// fsEventsDropped marks a notice that says macOS dropped notices (too many at once, anywhere on the computer), not
// that anything under the folder changed. The hub reads the folder again on one, as it should; a test can't tell
// from one whether its own folder changed.
const fsEventsDropped = uint32(C.kFSEventStreamEventFlagUserDropped | C.kFSEventStreamEventFlagKernelDropped)

// feeds are the watches whose every notice goes to one function of its own (watchFolderFeed).
var feeds struct {
	sync.Mutex
	next int
	m    map[int]func(path string, flags uint32)
}

//export cassetteFeedEvent
func cassetteFeedEvent(feed C.int, path *C.char, flags C.uint) {
	feeds.Lock()
	each := feeds.m[int(feed)]
	feeds.Unlock()
	if each != nil {
		each(C.GoString(path), uint32(flags))
	}
}

// watchFolderFeed watches dir and hands each notice of this watch alone, with its path and flags, to each (on the
// watch's own queue: each must not wait long). stop ends it; no notice comes after stop returns.
func watchFolderFeed(dir string, each func(path string, flags uint32)) (stop func(), ok bool) {
	feeds.Lock()
	if feeds.m == nil {
		feeds.m = map[int]func(string, uint32){}
	}
	feeds.next++
	id := feeds.next
	feeds.m[id] = each
	feeds.Unlock()
	forget := func() {
		feeds.Lock()
		delete(feeds.m, id)
		feeds.Unlock()
	}
	cs := C.CString(dir)
	defer C.free(unsafe.Pointer(cs))
	h := C.cassetteWatchFeed(cs, C.int(id))
	if h == nil {
		forget()
		return func() {}, false
	}
	var once sync.Once
	return func() { once.Do(func() { C.cassetteStopWatch(h); forget() }) }, true
}
