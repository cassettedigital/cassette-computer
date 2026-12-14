/**
 * This playlist started playing: the cloud keeps the date, and your playlists sort by the one last played on any device
 * (One Home). Best effort: a missed report only leaves the list's order as it was. A module of its own, with nothing
 * but the request, so the window's start verbs (starts.ts) and their tests load it without the server's session.
 */
export function playlistPlayed(id: string): void {
  void fetch(`/api/sync/playlists/${id}/played`, { method: "POST", credentials: "include" }).catch(() => {});
}
