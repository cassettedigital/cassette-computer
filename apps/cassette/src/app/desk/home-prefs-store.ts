/**
 * Home's choices in the window, between the person and the cloud (use-home-prefs.ts is the hook; this has no React, so
 * home-prefs-store.test.ts runs it against a slow cloud). Read once; a change draws at once and goes up whole, one at a
 * time, each with the choices as they are when it goes; the cloud's answer is drawn once no later change is waiting,
 * so a quick second change (the rail's Hide, then Show from a row, 2026-12-19) is never drawn over by the first one's
 * answer. Where the cloud can't keep them, the window goes back to the last choices kept and says so once.
 */
import { missed } from "@/lib/fetch-missed";
import { readHomePrefs } from "@/lib/home/prefs";
import { HOME_PREFS, type HomePrefs } from "@/lib/home/types";

const ROUTE = "/api/sync/home/prefs";
/** what the toast says when the cloud couldn't keep a choice: what happened to the person, in the house's "I" */
export const NOT_KEPT = "I couldn't save that, so your Home is back as it was.";
/** several changes failing together say so once */
const SAID_FOR = 8000;
let saidAt = 0;

let shown: HomePrefs = HOME_PREFS;
let kept: HomePrefs = HOME_PREFS;
let read = false;
let going: Promise<unknown> = Promise.resolve();
/** changes drawn and not yet answered */
let waiting = 0;
const heard = new Set<() => void>();

const draw = (p: HomePrefs) => {
  if (p === shown) return;
  shown = p;
  for (const fn of heard) fn();
};

/** The choices as the window draws them. */
export const prefsShown = () => shown;
export const subscribePrefs = (fn: () => void) => {
  heard.add(fn);
  return () => void heard.delete(fn);
};

export function readPrefsOnce() {
  if (read) return;
  read = true;
  void fetch(ROUTE, { credentials: "include" })
    .then(async (r) => {
      // no choices read: let the answer go (lib/fetch-missed), and ask again the next time a part reads them
      if (!r.ok) {
        read = false;
        return missed(r, undefined);
      }
      kept = readHomePrefs(((await r.json()) as { prefs?: unknown }).prefs);
      draw(kept);
    })
    .catch(() => {
      // asked again the next time a part reads them
      read = false;
    });
}

/** Send the choices as they are now. Resolves to whether the cloud kept them. */
async function keep(kept_: () => void): Promise<boolean> {
  try {
    const r = await fetch(ROUTE, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefs: shown }) });
    const body = (await r.json().catch(() => null)) as { prefs?: unknown; error?: unknown; message?: unknown } | null;
    if (!r.ok || !body?.prefs) {
      console.warn("Home's choices weren't kept", r.status, body?.error ?? "", body?.message ?? "");
      return false;
    }
    kept = readHomePrefs(body.prefs);
    if (waiting === 1) draw(kept);
    kept_();
    return true;
  } catch (e) {
    console.warn("Home's choices weren't kept", e);
    return false;
  }
}

/**
 * A change: drawn at once, then sent. `then.kept` runs once the cloud keeps it (the window asks for Home again);
 * `then.say` gets the one line to show where it wasn't kept (`notKept`, else Home's).
 */
export function changePrefs(next: (now: HomePrefs) => HomePrefs, then: { kept: () => void; say: (line: string) => void; notKept?: string }): Promise<unknown> {
  const was = shown;
  draw(next(shown));
  if (shown === was) return going;
  waiting++;
  going = going.then(async () => {
    const ok = await keep(then.kept).finally(() => void waiting--);
    if (ok) return;
    draw(kept);
    if (Date.now() - saidAt < SAID_FOR) return;
    saidAt = Date.now();
    then.say(then.notKept ?? NOT_KEPT);
  });
  return going;
}

/** For the test: a window opened afresh. */
export function resetPrefsForTest() {
  shown = kept = HOME_PREFS;
  read = false;
  going = Promise.resolve();
  waiting = 0;
  saidAt = 0;
}
