"use client";

import type { CSSProperties } from "react";
import s from "./ambient.module.css";

/**
 * The one wash behind a record (tokens.json wash: the light frost, card #1879; the founder, 2026-12-19: "B, light frost"),
 * for the window's player and every card that's lit by its record (the website's CoverGlass draws through it). Two layers
 * inside the host's corners, on the paper: the light (`light`: the cover drawn tiny and already blurred, the app's
 * coverTiny, stretched past the host, its colours lifted a little, a touch stronger while it plays) and the frost (the play
 * key's paper glass, thicker: its wash, its sheen, and a card's rim). Words on it take the record's ink for the frost
 * (frost.ts frostInk, the app's useCoverFrost in _taste/cover-frost.ts), never the ink made for flat paper. `ramp` "down" for a picture above its
 * words (the phones' player: the frost thickens under the keys and times), "across" for a picture at a card's start
 * (flat at the body: a card's words are its name and its artist), "beside" for a picture beside small words all down the
 * host (the window's player: flat at the foot, where words under 24 read). `lift` the paper laid over a dark light on the
 * light paper (frost.ts frostLiftColour of the record's frostLift; the app's useCoverFrost gives it).
 */
export function Ambient({ light, playing, ramp = "down", lift }: { light: string | null; playing: boolean; ramp?: "down" | "across" | "beside"; lift?: string }) {
  return (
    <span className={s.ambient} style={lift ? ({ "--frost-paper": lift } as CSSProperties) : undefined} data-wash="" data-playing={playing || undefined} data-ramp={ramp} aria-hidden="true">
      {/* the light: decorative, drawn from the cover itself */}
      {light ? <img className={s.ambientLight} src={light} alt="" /> : null}
      <span className={s.ambientGlass} />
    </span>
  );
}
