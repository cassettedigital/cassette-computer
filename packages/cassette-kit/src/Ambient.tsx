"use client";

import s from "./ambient.module.css";

/**
 * The one wash behind a record (tokens.json wash: the iPhone Now Playing's AmbientCoverBackdrop, which the founder called
 * right on 2026-11-29), for the window's player and every card that's lit by its record (the website's CoverGlass draws
 * through it). Three layers inside the host's corners: the room (the record's colour at one steady strength, read from
 * --wash-room on the host), the light (`light`: the cover drawn tiny and already blurred, the app's coverTiny, stretched
 * past the host, a touch stronger while it plays) and the glass (the frame's sunken paper, thinnest by the cover).
 * `ramp` "down" for a picture above its words (the player), "across" for a picture at a card's start.
 */
export function Ambient({ light, playing, ramp = "down" }: { light: string | null; playing: boolean; ramp?: "down" | "across" }) {
  return (
    <span className={s.ambient} data-wash="" data-playing={playing || undefined} data-ramp={ramp} aria-hidden="true">
      {/* the light: decorative, drawn from the cover itself */}
      {light ? <img className={s.ambientLight} src={light} alt="" /> : null}
      <span className={s.ambientGlass} />
    </span>
  );
}
