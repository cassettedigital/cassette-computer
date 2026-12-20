"use client";

/**
 * The record's light frost from one read of its cover (card #1879), in a file of its own: only the surfaces that draw the
 * wash (the window's player, the now-playing card, the window's Resume) read the frost's ink, and from colour.ts the
 * ink's math would ride onto every page that only wants a record's colour (the speed budgets).
 */

import { useEffect, useState } from "react";
import { frostInk, frostLift, frostLiftColour } from "@discovery/cassette-kit/frost";
import { NO_COLOUR, accentOf, coverColor, coverLight } from "./colour";

export type Frost = { light: string | null; accent: string; ink: string; lift?: string };
const NO_FROST: Frost = { light: null, accent: NO_COLOUR, ink: NO_COLOUR };

/**
 * A record's wash from one read of its cover (the light frost, card #1879): the light (coverTiny), its accent (accentOf),
 * and the ink words on the frost wear (the kit's frostInk on each paper, read against the light's own pixels, as a
 * light-dark() pair), and the paper laid over a dark light on the light paper (frostLift, for Ambient's `lift`). Before the read lands, and for a grey or unreadable cover, the ink is the paper's (NO_COLOUR).
 */
export function useCoverFrost(src: string | null | undefined): Frost {
  const [read, setRead] = useState<Frost>(NO_FROST);
  useEffect(() => {
    if (!src) {
      setRead(NO_FROST);
      return;
    }
    let live = true;
    void Promise.all([coverColor(src), coverLight(src)]).then(([c, l]) => {
      if (!live) return;
      const accent = accentOf(c);
      const lights = l?.lights ?? null;
      const ink = accent.startsWith("#") ? `light-dark(${frostInk(accent, lights, "light")}, ${frostInk(accent, lights, "dark")})` : NO_COLOUR;
      setRead({ light: l?.src ?? null, accent, ink, lift: frostLiftColour(frostLift(lights, "light")) });
    });
    return () => {
      live = false;
    };
  }, [src]);
  return read;
}
