"use client";

/**
 * Waveform, WaveformAnimatedView: three 3pt bars in the record's tint.
 *
 * Its rules are its own sheet's (wave.module.css), so a page waits only for the parts it draws (board #1479).
 */

import s from "./wave.module.css";

export function Waveform({ live }: { live: boolean }) {
  return (
    <span className={s.wave} data-live={live || undefined} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
