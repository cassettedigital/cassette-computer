"use client";

/**
 * Remove device… in the Mac and Windows window (the founder, 12-17: "Yes of course I want to delete the old one (we need
 * to add a way to delete devices...)"). A device's right-click on the Devices map, the way the computer's own right-click
 * already works there (the founder, 2026-11-23), asks first with the computer's own alert (lib/ask, as every delete in
 * the window does), then removes it the one way the dashboard does too (lib/remove-device). The words say what happens:
 * a device a live sign-in answers for is signed out; a corded player is no longer filled; the music on it stays.
 */

import type { MenuEntry } from "@discovery/cassette-kit";
import { askToConfirm } from "@/lib/ask";
import { removeDevice, type Removed } from "@/lib/remove-device";
import type { DeskDevice } from "./types";

type Removable = Pick<DeskDevice, "id" | "name" | "platform" | "signedIn">;

/** The alert's words: what removing it does, plainly. */
export function removeQuestion(dev: Removable): string {
  const what =
    dev.platform === "usb"
      ? "This computer stops filling it."
      : dev.signedIn
        ? "This signs it out, and it stops getting music."
        : "It stops getting music.";
  return `Remove ${dev.name}?\n\n${what} The music already on it stays.`;
}

export const REMOVE_LABEL = "Remove device…";

type Ask = { ask?: typeof askToConfirm; remove?: typeof removeDevice };

/** Ask, then remove. Null when the answer was no (nothing sent); otherwise what the cloud said. */
export async function askAndRemove(dev: Removable, { ask = askToConfirm, remove = removeDevice }: Ask = {}): Promise<Removed | null> {
  if (!(await ask(removeQuestion(dev), { ok: "Remove" }))) return null;
  return remove(dev.id, dev.platform);
}

/** The alert for a pile's Remove all…: how many, which ring, what it does. */
export function removeAllQuestion(devs: readonly Removable[], ring: string): string {
  const signedIn = devs.some((d) => d.signedIn && d.platform !== "usb");
  const what = signedIn ? "The ones signed in are signed out, and none of them gets music." : "None of them gets music.";
  return `Remove all ${devs.length} devices ${ring.charAt(0).toLowerCase()}${ring.slice(1)}?\n\n${what} The music already on them stays.`;
}

/** A pile's Remove all…: ask once, then remove each the one way (one at a time, so the hub's own forgetting of a corded
    player follows each). Null when the answer was no; otherwise which went and which didn't. */
/** How many removes go at once: twenty old test phones go in about five round trips, not twenty. */
const AT_ONCE = 4;

/** `gone`: told of each device as it goes, so the map lets it go then (twenty one after another, with nothing leaving
    the map until the last, read as nothing happening: the founder's prototype, 2026-12-18). */
export async function askAndRemoveAll(
  devs: readonly Removable[],
  ring: string,
  { ask = askToConfirm, remove = removeDevice, gone }: Ask & { gone?: (dev: Removable) => void } = {},
): Promise<{ removed: Removable[]; failed: Removable[] } | null> {
  if (!(await ask(removeAllQuestion(devs, ring), { ok: "Remove all" }))) return null;
  const ok = new Map<Removable, boolean>();
  let next = 0;
  const lane = async () => {
    while (next < devs.length) {
      const dev = devs[next++];
      const done = (await remove(dev.id, dev.platform)).ok;
      ok.set(dev, done);
      if (done) gone?.(dev);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, devs.length) }, lane));
  // said in the ring's own order, whichever answered first
  return { removed: devs.filter((d) => ok.get(d)), failed: devs.filter((d) => !ok.get(d)) };
}

export const removeAllLabel = (n: number) => `Remove all ${n}…`;

/** A device's right-click menu on the map. */
export function deviceMenu(dev: Removable, onRemove: (dev: Removable) => void): MenuEntry[] {
  return [{ label: REMOVE_LABEL, onSelect: () => onRemove(dev) }];
}
