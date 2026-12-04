/**
 * What the window says about the hub's music server, and when (board #168; drawn by MusicServer.tsx). Plain data and
 * one pure decision, out of the "use client" file so a server page or a test can read them.
 */

export type MusicServerStatus = {
  state: "up" | "restarting" | "failing" | "unkept";
  restarts?: number;
  restartedAt?: string;
  why?: string;
};

/** The window's words for it (new with board #168). A person doesn't know what a music server is, so the words never
 *  say it (the design navigator, 2026-12-02). */
export const MUSIC_SERVER_WORDS = {
  back: "Your music stopped. It's running again.",
  head: "Your music can't play",
  line: "The part of Cassette that plays your music keeps stopping. Restart Cassette to bring it back.",
  key: "Restart Cassette",
} as const;

/** A restart this recent is told even to a window that opened after it. */
export const JUST_NOW_MS = 60_000;

/**
 * Whether this reading of the keeper is news to tell: a restart the window hasn't told yet. `told` is how many
 * restarts the window has accounted for (null before its first reading); the answer carries the new count. A window
 * opening after restarts tells only one from the last minute; one that was closed meanwhile tells it on its return.
 */
export function musicServerNews(told: number | null, s: MusicServerStatus | null, now: number): { told: number | null; say: boolean } {
  if (s?.state !== "up" || s.restarts == null) return { told, say: false };
  // The window's first look, or a hub that started over since (its count begins again at 0): like opening.
  if (told === null || s.restarts < told) {
    const at = s.restartedAt ? Date.parse(s.restartedAt) : NaN;
    return { told: s.restarts, say: s.restarts > 0 && now - at < JUST_NOW_MS };
  }
  return { told: s.restarts, say: s.restarts > told };
}
