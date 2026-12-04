/**
 * A fold (design wave 4, D15: "When one line isn't enough: one short sentence in a Tip on the control, then a Fold or a
 * Help page for the rest"): a line that opens to what it holds, and closes again. The question and its chevron on one
 * row; the answer under it, at a reading measure. Built from /apps' questions; a real <details>, so it opens with no
 * script, by keyboard, and in a page read aloud.
 *
 * It takes no class and no style; where it sits is its parent's business.
 */

import type { ReactNode } from "react";
import { Glyph, ICON } from "./Glyph";
import f from "./fold.module.css";

export function Fold({ line, open, children }: { line: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details className={f.fold} open={open}>
      <summary className={f.line}>
        <span>{line}</span>
        <Glyph name="chevron" size={ICON.small} />
      </summary>
      <div className={f.body}>{children}</div>
    </details>
  );
}
