/**
 * An artist name for matching, on its own with no imports, so a browser can match names (the window's Home choices,
 * lib/home/prefs.ts) without bundling made-for-you.ts, which re-exports it.
 */

/** An artist name for matching: trimmed, lowercased, accents folded, every kind of dash a hyphen ("blink‐182" is "blink-182", BUG-574). */
export function normalizedArtistName(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/\p{Pd}/gu, "-").trim().toLowerCase();
}
