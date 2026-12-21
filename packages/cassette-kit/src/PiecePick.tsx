/**
 * PiecePicks: pick which piece of a thing is being worked on, each drawn as itself with its name under it (the merch
 * maker's Front and Back, drawn from the very print; Printful's photos of the shirt for its worn look). The picked one
 * is ringed in the ink. A column beside the canvas, or a row under it where the column is narrow (`flow`). The faces
 * are the editor's own pictures, sized by the piece (`w`, `h`). PieceFace: a piece drawn as itself that isn't picked
 * here (the sleeves, which print what runs onto them). Its own file and sheet, so only an editor carries it.
 */

import type { CSSProperties, ReactNode } from "react";
import p from "./piecepick.module.css";

export function PiecePicks({ label, flow = "column", children }: { label: string; flow?: "column" | "row"; children: ReactNode }) {
  return (
    <div className={p.picks} data-flow={flow} role="radiogroup" aria-label={label}>
      {children}
    </div>
  );
}

export function PiecePick({ checked, onPick, name, w, h, children }: { checked: boolean; onPick: () => void; name: string; w: number; h: number; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className={p.pick} onClick={onPick}>
      <span className={p.face} style={{ "--face-w": `${w}px`, "--face-h": `${h}px` } as CSSProperties}>
        {children}
      </span>
      <span>{name}</span>
    </button>
  );
}

export function PieceFace({ label, w, h, children }: { label: string; w: number; h: number; children: ReactNode }) {
  return (
    <span className={p.face} role="img" aria-label={label} style={{ "--face-w": `${w}px`, "--face-h": `${h}px` } as CSSProperties}>
      {children}
    </span>
  );
}
