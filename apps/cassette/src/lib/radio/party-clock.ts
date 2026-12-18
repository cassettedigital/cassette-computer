/**
 * A radio night's times as words, on its own: the night's flyer is a card in the computer app's window (On now), and
 * the window's screens carry no file the public copy must not (export/check.mjs). party.ts reads the radio registry
 * (config/radio) and the social calendar's formats, both private, so the flyer and its schedule take the clock from
 * here, not from there (export/walk-private.test.mjs fails if they reach party.ts again; 0.5.62-dev.4's Mac build was
 * refused on 2026-12-18 until they didn't). party.ts passes it on for its own readers.
 */

import { timeOfDay, type HourCycle } from "@/lib/clock/hour-cycle";

/** "6 PM", "6:30 PM" on `tz`'s clock, or "18:00", "18:30" for a reader whose country tells 24 hours (lib/clock: the
 *  night stays on its own city's time, only the 12 or 24 is the reader's). Empty while the reader's clock isn't known. */
export function clock(iso: string, tz: string, cycle: HourCycle | null): string {
  return cycle ? (timeOfDay(iso, cycle, { locale: "en-US", timeZone: tz, dropZeroMinutes: true }) ?? "").replace(/\s/g, " ") : "";
}
