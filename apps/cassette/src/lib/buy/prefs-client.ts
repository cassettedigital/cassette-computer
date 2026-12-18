"use client";

/**
 * Your store settings in the browser (card 1739): every Buy on a signed-in page reads them here. One copy per device
 * (localStorage), asked for again from the account (GET /api/account/buy-prefs) at most every ten minutes, and once per
 * page however many Buys it draws, so a change made on another device arrives within minutes. The Stores page keeps
 * what it saves here at once. Two lists also go into a cookie (lib/buy/prefs.ts BUY_PREFS_COOKIE), so a page drawn per
 * request (Discover) draws each Buy with its right store from the first frame.
 *
 * Signed out, Buy reads no settings: they belong to an account.
 */

import { useEffect, useState } from "react";
import { BUY_PREFS_COOKIE, prefsCookieValue, readBuyPrefs, type BuyPrefs } from "./prefs";
import { missed } from "@/lib/fetch-missed";

const KEY = "taste:buy-prefs";
const FRESH_MS = 10 * 60 * 1000;

let asked: Promise<void> | null = null;
const listeners = new Set<(p: BuyPrefs) => void>();

function readHere(): { prefs: BuyPrefs; at: number } | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as { prefs?: unknown; at?: unknown };
    return { prefs: readBuyPrefs(o.prefs), at: typeof o.at === "number" ? o.at : 0 };
  } catch {
    return null;
  }
}

/** Keep settings on this device (and tell every Buy on the page). */
export function keepPrefsHere(prefs: BuyPrefs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ prefs, at: Date.now() }));
  } catch {
    // private window or blocked storage: this page still has them
  }
  try {
    document.cookie = `${BUY_PREFS_COOKIE}=${encodeURIComponent(prefsCookieValue(prefs))}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // blocked: a page drawn per request corrects its Buy once it's up
  }
  for (const l of listeners) l(prefs);
}

function askAccount(): Promise<void> {
  asked ??= fetch("/api/account/buy-prefs", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : missed(r, null)))
    .then((d: { prefs?: unknown } | null) => {
      if (d?.prefs) keepPrefsHere(readBuyPrefs(d.prefs));
    })
    .catch(() => {
      // offline or signed out since: the copy here stands
    });
  return asked;
}

/** A signed-in person's store settings: this device's copy at once, the account's when it's been a while. Null signed
 *  out, and on the first frame (a page is drawn before the browser's storage can be read). */
export function useBuyPrefs(signedIn: boolean): BuyPrefs | null {
  const [prefs, setPrefs] = useState<BuyPrefs | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    const here = readHere();
    if (here) setPrefs(here.prefs);
    listeners.add(setPrefs);
    if (!here || Date.now() - here.at > FRESH_MS) void askAccount();
    return () => {
      listeners.delete(setPrefs);
    };
  }, [signedIn]);
  return signedIn ? prefs : null;
}
