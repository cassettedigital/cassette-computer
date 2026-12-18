"use client";

/**
 * What a person saved, in the browser (round Save): one light read of /api/saves?v=2&keys=1 per page (keys alone),
 * shared by every Save key on it, so a cover's Save shows its state as a song row's does (BUG-1282), and one write path, POST and DELETE
 * /api/saves, that the server sends to the right store. A save shows at once and is put back if the cloud says no.
 *
 * A save's key is its kind and its id as the read names them: "song:11420085", "song:local:<id>", "record:3912803",
 * "artist:clinic", "air_song:<id>".
 */

import { useEffect, useSyncExternalStore } from "react";
import type { RemoveReason, SavedKeys, StoredSource } from "@/lib/saved/shape";
import { letGo } from "@/lib/fetch-missed";

type State = { status: "idle" | "loading" | "ready" | "out"; keys: ReadonlySet<string> };
let state: State = { status: "idle", keys: new Set() };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

/** Read what's saved, once per page (again after `forget`). */
async function load(): Promise<void> {
  if (state.status !== "idle") return;
  set({ status: "loading" });
  try {
    // the light read: keys alone, never the full list, on every page with a Save key (hostile review 2, H4)
    const res = await fetch("/api/saves?v=2&keys=1", { cache: "no-store" });
    if (res.status === 401) return set({ status: "out", keys: new Set() });
    const data = (await res.json()) as SavedKeys;
    const keys = new Set<string>(data.keys ?? []);
    set({ status: "ready", keys });
  } catch {
    set({ status: "ready" });
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Whether this is saved: what the page drew it with (`initial`) until the read lands, then the read's answer. */
export function useSaved(key: string | null, initial = false): boolean {
  useEffect(() => void load(), []);
  const snap = useSyncExternalStore(subscribe, () => state, () => state);
  if (!key || snap.status !== "ready") return initial;
  return snap.keys.has(key);
}

/** Where a save is being made, from the page it's made on. */
export function sourceHere(path: string = typeof window === "undefined" ? "/" : window.location.pathname): StoredSource {
  const radio = path.match(/^\/(?:desk\/)?radio\/([a-z0-9][a-z0-9-]*)/);
  if (radio) return { kind: "radio", stationId: radio[1] };
  if (/^\/(desk\/)?discover/.test(path)) return { kind: "discover" };
  if (/^\/(desk\/)?search/.test(path)) return { kind: "search" };
  if (/^\/(desk\/)?album\//.test(path)) return { kind: "record" };
  if (/^\/(desk\/)?artist\//.test(path)) return { kind: "artist" };
  return { kind: "unknown" };
}

export type SaveRequest = Record<string, unknown> & { kind: string };

/** Save one thing. "signed-out" when there's no one to save it for; false when the cloud said no. */
export async function saveIt(key: string, body: SaveRequest): Promise<true | false | "signed-out"> {
  const keys = new Set(state.keys);
  keys.add(key);
  set({ keys });
  try {
    const res = await fetch("/api/saves", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: sourceHere(), ...body }) });
    if (res.status === 401) {
      unmark(key);
      return "signed-out";
    }
    if (!res.ok) {
      letGo(res);
      unmark(key);
      return false;
    }
    return true;
  } catch {
    unmark(key);
    return false;
  }
}

function unmark(key: string) {
  const keys = new Set(state.keys);
  keys.delete(key);
  set({ keys });
}

/** Take one thing out (or settle it: added to a playlist, bought). The body that puts it back, for Undo. */
export async function removeIt(key: string, kind: string, id: string, reason: RemoveReason = "removed"): Promise<SaveRequest | null | "signed-out"> {
  unmark(key);
  try {
    const res = await fetch("/api/saves", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id, reason }) });
    if (res.status === 401) return "signed-out";
    if (!res.ok) {
      letGo(res);
      const keys = new Set(state.keys);
      keys.add(key);
      set({ keys });
      return null;
    }
    const data = (await res.json()) as { removed: { restore: SaveRequest } | null };
    return data.removed?.restore ?? null;
  } catch {
    const keys = new Set(state.keys);
    keys.add(key);
    set({ keys });
    return null;
  }
}

/** Put a removed save back where it was (Undo), with the body the removal answered. */
export async function restoreIt(key: string, restore: SaveRequest): Promise<boolean> {
  return (await saveIt(key, restore)) === true;
}
