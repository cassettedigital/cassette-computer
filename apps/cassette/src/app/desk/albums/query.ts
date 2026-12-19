/**
 * The Albums page's search and what it finds, for the page (a server component reads ?q= from its address) and for the
 * window's Albums and its waiting form (desk/Shelves.tsx) alike. No "use client": a server page calls these.
 */
import type { DeskAlbum } from "../types";

/** The search the page shows, from its address (?q=, as Search's Albums link writes it): trimmed, at most 80 letters. */
export function albumsQuery(q: string | string[] | null | undefined): string {
  return (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 80) ?? "";
}

/** The albums a search finds, by title or artist; every album with no search. */
export function albumsMatching(shelf: readonly DeskAlbum[], q: string): DeskAlbum[] {
  const needle = q.toLowerCase();
  return needle ? shelf.filter((a) => a.title.toLowerCase().includes(needle) || a.artist.toLowerCase().includes(needle)) : [...shelf];
}
