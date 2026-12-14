"use client";

/**
 * Whether the player is a rail on this window or pinned along the top (PlayerDock), in a file of its own: the album
 * page's arrival asks it, and reaching it through PlayerDock made every album page wait for the dock's styling
 * before it drew (board #1454). PlayerDock reads the same answer and re-exports it.
 */

import { useSyncExternalStore } from "react";
import { inPanelFrame } from "@/lib/app-surface";

/** Wide enough for the rail: at 1100 the page keeps 700 beside a 400 rail. In the account window's side panel
 *  (lib/app-surface PANEL_FRAME) the page is drawn with a 400 strip on its left that the window keeps out of
 *  sight (taste.module.css), so beside any panel (380 at the least) the rail goes in that strip, never along the
 *  top; only a phone's sheet is narrower. */
const WIDE = "(min-width: 1100px)";
const WIDE_IN_PANEL = "(min-width: 780px)";

/** A media query, live. False on the server; the dock only mounts on a click, by when it is read. */
function useMedia(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(q).matches,
    () => false,
  );
}

/** The player is a rail on this window (wide), not pinned along the top: the arrival asks, to know whether
 *  its song goes to the rail or stays at the top of the page. */
export function useRailWide(): boolean {
  return useMedia(useWideQuery());
}

/** The rail's breakpoint for this page: the window's, or the side panel's. */
function useWideQuery(): string {
  const panel = useSyncExternalStore(
    () => () => {},
    () => inPanelFrame(),
    () => false,
  );
  return panel ? WIDE_IN_PANEL : WIDE;
}
