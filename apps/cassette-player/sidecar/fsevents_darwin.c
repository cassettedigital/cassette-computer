// FSEvents watch on the music folder (BUG-789). One stream, delivered on its own
// dispatch queue, so no run loop is needed. Each batch of changes calls back into
// Go (cassetteMusicDirChanged); the Go side decides what to read.
#include <CoreServices/CoreServices.h>
#include <dispatch/dispatch.h>
#include <stdint.h>
#include <stdlib.h>

extern void cassetteMusicDirChanged(void);
extern void cassetteLinkedFolderChanged(void);
extern void cassetteFeedEvent(int feed, char *path, unsigned int flags);

static void cassetteFSCallback(ConstFSEventStreamRef stream, void *info, size_t n,
                               void *paths, const FSEventStreamEventFlags flags[],
                               const FSEventStreamEventId ids[]) {
    cassetteMusicDirChanged();
}

// A folder Cassette only reads (library-folders.go) has its own callback, so its
// changes never look like changes to the Cassette folder.
static void cassetteLinkedCallback(ConstFSEventStreamRef stream, void *info, size_t n,
                                   void *paths, const FSEventStreamEventFlags flags[],
                                   const FSEventStreamEventId ids[]) {
    cassetteLinkedFolderChanged();
}

// A feed hands every notice of its own stream, with its path and flags, to Go
// (watchFolderFeed): nothing else is heard on it.
static void cassetteFeedCallback(ConstFSEventStreamRef stream, void *info, size_t n,
                                 void *paths, const FSEventStreamEventFlags flags[],
                                 const FSEventStreamEventId ids[]) {
    char **p = (char **)paths;
    for (size_t i = 0; i < n; i++) {
        cassetteFeedEvent((int)(intptr_t)info, p[i], (unsigned int)flags[i]);
    }
}

typedef struct {
    FSEventStreamRef stream;
    dispatch_queue_t queue;
} cassetteWatchT;

static void *cassetteWatch(const char *path, FSEventStreamCallback cb, void *info);

void *cassetteWatchDir(const char *path) { return cassetteWatch(path, &cassetteFSCallback, NULL); }

void *cassetteWatchLinked(const char *path) { return cassetteWatch(path, &cassetteLinkedCallback, NULL); }

void *cassetteWatchFeed(const char *path, int feed) {
    return cassetteWatch(path, &cassetteFeedCallback, (void *)(intptr_t)feed);
}

static void *cassetteWatch(const char *path, FSEventStreamCallback cb, void *info) {
    CFStringRef p = CFStringCreateWithCString(NULL, path, kCFStringEncodingUTF8);
    if (!p) return NULL;
    CFArrayRef paths = CFArrayCreate(NULL, (const void **)&p, 1, &kCFTypeArrayCallBacks);
    CFRelease(p);
    if (!paths) return NULL;
    FSEventStreamContext ctx = {0, info, NULL, NULL, NULL};
    // 2 s latency: a copy of many files arrives as a few batches, not thousands.
    FSEventStreamRef s = FSEventStreamCreate(NULL, cb, &ctx, paths,
                                             kFSEventStreamEventIdSinceNow, 2.0,
                                             kFSEventStreamCreateFlagNone);
    CFRelease(paths);
    if (!s) return NULL;
    dispatch_queue_t q = dispatch_queue_create("digital.cassette.musicdir", DISPATCH_QUEUE_SERIAL);
    FSEventStreamSetDispatchQueue(s, q);
    if (!FSEventStreamStart(s)) {
        FSEventStreamInvalidate(s);
        FSEventStreamRelease(s);
        dispatch_release(q);
        return NULL;
    }
    cassetteWatchT *w = malloc(sizeof(cassetteWatchT));
    if (!w) return NULL; // the watch still runs, for the whole process, as before
    w->stream = s;
    w->queue = q;
    return w;
}

static void cassetteStopOnQueue(void *arg) {
    cassetteWatchT *w = arg;
    FSEventStreamStop(w->stream);
    FSEventStreamInvalidate(w->stream);
    FSEventStreamRelease(w->stream);
}

// cassetteStopWatch ends a watch on its own queue, so no notice of it is being
// delivered while it goes, and none comes after.
void cassetteStopWatch(void *handle) {
    cassetteWatchT *w = handle;
    if (!w) return;
    dispatch_sync_f(w->queue, w, cassetteStopOnQueue);
    dispatch_release(w->queue);
    free(w);
}
