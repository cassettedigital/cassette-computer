"use client";

/**
 * A picture choice (2026-11-27, the account picture picker first): one choice drawn as the thing itself, in a circle,
 * where a word would say less than the picture does. Three forms:
 * - a picture: `children` is the picture, a disc the caller draws (a face, a letter, a photo) at the size its row needs
 * - a colour: `colour` is the colour to pick, or two split corner to corner (a hat's two inks), in a small round swatch
 * - an empty place: `empty` names the glyph for how a person fills it with their own (upload a photo, make a face),
 *   drawn as a dashed circle at the row's picture size (--choice, 44 unless the row sets it). It is never lit while
 *   empty: once filled, the row draws the picture instead.
 * Lit with the kit's selected ring while `pressed` (a gap of the paper, then the selected fill), a faint ring on
 * pointing, the keyboard's ring on focus. A row on another paper sets --choice-paper so the gap matches it. `label`
 * names it for a screen reader and as its tooltip, since a picture has no words of its own.
 *
 * Words to choose between are Chip; views of one thing are Tabs (Segmented in the panes).
 */

import type { CSSProperties, ReactNode } from "react";
import { Glyph, ICON, type GlyphName } from "./Glyph";
import c from "./choice.module.css";

export function PictureChoice({
  pressed,
  onPress,
  label,
  disabled,
  colour,
  empty,
  children,
}: {
  /** lit: this is the choice in force */
  pressed: boolean;
  onPress: () => void;
  /** what it is, read out and shown on pointing */
  label: string;
  disabled?: boolean;
  /** a colour to pick (or two, split corner to corner) instead of a picture */
  colour?: string | [string, string];
  /** a place to fill with your own: the glyph for how */
  empty?: GlyphName;
  children?: ReactNode;
}) {
  const ink = typeof colour === "string" ? { "--ink": colour } : colour ? { "--ink": colour[0], "--ink-2": colour[1] } : undefined;
  return (
    <button
      type="button"
      className={c.choice}
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onPress}
      data-form={colour ? "colour" : empty ? "empty" : "picture"}
    >
      {colour ? (
        <span className={c.swatch} data-split={Array.isArray(colour) || undefined} style={ink as CSSProperties} />
      ) : empty ? (
        <span className={c.empty}>
          <Glyph name={empty} size={ICON.control} />
        </span>
      ) : (
        children
      )}
    </button>
  );
}

/**
 * A picture still on its way (2026-12-04, the account picture's upload first; the founder: "Pull in a still/preview
 * asap, and then put a spinner on top of it"): laid over the picture it is about, so the person looks at the picture
 * and sees it going. The play disc's veil and round face (PlayOver), holding the kit's loading mark turning while
 * there's no telling how long (as a busy key's glyph turns), and once `done` is known (0 to 1) a ring in the progress
 * orange drawing round as it goes. It fills the box it is put in, which the caller positions over the picture and
 * rounds as the picture is; `label` says what is under way.
 */
export function PictureBusy({ done, label }: { done?: number | null; label: string }) {
  const part = typeof done === "number" ? Math.round(Math.min(1, Math.max(0, done)) * 100) : null;
  return (
    <span className={c.busy} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={part ?? undefined}>
      <span className={c.busyFace}>
        {part === null ? (
          <span className={c.busyTurn}>
            <Glyph name="loading" size={ICON.prominent} />
          </span>
        ) : (
          <svg viewBox="0 0 24 24" className={c.busyRing} aria-hidden="true" focusable="false" style={{ "--done": part } as CSSProperties}>
            <circle cx="12" cy="12" r="8.5" pathLength={100} />
            <circle cx="12" cy="12" r="8.5" pathLength={100} />
          </svg>
        )}
      </span>
    </span>
  );
}
