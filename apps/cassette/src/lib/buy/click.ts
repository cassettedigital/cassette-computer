/**
 * Every click on a Buy, counted (the founder, 2026-12-04: it "follows the buy button wherever it may appear and doesn't
 * require constant checking in on because we added a new buy button but never thought to add any form of metrics").
 *
 * The one Buy button (album/[slug]/BuyMenu.tsx) calls countBuyClick from the one function its main half and every store
 * row go through, so a Buy drawn anywhere, in any form (the button, a cover's key, a song's row, a partner's pitch), is
 * counted with no work of its own. Nothing a caller passes decides whether a click counts.
 *
 * What a click says: the store, whether its link carried a tracking tag (earns), whether the row showed a price, the
 * record (and the song, from a song's Buy), the page it was on (its path, never the query), the Buy's form, whether it
 * was the main half or a pick from the list, whether that store was already the person's own, the app it ran in, and
 * whether someone was signed in. Never who: no account, no address. The country is added on the server.
 *
 * The store link itself is never touched. It stays the store's own link in the page, opened by the browser, with no
 * Cassette address in between: Amazon closed the account over one such hop (2026-09-11, BUG-335), and every network
 * has to see the click came from our page. The count travels beside it, in a beacon the browser sends as the page goes.
 *
 * Pure except countBuyClick (the browser's half), so the server's check (cleanBuyClick) is tested here.
 */

import { APP_UA_TOKEN } from "@/lib/app-surface";
import { inDesktopApp } from "@/lib/open-outside";

export const BUY_CLICK_PATH = "/api/buy/click";

/** The Buy's form: the split button, a cover's key, or a song's row (its own rows and its record's under them). */
export const BUY_FORMS = ["button", "cover", "song"] as const;
/** The key's main half, or a row picked from the list. */
export const BUY_VIA = ["button", "list"] as const;
/** The website in a browser, the iPhone app's web view, or the Mac and Windows app's window. */
export const BUY_APPS = ["web", "app", "desk"] as const;

export type BuyForm = (typeof BUY_FORMS)[number];
export type BuyVia = (typeof BUY_VIA)[number];
export type BuyApp = (typeof BUY_APPS)[number];

export type BuyClick = {
  /** The store's key (BuyOption["key"]), or "thanks" for a station's thank-you row. Any store added later counts as
   *  it is: the check reads the key's shape, not a list, so a new store is never dropped for being new. */
  store: string;
  earns: boolean;
  priced: boolean;
  /** The record's slug. */
  record: string | null;
  /** A song's Buy: the song's catalog id. */
  song: number | null;
  page: string;
  form: BuyForm;
  via: BuyVia;
  usual: boolean;
  app: BuyApp;
  signedIn: boolean;
};

const STORE = /^[a-z][a-z0-9-]{1,39}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/;
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;

/** A page's path, as a click names it: the path alone (a query or a fragment can carry anything), at most 300. */
export function pagePath(href: string): string | null {
  if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//")) return null;
  const path = href.split(/[?#]/)[0];
  return path.length > 0 && path.length <= 300 && /^[\x21-\x7e]+$/.test(path) ? path : null;
}

/** What the server keeps of a click the browser sent, or null for anything that isn't one. */
export function cleanBuyClick(raw: unknown): BuyClick | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const store = typeof r.store === "string" && STORE.test(r.store) ? r.store : null;
  const page = typeof r.page === "string" ? pagePath(r.page) : null;
  const form = oneOf(BUY_FORMS, r.form);
  const via = oneOf(BUY_VIA, r.via);
  const app = oneOf(BUY_APPS, r.app);
  if (!store || !page || !form || !via || !app) return null;
  const record = typeof r.record === "string" && SLUG.test(r.record) ? r.record : null;
  const song = typeof r.song === "number" && Number.isInteger(r.song) && r.song > 0 && r.song < 2 ** 31 ? r.song : null;
  return {
    store,
    earns: r.earns === true,
    priced: r.priced === true,
    record,
    song,
    page,
    form,
    via,
    usual: r.usual === true,
    app,
    signedIn: r.signedIn === true,
  };
}

/** Which app this page runs in, read in the browser: the desktop app's window, the iPhone app's web view, or the web. */
export function buyApp(): BuyApp {
  if (typeof window === "undefined") return "web";
  if (inDesktopApp()) return "desk";
  // the iPhone app names itself in its web view's user agent
  if (navigator.userAgent.includes(APP_UA_TOKEN)) return "app";
  return "web";
}

/** Count one click: a beacon the browser sends even as the page goes. Never waits, never throws, never navigates. */
export function countBuyClick(c: Omit<BuyClick, "page" | "app">): void {
  try {
    const body = JSON.stringify({ ...c, page: window.location.pathname, app: buyApp() });
    if (navigator.sendBeacon?.(BUY_CLICK_PATH, body)) return;
    void fetch(BUY_CLICK_PATH, { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    // a count is never worth an error in front of a person
  }
}
