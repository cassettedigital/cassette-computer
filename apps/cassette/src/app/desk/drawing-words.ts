/**
 * What the Linux window says about how it draws, and when (BUG-1601; the founder, 2026-12-19: "Then at least they can
 * see WHY their Cassette experience is shitty", and "B, note plus setting"). The app decides and remembers
 * (src-tauri/src/drawing.rs); these are its words and the two pure decisions, out of the "use client" file so a test
 * or a stand-in page can read them. Drawn by Drawing.tsx.
 *
 * On a computer with NVIDIA's own driver the window starts the slower, safe way. Once, a notice atop the page says why
 * and offers the test; for good, Appearance carries the same choice. Nowhere else says anything: off NVIDIA's own
 * driver, or when the person set the drawing themselves, `applies` is false and nothing is drawn.
 */

/** What the app says (drawing_state in src-tauri/src/lib.rs). */
export type DrawingState = {
  applies: boolean;
  /** how this run draws */
  way: "fast" | "safe";
  /** the one-time notice was answered or put away */
  noted: boolean;
  /** the last test ended without the window showing */
  failed: boolean;
};

export const DRAWING_WORDS = {
  head: "Cassette is drawing the safe way",
  line: "NVIDIA's driver can leave Cassette's window empty, so it draws the slower, safe way. A quick test shows whether yours can take the faster way.",
  tryKey: "Try the faster way",
  laterKey: "Not now",
  section: "Drawing",
  name: "How Cassette draws",
  safe: "The safe way, for NVIDIA's driver",
  failed: "The safe way. The faster way didn't show on this computer",
  fast: "The faster way",
  safeKey: "Use the safe way",
} as const;

/** Whether the one-time notice shows: only on the safe way, only until it's answered. */
export function drawingNoticeShows(s: DrawingState | null): boolean {
  return !!s && s.applies && s.way === "safe" && !s.noted;
}

/** Appearance's row: what it says and its key, or null when nothing applies. */
export function drawingRow(s: DrawingState | null): { value: string; key: string; to: "fast" | "safe" } | null {
  if (!s || !s.applies) return null;
  if (s.way === "fast") return { value: DRAWING_WORDS.fast, key: DRAWING_WORDS.safeKey, to: "safe" };
  return { value: s.failed ? DRAWING_WORDS.failed : DRAWING_WORDS.safe, key: DRAWING_WORDS.tryKey, to: "fast" };
}
