/**
 * The rail's library keys, Playlists, Stations and Albums, put in order and hidden (the founder, 2026-12-19: "I'd just
 * love to be able to reorder them and/or even hide them"; of the round's two pictures, "B, key and rows"). A hidden kind
 * leaves the switch and the list under All; its playlists, stations or albums stay in the library and on their own
 * pages. The list under All follows the keys' order. The choices are Home's (HomePrefs library, kept in the cloud), so
 * the rail is the same on every computer.
 *
 * Pure, so its test (rail-kinds.test.ts) runs what the rail runs. The rail's kinds are the desk's (LibraryRow's
 * "record" for an album); the cloud keeps them as lib/home's ("album").
 */
import type { HomePrefs, LibraryKindId } from "@/lib/home/types";

export type RailKind = "playlist" | "station" | "record";
type Library = HomePrefs["library"];

/** Today's order. */
const TODAY: readonly RailKind[] = ["playlist", "station", "record"];
const kept = (k: RailKind): LibraryKindId => (k === "record" ? "album" : k);
const drawn = (k: LibraryKindId): RailKind => (k === "album" ? "record" : k);

/** Every kind, in the person's order: the ones they placed, then the rest in today's order. */
export function kindOrder(lib: Library): RailKind[] {
  const placed = lib.order.map(drawn);
  return [...placed, ...TODAY.filter((k) => !placed.includes(k))];
}

/**
 * The kinds the rail shows, in order: the ones the person holds (`held`) and hasn't hidden. If that leaves nothing
 * (every kind they hold was hidden, on this computer or another), it shows what they hold, so the list is never empty
 * with no way back.
 */
export function shownKinds(lib: Library, held: readonly RailKind[]): RailKind[] {
  const order = kindOrder(lib).filter((k) => held.includes(k));
  const shown = order.filter((k) => !lib.hidden.includes(kept(k)));
  return shown.length ? shown : order;
}

/** The hidden kinds the person holds, in order: each one a Show line on the way back. */
export function hiddenKinds(lib: Library, held: readonly RailKind[]): RailKind[] {
  const shown = shownKinds(lib, held);
  return kindOrder(lib).filter((k) => held.includes(k) && !shown.includes(k));
}

/**
 * `k` moved to land in front of the shown key at `before` (the switch's own index; its length is the end). The kinds
 * that aren't shown keep their places around it. The whole order is written, so it holds on every computer.
 */
export function moveKind(lib: Library, shown: readonly RailKind[], k: RailKind, before: number): Library {
  const i = shown.indexOf(k);
  if (i < 0) return lib;
  const next = shown.filter((x) => x !== k);
  next.splice(Math.max(0, Math.min(next.length, before > i ? before - 1 : before)), 0, k);
  // the shown keys take their new order in the slots they hold; the rest stay where they are
  let n = 0;
  const order = kindOrder(lib).map((x) => (shown.includes(x) ? next[n++] : x));
  return { ...lib, order: order.map(kept) };
}

/** Move left or right by one shown key, or null where it can't go. */
export function stepKind(lib: Library, shown: readonly RailKind[], k: RailKind, by: -1 | 1): Library | null {
  const i = shown.indexOf(k);
  if (i < 0 || i + by < 0 || i + by >= shown.length) return null;
  return moveKind(lib, shown, k, by < 0 ? i - 1 : i + 2);
}

/** A kind hidden, or shown again. */
export function withKindHidden(lib: Library, k: RailKind, hide: boolean): Library {
  const id = kept(k);
  const hidden = lib.hidden.filter((x) => x !== id);
  return { ...lib, hidden: hide ? [...hidden, id] : hidden };
}

/** A kind's word on its key, its menu lines and its toast. */
export const KIND_WORDS: Record<RailKind, string> = { playlist: "Playlists", station: "Stations", record: "Albums" };
