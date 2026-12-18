package main

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// BUG-1143, board #1165: when the person stops reading a folder, the hub keeps its songs' ids and full syncs name them
// as gone on purpose for a week and a day, so the cloud's floor guard lets them go instead of holding them forever.
func TestStoppedFolderSongsGoUpAsLeftOnPurpose(t *testing.T) {
	prevState, prevUnder, prevBase := liveState, songsUnder, cassetteBase
	t.Cleanup(func() {
		liveState, songsUnder, cassetteBase = prevState, prevUnder, prevBase
		if prevState != nil {
			publishLinkedRoots(prevState)
		} else {
			publishLinkedRoots(&SidecarState{})
		}
	})
	nas := filepath.Join(t.TempDir(), "NAS")
	state := &SidecarState{LinkedFolders: []linkedFolder{{Path: nas}}}
	liveState = state
	asked := ""
	songsUnder = func(folder string) []string { asked = folder; return []string{"n1", "n2", "n3"} }

	rec := httptest.NewRecorder()
	handleLibraryFoldersRemove(rec, httptest.NewRequest(http.MethodPost, "/api/library/folders/remove", strings.NewReader(`{"path":"`+nas+`"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("remove: %d %s", rec.Code, rec.Body.String())
	}
	if asked != nas || len(state.LeftFolders) != 1 || len(state.LeftFolders[0].IDs) != 3 {
		t.Fatalf("the stopped folder's songs must be kept: %q %+v", asked, state.LeftFolders)
	}

	// a full sync, paged, names them on its final page
	srv, seen := fakeLibraryCloud(t, true)
	cassetteBase = srv.URL
	payload := librarySyncPayload{Tracks: manyTracks(librarySyncPageTracks + 1), SyncMode: "full", LeftOnPurpose: leftOnPurpose(state, time.Now())}
	if err := postLibrarySync("tok", payload); err != nil {
		t.Fatal(err)
	}
	final := (*seen)[len(*seen)-1]
	if !final.payload.Page.Final || len(final.payload.LeftOnPurpose) != 3 {
		t.Fatalf("the final page must name the songs that left on purpose: %+v", final.payload.LeftOnPurpose)
	}
	for _, s := range (*seen)[:len(*seen)-1] {
		if len(s.payload.LeftOnPurpose) != 0 {
			t.Fatal("only the final page names them")
		}
	}
	// a single-request full sync names them too
	*seen = nil
	if err := postLibrarySync("tok", librarySyncPayload{Tracks: manyTracks(3), SyncMode: "full", LeftOnPurpose: leftOnPurpose(state, time.Now())}); err != nil {
		t.Fatal(err)
	}
	if len((*seen)[0].payload.LeftOnPurpose) != 3 {
		t.Fatal("a one-request full sync must name them")
	}

	// after a week and a day they go: the cloud no longer counts those removals against its line
	if ids := leftOnPurpose(state, time.Now().Add(leftFolderFor+time.Hour)); len(ids) != 0 || len(state.LeftFolders) != 0 {
		t.Fatalf("a stop older than leftFolderFor must be let go: %v", ids)
	}
}
