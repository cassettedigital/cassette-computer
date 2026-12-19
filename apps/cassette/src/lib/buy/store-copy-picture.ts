/**
 * A store copy's own picture in Buy, asked for at the size it's drawn (the one named exception to the image ladder,
 * docs/reference/CASSETTE_IMAGES.md "Store copies in Buy"; the founder, 2026-12-18: "Use theirs"). Rough Trade's feed
 * shows each copy's own photo on its Shopify CDN (special copies, and since "A, the photo" the standard pressing), and a person picks the copy by it, so Buy draws that photo
 * rather than our cover. It is never copied into the ladder: the daily feed refresh keeps its address current, and the
 * CDN makes the size we ask for (`width`, one of the ladder's own rungs, so a 52px picture on a sharp screen is 120
 * pixels wide, about 12 KB against the original's 60).
 *
 * Only Buy's store-copy rows may draw one (StoreCopyPicture.tsx, in BuyMenu.tsx; held by store-copy-picture.test.ts and the image guard's
 * section 8, scripts/ci/store-copy-pictures.mjs); everywhere else the ladder rule stands.
 */

import type { ImageRung } from "@discovery/cassette-kit/images";

/** The one host a store copy's picture may come from. */
const HOST = "cdn.shopify.com";

/** The copy's picture at `rung` pixels wide, or null for an address off the store's CDN. */
export function storeCopyPicture(src: string | null | undefined, rung: ImageRung): string | null {
  if (!src) return null;
  let u: URL;
  try {
    u = new URL(src);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== HOST) return null;
  u.searchParams.set("width", String(rung));
  return u.toString();
}
