/**
 * What each station was last seen playing on this visit: the dial's On now cards and a station page's reads
 * write it, and the next screen that shows the station starts from it instead of from nothing. Open a
 * station from the dial and its page leads with the song the card just showed, with the same cover; come
 * back to the dial and its cards are already there (the founder, 2026-11-17: "Now playing showed, bring that
 * image forward"). Kept half an hour (round skeletons 2): within about one song it leads, under the turning mark while
 * the page asks again; older, it is what the station played, behind a card catching up. Whatever the page then reads
 * replaces it.
 *
 * Client only, written after a read lands, never while rendering on the server: the server's copy of this
 * module stays empty, so a page drawn there and the same page hydrated here agree.
 */

import type { RadioNowPlaying, RadioPlay } from "@/lib/radio/types";
import { older, readAt } from "@/lib/radio/live-copy";

/** The frame the dial's On now card draws a station's cover at. A station page leading with the same song draws
 *  this size of its cover underneath at once (AlbumCover's `under`): the copy the browser already has. */
export const ON_NOW_FRAME = "112px";

/** About one song: what was seen this recently is still what's on, worth leading with (under the turning mark while the
 *  page asks again). */
export const FRESH_MS = 3 * 60_000;
/** How long a station's songs are kept (round skeletons 2; the founder, 2026-12-09: show that we're catching up rather
 *  than going all grey): past FRESH_MS they're what it played, behind a card that says it's catching up. */
const KEPT_MS = 30 * 60_000;

const seen = new Map<string, { np: RadioNowPlaying; at: number }>();
// the covers the dial's On now cards have drawn this page life, so the browser holds each at ON_NOW_FRAME
const drawn = new Set<string>();

/** The dial's card has drawn this cover whole (RadioDial: loaded and decoded at ON_NOW_FRAME). */
export function rememberDrawn(cover: string | null | undefined): void {
  if (cover) drawn.add(cover);
}

/**
 * The frame to draw `cover` underneath at once (AlbumCover's `under`): ON_NOW_FRAME when the dial drew it this visit,
 * the copy the browser already has. Else none: a page opened another way would only download a second copy of the
 * same cover beside its own (board #1457).
 */
export function underOnNow(cover: string | null | undefined): string | undefined {
  return cover && drawn.has(cover) ? ON_NOW_FRAME : undefined;
}
const played = new Map<string, { recent: RadioPlay[]; at: number }>();

/** Dated by when the station was read, not when the copy arrived (lib/radio/live-copy: the edge can hand out a copy up
 *  to one song old), and never over a reading of the station taken later. */
export function rememberOnAir(slug: string, np: RadioNowPlaying | null | undefined): void {
  if (!np || !(np.track || np.show)) return;
  const was = seen.get(slug);
  if (was && older(np, was.np)) return;
  seen.set(slug, { np, at: readAt(np) });
}

/** A station page's Just played as it last drew it (the dial knows only the song on now, never the list before it). */
export function rememberPlayed(slug: string, recent: RadioPlay[] | null | undefined): void {
  if (recent?.length) played.set(slug, { recent, at: Date.now() });
}

/** What's on now, when it was seen within about one song; older, the read is better than a song that may have ended. */
export function recallOnAir(slug: string): RadioNowPlaying | null {
  const kept = seen.get(slug);
  return kept && Date.now() - kept.at < FRESH_MS ? kept.np : null;
}

/** Everything kept for a station, up to half an hour old: what was on (`np`), the songs played before it (`recent`,
 *  only once its page has drawn them), and whether what was on is still fresh (within about one song). */
export function recallAir(slug: string): { np: RadioNowPlaying | null; recent: RadioPlay[] | null; fresh: boolean } | null {
  const now = Date.now();
  const kept = seen.get(slug);
  const list = played.get(slug);
  const np = kept && now - kept.at < KEPT_MS ? kept.np : null;
  const recent = list && now - list.at < KEPT_MS ? list.recent : null;
  if (!np && !recent) return null;
  return { np, recent, fresh: !!kept && now - kept.at < FRESH_MS };
}
