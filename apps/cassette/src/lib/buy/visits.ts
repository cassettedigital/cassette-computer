/**
 * The stores a person goes to most (card 1739; the founder, 2026-12-17: "we should have generally sticky stores in the
 * list. And not just a single binary - 'the one you clicked last', but weighted recommendations based on most frequently
 * visited"). Each store a person opens from Buy gains a visit; old visits count less and less (half again every 60
 * days), so a store you've moved on from sinks back. Pure, so it's tested on its own (visits.test.ts); BuyMenu keeps the
 * visits in the browser and a cookie carries the order, so a page drawn per request (Discover) leads with it.
 */

export type Visits = Record<string, { w: number; at: number }>;

const HALF_LIFE_MS = 60 * 24 * 60 * 60 * 1000;
/** Below this a store has faded out of your stores: about four months since one visit. */
const FADED = 0.25;
const KEY = /^[a-z][a-z0-9]{1,23}$/;
const MOST = 24;

const decayed = (v: { w: number; at: number }, now: number) =>
  v.w * Math.pow(0.5, Math.max(0, now - v.at) / HALF_LIFE_MS);

/** Visits as kept, made safe: anything broken is left out. */
export function readVisits(raw: unknown): Visits {
  const out: Visits = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const o = v as { w?: unknown; at?: unknown } | null;
    if (
      !KEY.test(k) ||
      !o ||
      typeof o.w !== "number" ||
      typeof o.at !== "number" ||
      !(o.w > 0) ||
      !Number.isFinite(o.at)
    )
      continue;
    out[k] = { w: Math.min(o.w, 1000), at: o.at };
    if (Object.keys(out).length >= MOST) break;
  }
  return out;
}

/** One more visit to a store, the old ones counted at what they're worth now. */
export function noteVisit(visits: Visits, key: string, now: number): Visits {
  if (!KEY.test(key)) return visits;
  const was = visits[key];
  return {
    ...visits,
    [key]: { w: (was ? decayed(was, now) : 0) + 1, at: now },
  };
}

/** Your stores by how much you go to them, most first (a tie: the one you went to last), the faded ones left out. */
export function oftenStores(visits: Visits, now: number): string[] {
  return Object.entries(visits)
    .map(([k, v]) => ({ k, w: decayed(v, now), at: v.at }))
    .filter((x) => x.w >= FADED)
    .sort((a, b) => b.w - a.w || b.at - a.at)
    .map((x) => x.k);
}

/** The order as the cookie carries it ("bn.ebay"), and back; one key on its own is the old cookie (the store clicked last). */
export const oftenCookieValue = (often: string[]) =>
  often.slice(0, 8).join(".");
export const oftenFromCookie = (value: string | null | undefined): string[] => {
  let raw = value ?? "";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return [];
  }
  return raw
    .split(".")
    .filter((k) => KEY.test(k))
    .slice(0, 8);
};
