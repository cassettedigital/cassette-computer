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

/** A device's right-click menu on the map. */
export function deviceMenu(dev: Removable, onRemove: (dev: Removable) => void): MenuEntry[] {
  return [{ label: REMOVE_LABEL, onSelect: () => onRemove(dev) }];
}
