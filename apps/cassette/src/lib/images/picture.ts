/**
 * A stored picture, ready for the kit's <Picture> (contract: docs/reference/CASSETTE_IMAGES.md).
 *
 * Pages are handed the address the database stores; this turns it into the two things <Picture> draws
 * from: the ladder reference (`imageRef`, the one function that makes one) and the original, which is
 * shown when the ladder cannot serve the picture at all (a drawn cover, a preview, another host) or
 * cannot answer right now. Spread it: `<Picture {...picture(album.cover, "cover")} frame={48} alt="" />`.
 *
 * The covers we draw ourselves (playlists, mixtapes, mixes, on /api/covers) are drawn at the ladder's
 * sizes too, by the site rather than the edge: their reference is the drawn address with `{rung}` for its
 * size.
 *
 * `ladderSrc` is the one size, for the few places that take an address rather than an <img>: a CSS
 * backdrop, a canvas that reads a cover's colour.
 *
 * No database imports: pages, client components and tests all use it.
 */

import { imageUrl, type ImageKind, type ImageRef, type ImageRung } from "@discovery/cassette-kit/images";
import { mediaUrl } from "../image-url";
import { imageRef } from "./image-ref";
import { movingOf } from "../avatar-moving";

export type StoredPicture = { image: ImageRef | null; original: string | null };

/**
 * A stored picture's natural size, carried beside its address from the database to the frame that draws it (artist
 * photos: artist_images.width and height). With it a frame asks for the size the photo is drawn at, by its own shape;
 * without it a photo is assumed 3:2 and a round face asks for one and a half times its box (board #1457).
 */
export type PhotoSize = { w: number; h: number };

/** A size read from the database, or null when either side is missing or not a positive number. */
export function photoSize(w: unknown, h: unknown): PhotoSize | null {
  const width = Number(w);
  const height = Number(h);
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? { w: Math.round(width), h: Math.round(height) } : null;
}

// A drawn cover's address at one size: /api/covers/<kind>/<id>?...&s=<size>, on this site or absolute.
// This computer's own address, which mediaUrl would wrongly move to https.
const LOCAL = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\//;

const DRAWN = /^(?:https:\/\/[^/]+)?\/api\/covers\/(?:playlist|mixtape|mix)\/[^?#]+\?(?:[^#]*&)?s=\d+/;

export function picture(stored: string | null | undefined, kind: ImageKind, size?: { w?: number | null; h?: number | null }): StoredPicture {
  if (!stored || !stored.trim()) return { image: null, original: null };
  const address = stored.trim();
  if (DRAWN.test(address)) return { image: { src: address.replace(/([?&]s=)\d+/, "$1{rung}"), kind }, original: address };
  // the Mac app's own server and its hub answer on plain http at this computer's own address
  if (LOCAL.test(address)) return { image: null, original: address };
  return { image: imageRef(address, { kind, w: size?.w, h: size?.h }), original: fallbackOriginal(address) };
}

/**
 * An account picture, moving where the spot features it (`moving`) and the account wears a moving picture
 * (lib/avatar-moving.ts); everywhere else, and for anyone whose device asks for less motion, its still. Spread it into
 * <Picture> like picture(). Its fallback is the still's original, never the GIF itself, which can be megabytes.
 */
export function avatarPicture(stored: string | null | undefined, moving = false): StoredPicture & { still?: ImageRef | null } {
  const still = picture(stored, "avatar");
  const gif = moving ? movingOf(stored) : null;
  const ref = gif ? imageRef(gif, { kind: "avatar" }) : null;
  return ref && still.image ? { image: ref, original: still.original, still: still.image } : still;
}

// Hosts a browser must never be sent to for a picture (CLAUDE.md: no Deezer, no Last.fm, ever).
const BANNED_HOST = /(?:^|\.)(?:dzcdn|deezer|lastfm|audioscrobbler)(?:\.|$)|(?:^|\.)last\.fm$/i;
// Cover Art Archive and the archive.org storage it hands out: through our picture server only.
const ARCHIVE_HOST = /(?:^|\.)(?:coverart)?archive\.org$/i;

/**
 * The address to fall back to when the ladder can't answer: ours only. A picture whose original lives at
 * Cover Art Archive is served through our picture server or not at all (2026-11-08, the image lock-in: the
 * fallback sent browsers straight to archive.org for about half the catalog whenever a size was slow), and
 * a banned host is never asked. Other outside hosts keep their original as the fallback, the stations'
 * hosts on the ladder's list included (artist photos not yet stored, a station's art when its size fails).
 */
function fallbackOriginal(address: string): string | null {
  const url = mediaUrl(address);
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return url;
  }
  if (BANNED_HOST.test(host) || ARCHIVE_HOST.test(host)) return null;
  return url;
}

/** One rung of a stored picture as an address, or the original when the ladder cannot serve it. */
export function ladderSrc(stored: string | null | undefined, rung: ImageRung, kind: ImageKind = "cover"): string | null {
  const { image, original } = picture(stored, kind);
  return image ? imageUrl(image, rung) : original;
}
