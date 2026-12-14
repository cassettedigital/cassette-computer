"use client";

/**
 * Heads in the avatar picker: a head drawn as a disc, and the maker's rows. Every choice is the kit's PictureChoice.
 *
 * The maker takes the picker's groups' place while a person edits (2026-11-27): a tab's few rows of choices (Face,
 * Hair, Eyes, Extras, Backdrop; the tabs themselves sit in the picker's pinned top, with the keys and Save). A row of
 * looks previews the head with that choice on; a row of colours is plain swatches. Every pick goes on at once, even one
 * that fights something; the picker says what in a line under the name. Heads are drawn live from lib/avatar-heads and
 * kept as a plain picture once worn.
 *
 * Sizes (the founder, 2026-11-28: the rows "end so soon" on a wide pane, and bigger choices show what each is): every
 * look in the maker is one size, as big as the pane lets nine sit on a line (up to 96; on a phone, seven), and each row
 * breaks into as few lines as fit, its lines as even as they can be (14 as 7 and 7, 9 as 5 and 4). A colour is half a
 * look's size.
 */

import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { PictureChoice } from "@discovery/cassette-kit";
import { HAT_INKS, applyHead, headSvgRound, isOn, nameOf, rowOff, rowsFor, type HeadRow, type HeadSpec } from "@/lib/avatar-heads/heads";
import styles from "./ProfileAvatarPicker.module.css";

/**
 * What moved between two looks of a head, as the parts that should come to life (space-separated): "all" for a new
 * face (a pop, then its hair, eyes and hat arriving a beat apart), "disc" for a change the whole head carries (skin,
 * backdrop, mouth), or the parts themselves as one is picked in the maker (a hat drops on, an eye blinks open, hair
 * settles, glasses slide on). A part taken off just goes.
 */
export function partsMoved(a: HeadSpec, b: HeadSpec): string {
  const diff = (k: keyof HeadSpec) => JSON.stringify(a[k]) !== JSON.stringify(b[k]);
  const parts: string[] = [];
  if ((diff("hat") || diff("hatC")) && b.hat) parts.push("hat");
  if (diff("hair") || diff("hairC")) parts.push("hair");
  if (diff("eye") || diff("lashes") || diff("eyeS")) parts.push("eye");
  if (diff("wear") && b.wear) parts.push("wear");
  if (diff("ear") && b.ear) parts.push("ear");
  if (diff("face") && b.face) parts.push("face");
  if (diff("neck") && b.neck) parts.push("neck");
  // a new face: a different shape, or several parts at once
  if (diff("shape") || parts.length > 2) return "all";
  if (diff("skin") || diff("ground") || diff("mouth")) parts.push("disc");
  return parts.join(" ");
}

/**
 * A head on its own round ground, `size` across (pixels, or any CSS length): the circle is drawn, no border or shadow.
 * `alive` (the big picture of what you're wearing, the one focal point) moves what changes each time the head does, and
 * only then: the drawing is put in once per look, so the page drawing itself again (a tab changed, a hint came and went)
 * never replays it (the founder, 2026-11-28: "The face shouldn't animate when the user just changes tabs").
 */
export const HeadDisc = memo(function HeadDisc({ spec, size, label, alive }: { spec: HeadSpec; size: number | string; label?: string; alive?: boolean }) {
  const svg = useMemo(() => headSvgRound(spec), [spec]);
  const el = useRef<HTMLSpanElement>(null);
  const drawn = useRef<string | null>(null);
  const last = useRef<HeadSpec | null>(null);
  // a head that has just come on (from a letter or a photo) arrives as a new face does
  const moved = useMemo(() => (!alive ? "" : !last.current ? "all" : last.current !== spec ? partsMoved(last.current, spec) : ""), [alive, spec]);
  useLayoutEffect(() => {
    last.current = spec;
    if (el.current && drawn.current !== svg) {
      el.current.innerHTML = svg;
      drawn.current = svg;
    }
  }, [spec, svg]);
  return (
    <span
      ref={el}
      className={styles.headDisc}
      data-moved={moved || undefined}
      style={{ "--disc": typeof size === "number" ? `${size}px` : size } as React.CSSProperties}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
});

/** One size for every look in the maker, and how many fit on a line, for a pane `width` wide. */
const GAP = 12;
export function makerSizes(width: number): { size: number; fit: number } {
  // nine to a line on a pane with room for them at 56 or more; on a narrower one (a phone) seven, so the 14s still break
  // as 7 and 7, as today's maker does there
  const nine = (width - 8 * GAP) / 9;
  // whole pixels down, so a line of them never runs a pixel past its width
  const size = Math.floor(Math.min(96, Math.max(32, nine >= 56 ? nine : (width - 6 * GAP) / 7)));
  return { size, fit: Math.max(1, Math.floor((width + GAP) / (size + GAP))) };
}
/** A row of `n` in as few lines as fit `fit`, its lines as even as they can be. */
const perLine = (n: number, fit: number) => Math.ceil(n / Math.ceil(n / fit));

function Row({ row, cur, onPick, size, fit }: { row: HeadRow; cur: HeadSpec; onPick: (s: HeadSpec) => void; size: number; fit: number }) {
  const off = rowOff(row, cur);
  // a colour is half a look's size, so as many again fit on its line
  const swatch = Boolean(row.swatch);
  const chip = swatch ? Math.max(28, Math.round(size / 2)) : size;
  const cols = perLine(row.opts.length, swatch ? Math.floor((fit * (size + GAP)) / (chip + GAP)) : fit);
  return (
    <div className={styles.makerRow}>
      <span className={styles.groupLabel}>{row.label}</span>
      <div
        className={styles.makerGrid}
        style={{ "--cols": cols, "--chip": `${chip}px` } as React.CSSProperties}
        role="group"
        aria-label={row.label}
      >
        {row.opts.map((v, i) => {
          const on = !off && isOn(cur, row.key, v);
          const s = applyHead(cur, row.key, v);
          const label = row.swatch === "colour" ? `${row.label} ${i + 1}` : row.swatch === "pair" ? `Hat colour ${i + 1}` : nameOf(row.key, v);
          const colour = row.swatch === "colour" ? String(v) : row.swatch === "pair" ? HAT_INKS[Number(v)]! : undefined;
          return (
            <PictureChoice key={String(v)} pressed={on} disabled={off} onPress={() => !on && onPick(s)} label={label} colour={colour}>
              {/* a cut is shown with the hat off, so every cut can be seen */}
              {!colour && <HeadDisc spec={row.hatOff ? { ...s, hat: null } : s} size="var(--chip)" />}
            </PictureChoice>
          );
        })}
      </div>
    </div>
  );
}

/** The maker's rows for the tab `tab` of the head `cur`, sized for a pane `width` wide; every pick calls `onPick`. */
export function HeadMaker({ cur, tab, onPick, width }: { cur: HeadSpec; tab: string; onPick: (s: HeadSpec) => void; width: number }) {
  const { size, fit } = makerSizes(width);
  return (
    <div className={styles.maker}>
      {rowsFor(tab, cur).map((r) => (
        <Row key={`${r.key}:${r.label}`} row={r} cur={cur} onPick={onPick} size={size} fit={fit} />
      ))}
    </div>
  );
}
