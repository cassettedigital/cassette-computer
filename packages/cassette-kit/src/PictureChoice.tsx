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
