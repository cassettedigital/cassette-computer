/* What a phone holds, as its detail on the Devices page shows it, from one list (the design director's review,
   2026-12-18, of a detail reading "Albums on it 231 of 243" over "On it · 0" and "None.": "don't ship a page that
   contradicts itself").

   The tile ("Albums on it"), the switch ("On it · N") and the covers under them all count the phone's summary
   (getDeviceSyncSummary): its on-it list. An album taken off on the phone and still there waits under Kept off, not
   in the tile. When the summary can't be read, what's on the phone isn't known: the tile keeps the library's coverage
   count (true, and all there is), the lists are marked unread, and the detail says it can't see them instead of
   "None." — and the account isn't switched to "what you choose", which would choose nothing for that phone and take
   everything off it at the next pass. */

import type { DeskHeld } from "./types";

type Summary<A> = { onPhoneAlbums: A[]; keptOffAlbums: A[] } | null | undefined;

/** A phone's albums count and lists from its summary, or (no summary) the coverage count with its lists unread */
export function phoneHeld<A>(summary: Summary<A>, present: number | null | undefined, heldOf: (a: A) => DeskHeld) {
  if (!summary) return { albums: present ?? null, held: [] as DeskHeld[], keptOff: [] as DeskHeld[], heldUnread: true as const };
  return { albums: summary.onPhoneAlbums.length, held: summary.onPhoneAlbums.map(heldOf), keptOff: summary.keptOffAlbums.map(heldOf) };
}

/** The words for a phone whose lists couldn't be read */
export const cantSee = (name: string) => `I can't see what's on ${name} right now. Try again in a minute.`;
