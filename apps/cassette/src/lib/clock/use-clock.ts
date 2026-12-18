"use client";

/**
 * The person's clock in the browser (lib/clock/hour-cycle.ts says how it's chosen; board card 1743).
 *
 * Null until it's known, and always null in the server's drawing and the browser's first frame, so a page built ahead
 * stays the same for everyone and never draws one clock and then swaps to the other: a time is said once, in the
 * right clock. Known at once when the browser's languages name a region ("en-GB"); a plain "en" asks /api/geo for the
 * visitor's country once a visit (kept in sessionStorage), and says no time until it answers. If it can't answer,
 * 24-hour.
 */

import { useCallback, useSyncExternalStore } from "react";
import { hourCycleFor, needsCountry, timeOfDay, type HourCycle } from "./hour-cycle";
import { missed } from "@/lib/fetch-missed";

const KEPT = "cassette.clock-country";
const listeners = new Set<() => void>();
let known: HourCycle | null = null;
let asking = false;

function languages(): string[] {
  const list = navigator.languages?.length ? [...navigator.languages] : [navigator.language];
  return list.filter(Boolean);
}

function keptCountry(): string | null {
  try {
    return sessionStorage.getItem(KEPT);
  } catch {
    return null;
  }
}

/** What's known now, without asking anyone. */
function snapshot(): HourCycle | null {
  if (known) return known;
  const langs = languages();
  if (!needsCountry(langs)) return (known = hourCycleFor(langs));
  const kept = keptCountry();
  return kept === null ? null : (known = hourCycleFor(langs, kept));
}

/** A plain "en": ask the visitor's country once. */
function ask(): void {
  if (snapshot() || asking) return;
  asking = true;
  fetch("/api/geo", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : missed(r, null)))
    .catch(() => null)
    .then((j: { country?: unknown } | null) => {
      const country = typeof j?.country === "string" ? j.country : "";
      try {
        sessionStorage.setItem(KEPT, country);
      } catch {}
      known = hourCycleFor(languages(), country);
      listeners.forEach((f) => f());
    });
}

function subscribe(f: () => void): () => void {
  listeners.add(f);
  ask();
  return () => listeners.delete(f);
}

/** "h12" or "h23" once known; null in the server's drawing, the first frame, and while a plain "en" waits. */
export function useHourCycle(): HourCycle | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** A time of day in the person's clock ("9:00 PM", "21:00"), or null while their clock isn't known yet. */
export function useClock(): (at: Date | number | string | null | undefined, o?: Parameters<typeof timeOfDay>[2]) => string | null {
  const cycle = useHourCycle();
  return useCallback((at, o) => (cycle ? timeOfDay(at, cycle, o) : null), [cycle]);
}
