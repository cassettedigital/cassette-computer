/**
 * Pictures fetched before they are shown, so a list that swaps in (a shelf turned to its next version, an artist page's
 * "Artists like" switched to another kind of fan) draws faces and covers that are already in the browser instead of
 * asking for each one on the pick (board #1453; Discover's shelves first, 2026-11-18).
 *
 * The size is the one the screen already draws: `drawnRung` reads the rung a drawn picture of the same kind took (the
 * browser's own pick from its srcset, which can differ between Safari and Chrome for the same frame), and `warmPictures`
 * asks for the others at that rung. A kind not drawn yet is not guessed at: warming the wrong rung costs bytes and
 * still leaves the picture to load on the pick. Artist photos stored with their size each take their own rung by their
 * shape, so Artists like works theirs out per face from the drawn face's box (ArtistsLike warmFaces, board #1457).
 *
 * Only ladder addresses are warmed (`picture`): an original the ladder can't serve (another host, the hub) is never
 * fetched ahead. Each address is asked for once per page life, however many shelves or menus ask.
 */

import { IMAGE_RUNGS, imageUrl, type ImageKind, type ImageRung } from "@discovery/cassette-kit/images";
import { picture } from "./picture";

const warmed = new Set<string>();
// held until they settle, so a fetch is never dropped with its element
const pending = new Set<HTMLImageElement>();

/** The ladder rung a drawn picture took, read from the address the browser chose; null before it has chosen, or off the ladder. */
export function drawnRung(img: HTMLImageElement | null | undefined): ImageRung | null {
  const n = img?.currentSrc ? Number(/\/i\/(\d+)\//.exec(img.currentSrc)?.[1]) : NaN;
  return IMAGE_RUNGS.find((r) => r === n) ?? null;
}

/** Fetches stored pictures at one rung, each address once, so a picture later drawn at that rung is already here. How many it asked for. */
export function warmPictures(stored: Iterable<string | null | undefined>, rung: ImageRung, kind: ImageKind = "cover"): number {
  if (typeof Image === "undefined") return 0;
  let asked = 0;
  for (const s of stored) {
    const ref = picture(s, kind).image;
    if (!ref) continue;
    const url = imageUrl(ref, rung);
    if (warmed.has(url)) continue;
    warmed.add(url);
    const img = new Image();
    img.decoding = "async";
    const done = () => pending.delete(img);
    img.onload = done;
    img.onerror = done;
    pending.add(img);
    img.src = url;
    asked++;
  }
  return asked;
}

/** Runs `job` once the page is idle (or after `wait` ms at the latest); where the browser can't say (Safari), after a short beat. Returns a cancel. */
export function whenIdle(job: () => void, wait = 2000): () => void {
  if (typeof window === "undefined") return () => {};
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(job, { timeout: wait });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(job, 600);
  return () => window.clearTimeout(id);
}
