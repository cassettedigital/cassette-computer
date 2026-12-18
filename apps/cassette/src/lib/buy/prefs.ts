/**
 * Your stores (card 1739): how a person's Buy is set up, kept on their account so it follows them to every device, and
 * the rules every Buy reads it by. Pure: no React, no database, safe on the server and in the browser (prefs.test.ts).
 *
 * The founder's calls, 2026-12-17:
 *   - your own list, in your order ("I like the 'your list' approach"), with switches above it that suit how you shop
 *     "without necessarily prescribing every single store", and Never show below it, "just as easy to ELIMINATE stores
 *     as we do to ADD stores" (someone who "will just NEVER want to see an amazon link");
 *   - "Yours first": your stores lead Buy's menu, the first one on a record is the store its button names;
 *   - Stores in: "Follow where you are + a choice".
 *
 * What each setting does with the data we have today:
 *   mine      your stores, in your order: they lead the menu, and the first one a record has is its button.
 *   never     stores Buy never shows you, on any record.
 *   buys      what you buy: Everything, Vinyl and CDs, or Downloads. Buy's menu opens on that kind (its chips), by what
 *             each store sells, never a guess about the record; you can still switch on the menu itself.
 *   cheapest  stores with a price first, cheapest first (today's order). Off, the rest is A to Z, prices or not.
 *   country   null follows where you are; a country picks its stores (Amazon is the one store with a storefront per
 *             country today; every other store is US only).
 *
 * Cassette Direct (the artist's own sale) leads whenever a record has it (the founder, 2026-12-17: "the only way Cassette
 * Direct shouldn't show up as the top result, is if users have explicitly banned it"): it can be put in Never show, never
 * in your list, which it is above. After your list come the stores you go to most (lib/buy/visits.ts: "weighted
 * recommendations based on most frequently visited"), then the rest in Buy's own order.
 */

import { STORE_KEYS, STORES, storeOffered } from "./stores";

/** The stores a person can list or hide, by key (BuyOption.key) and name: every store in lib/buy/stores.ts, the one list
 *  of stores with their kinds, which the listener's and the artist's Stores pages both draw by kind. */
export const LISTED_STORES: ReadonlyArray<{ key: string; name: string }> = STORE_KEYS.filter(storeOffered).map((key) => ({ key, name: STORES[key].name }));

/** The countries a person can pick for Stores in: every one with a store of its own here. Amazon's storefronts today
 *  (lib/affiliates/amazon.ts AMAZON_COUNTRIES, held equal by prefs.test.ts); every other store is US only. */
export const STORE_COUNTRIES: readonly string[] = ["US", "CA", "MX", "BR", "GB", "IE", "DE", "AT", "CH", "FR", "BE", "NL", "IT", "ES", "PT", "SE", "PL", "TR", "AE", "SA", "EG", "IN", "JP", "SG", "AU"];

export type BuyKind = "all" | "physical" | "digital";

export type BuyPrefs = {
  mine: string[];
  never: string[];
  buys: BuyKind;
  cheapest: boolean;
  country: string | null;
};

export const NO_BUY_PREFS: BuyPrefs = { mine: [], never: [], buys: "all", cheapest: true, country: null };

/** The artist's own sale (buy.ts). */
export const DIRECT = "direct";

/** The most stores either list holds: more than Buy will ever offer, so a tampered list can't grow without end. */
const MOST = 24;
const KEY = /^[a-z][a-z0-9]{1,23}$/;

const keys = (v: unknown): string[] => {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const k of v) if (typeof k === "string" && KEY.test(k) && !out.includes(k) && out.length < MOST) out.push(k);
  return out;
};

/** Settings as stored or sent, made whole and safe: unknown or broken parts read as their defaults. A store in both lists
 *  is hidden (Never show is the stronger word). Keys of stores Buy no longer offers are kept, so a store that comes back
 *  comes back where it was. */
export function readBuyPrefs(v: unknown): BuyPrefs {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const never = keys(o.never);
  // Cassette Direct is above your list already: it can only be hidden
  const mine = keys(o.mine).filter((k) => !never.includes(k) && k !== DIRECT);
  const buys: BuyKind = o.buys === "physical" || o.buys === "digital" ? o.buys : "all";
  const cheapest = o.cheapest !== false;
  const country = typeof o.country === "string" && STORE_COUNTRIES.includes(o.country) ? o.country : null;
  return { mine, never, buys, cheapest, country };
}

/** Whether a person has set anything at all (a person who never opened the page reads exactly as today). */
export const setAnything = (p: BuyPrefs) =>
  p.mine.length > 0 || p.never.length > 0 || p.buys !== "all" || !p.cheapest || p.country !== null;

/** A record's stores without the ones you never want to see. */
export function shownStores<T extends { key: string }>(options: T[], prefs: BuyPrefs | null): T[] {
  return prefs && prefs.never.length > 0 ? options.filter((o) => !prefs.never.includes(o.key)) : options;
}

/** The order a record's stores lead in, before Buy's own: Cassette Direct, your list, then the stores you go to most
 *  (`often`, lib/buy/visits.ts). Hidden stores are never in it. */
function leading(keysHere: string[], prefs: BuyPrefs | null, often: string[]): string[] {
  const hidden = prefs?.never ?? [];
  const out: string[] = [];
  for (const k of [DIRECT, ...(prefs?.mine ?? []), ...often]) if (keysHere.includes(k) && !hidden.includes(k) && !out.includes(k)) out.push(k);
  return out;
}

/**
 * The store a record's Buy names: Cassette Direct when the record has it; else your first store it has; else the store
 * you go to most; else our pick (buy.ts); else the first store it has. Hidden stores never lead.
 */
export function leadStore(keysHere: string[], prefs: BuyPrefs | null, often: string[], pick: string | null): string | null {
  const first = leading(keysHere, prefs, often)[0];
  if (first) return first;
  const here = keysHere.filter((k) => !(prefs?.never ?? []).includes(k));
  if (pick && here.includes(pick)) return pick;
  return here[0] ?? null;
}

/** A record's stores that lead (Cassette Direct, your list, the ones you go to most, in that order), and the rest in
 *  Buy's own order. */
export function splitYours<T extends { key: string }>(options: T[], prefs: BuyPrefs | null, often: string[] = []): { yours: T[]; others: T[] } {
  const order = leading(options.map((o) => o.key), prefs, often);
  if (order.length === 0) return { yours: [], others: options };
  return { yours: order.flatMap((k) => options.filter((o) => o.key === k)), others: options.filter((o) => !order.includes(o.key)) };
}

/* ── the copy each device keeps, so a page drawn per request (Discover) draws Buy right from the first frame ── */

/** Your stores and the ones you hide, as a cookie: "mine=bandcamp.ebay&never=amazon". Only the two lists: the rest
 *  changes nothing until a menu opens. */
export const BUY_PREFS_COOKIE = "taste-buy-prefs";

export function prefsCookieValue(p: BuyPrefs): string {
  return `mine=${p.mine.join(".")}&never=${p.never.join(".")}`;
}

export function prefsFromCookie(value: string | null | undefined): BuyPrefs | null {
  if (!value) return null;
  let raw = value;
  try {
    raw = decodeURIComponent(value);
  } catch {
    return null;
  }
  const q = new URLSearchParams(raw);
  const list = (k: string) => (q.get(k) ?? "").split(".").filter(Boolean);
  const p = readBuyPrefs({ mine: list("mine"), never: list("never") });
  return p.mine.length > 0 || p.never.length > 0 ? p : null;
}
