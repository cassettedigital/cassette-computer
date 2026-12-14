/**
 * Reading the radio's live routes on the website without ever stepping back (board card #1492, 2026-12-14).
 *
 * The edge answers /api/radio/station/<slug> and /api/radio/now-playing from a copy up to one song old
 * (lib/radio/edge-cache.ts), and fetches a newer one behind it. Two things follow for a page that keeps reading:
 *   - a copy can be older than what the page already shows (the page drawn on the server read the station itself),
 *     so a reading never gives way to an older one: `older` compares the two by when the station was read, on the
 *     server's clock both times;
 *   - a stale copy means a newer one is on its way, so the page asks once more a moment later (`edgeRefreshing`,
 *     AGAIN_MS) rather than a whole poll later: a song change shows about as soon as it did before the longer window.
 * And a reading kept on this device (components/radio/on-air-memory) is dated by when the station was read, never by
 * when the copy arrived, so a copy from the edge is not counted fresh for another whole song (`readAt`).
 */

/** The edge answered from a copy past its fresh window and is fetching a newer one behind it (Vercel's own header).
 *  Locally, and from anywhere else, there is no such header: no second ask. */
export function edgeRefreshing(res: { headers: { get(name: string): string | null } }): boolean {
  return res.headers.get("x-vercel-cache") === "STALE";
}

/** How long after a stale copy to ask again, for the one the edge fetched behind it: a feed answers in 0.1-1.6 s. */
export const AGAIN_MS = 2_500;

const readTime = (x: { fetchedAt?: string | null } | null | undefined): number => {
  const t = x?.fetchedAt ? Date.parse(x.fetchedAt) : Number.NaN;
  return Number.isFinite(t) ? t : Number.NaN;
};

/** `a` was read from the station before `b` was (both dated; anything undated is never called older). */
export function older(a: { fetchedAt?: string | null } | null | undefined, b: { fetchedAt?: string | null } | null | undefined): boolean {
  const ta = readTime(a);
  const tb = readTime(b);
  return Number.isFinite(ta) && Number.isFinite(tb) && ta < tb;
}

/** When a reading was taken, on this device's clock: the station's read time, never later than now (a clock behind
 *  the server's counts it from its arrival instead, as before; a clock ahead only lets it go sooner). */
export function readAt(x: { fetchedAt?: string | null } | null | undefined, now = Date.now()): number {
  const t = readTime(x);
  return Number.isFinite(t) ? Math.min(t, now) : now;
}
