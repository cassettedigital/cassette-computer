package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// BUG-1402, card #1562: a move of the Cassette folder never starts while a dragged-in song is still coming in (it
// would land in the old folder after the copy had read it), and a song that starts coming in once a move began hears
// the folder is moving.
func TestFolderMoveWaitsForADragIn(t *testing.T) {
	music, _, _ := sendTestMain(t)
	prevState := liveState
	liveState = &SidecarState{}
	t.Cleanup(func() { liveState = prevState; moveBusy.Store(false) })
	door := musicFolderReady(handleLibraryUpload)

	pr, pw := io.Pipe()
	req := httptest.NewRequest(http.MethodPost, "/api/library/upload?path="+url.QueryEscape("Drag/01.flac"), pr)
	rec := httptest.NewRecorder()
	done := make(chan struct{})
	go func() { defer close(done); door(rec, req) }()
	if _, err := pw.Write([]byte("fLaC" + strings.Repeat("a", 100))); err != nil {
		t.Fatal(err)
	}
	// the song is part way in; the person moves the folder (to a place it can't use, so a move that wrongly starts
	// fails at once instead of moving anything)
	shut := t.TempDir()
	if err := os.Chmod(shut, 0o555); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(shut, 0o755) })
	move := httptest.NewRecorder()
	handleLibraryFoldersMove(move, httptest.NewRequest(http.MethodPost, "/api/library/folders/move", strings.NewReader(`{"path":"`+filepath.Join(shut, "Moved")+`"}`)))
	if move.Code != http.StatusConflict || folderMoveActive() {
		t.Fatalf("the move must say no while a song comes in: %d %s", move.Code, move.Body.String())
	}
	_, _ = pw.Write([]byte(strings.Repeat("a", 100)))
	_ = pw.Close()
	select {
	case <-done:
	case <-time.After(10 * time.Second):
		t.Fatal("the drag-in never finished")
	}
	if rec.Code != http.StatusOK || !exists(filepath.Join(music, "Drag", "01.flac")) {
		t.Fatalf("the song must land: %d %s", rec.Code, rec.Body.String())
	}

	// a song that starts once a move began is told the folder is moving, and lands nothing
	moveBusy.Store(true)
	late := httptest.NewRecorder()
	door(late, uploadReq("Drag/02.flac", "fLaC"+strings.Repeat("b", 200)))
	if late.Code != http.StatusConflict || exists(filepath.Join(music, "Drag", "02.flac")) {
		t.Fatalf("a drag-in during a move must be refused: %d", late.Code)
	}
}
