/**
 * Rough Trade's fold in Buy (card 1718; the founder's calls, 2026-12-18): open by default whenever the record has special
 * copies, closed only once this person has closed it, and that choice kept for every record in this browser
 * (localStorage `cassette.buy.fold.roughtrade`, read only once the page is up). Open with special copies, it sits right
 * after the stores the person uses most ("not outranking sites the user REGULARLY clicks on"), after the artist's own
 * store when there are none; closed, it goes back to wherever Buy's usual order puts it. Which of the two is settled
 * when Buy opens, never while it's open, so no row moves under the pointer. Pure, tested in fold.test.ts.
 */

export const FOLD_KEY = "cassette.buy.fold.roughtrade";

export type FoldKept = "open" | "closed" | null;

/** What this browser kept, read safely. */
export function readFold(raw: string | null | undefined): FoldKept {
  return raw === "open" || raw === "closed" ? raw : null;
}

/** Whether the fold opens: a record with special copies, unless this person closed it. Open is also what lifts Rough
 *  Trade in the order (placeRoughTrade), read as Buy opens. */
export function foldOpen(special: boolean, kept: FoldKept): boolean {
  return special && kept !== "closed";
}

/** The artist's own stores, the ones a lifted Rough Trade follows where a person has no stores of their own yet. */
const ARTISTS_OWN = ["direct", "bandcamp"];

/**
 * Buy's order with Rough Trade lifted: after every store at the top (Cassette Direct, your own list, the ones you go
 * to most); with none there, after the artist's own store, which comes up with it. Not lifted, or already at the top
 * (your own store), the order is as it was.
 */
export function placeRoughTrade<T extends { key: string }>(order: { yours: T[]; priced: T[]; rest: T[] }, lifted: boolean): { yours: T[]; priced: T[]; rest: T[] } {
  if (!lifted || order.yours.some((o) => o.key === "roughtrade")) return order;
  const all = [...order.priced, ...order.rest];
  const rt = all.find((o) => o.key === "roughtrade");
  if (!rt) return order;
  const up = order.yours.length ? [] : ARTISTS_OWN.flatMap((k) => all.filter((o) => o.key === k)).slice(0, 1);
  const moved = new Set<T>([rt, ...up]);
  return {
    yours: [...order.yours, ...up, rt],
    priced: order.priced.filter((o) => !moved.has(o)),
    rest: order.rest.filter((o) => !moved.has(o)),
  };
}
