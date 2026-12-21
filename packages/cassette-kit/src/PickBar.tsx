/**
 * PickBar: the bar over an editor's canvas for what is picked (the merch maker's; the founder, 2026-12-18: the colour
 * controls belong to the picked thing, in a bar above the canvas). It says what is picked, its face and its name, or
 * a quiet "Nothing picked"; then the picked thing's controls (its colours, its effect, its crop), a quiet word when
 * the bar has one to say, and at its end what acts on the whole thing (its warning with the fixes, Delete, ···). One
 * line holding its height, until its column runs short: then its controls wrap onto more lines, the end keeping to the
 * right. ThingFace: a planted thing's small face, its picture, shape or words in a tile, for the bar, a list's rows
 * and the pointer. Their own file and sheet, so only an editor carries them.
 */

import type { CSSProperties, ReactNode } from "react";
import p from "./pickbar.module.css";

export function PickBar({
  face,
  name,
  quiet,
  note,
  end,
  label = "What's picked",
  children,
}: {
  /** the picked thing's face (ThingFace) */
  face?: ReactNode;
  /** what it is: its name, a count, or what's happening ("Crop") */
  name: ReactNode;
  /** nothing is picked: the name alone, quiet */
  quiet?: boolean;
  /** a quiet word after the controls ("Locked", how to crop) */
  note?: ReactNode;
  /** what acts on the whole thing, at the bar's end */
  end?: ReactNode;
  label?: string;
  /** the picked thing's controls */
  children?: ReactNode;
}) {
  return (
    <div className={p.bar} role="group" aria-label={label}>
      <span className={p.subject} data-quiet={quiet || undefined}>
        {face}
        <span className={p.name}>{name}</span>
      </span>
      {children}
      {note && <span className={p.note}>{note}</span>}
      {end && <span className={p.end}>{end}</span>}
    </div>
  );
}

export function ThingFace({ ink, ground, size = "row", children }: { ink?: string; ground?: string; size?: "row" | "pointer"; children?: ReactNode }) {
  const own = { ...(ink ? { "--ink": ink } : {}), ...(ground ? { "--ground": ground } : {}) } as CSSProperties;
  return (
    <span className={p.face} data-size={size} data-ground={ground ? "" : undefined} style={own} aria-hidden="true">
      {children}
    </span>
  );
}
