"use client";

/**
 * A fold whose line is a key (a member of Fold, D15): a row's own key, in the place its other keys take, that opens
 * what it holds under the whole row, and closes it again. Linux's Download on /apps is the first (the founder,
 * 2026-12-18: "it should live to the right of [its figures] almost LIKE it's a download button, but it's an accordion
 * instead", so a row with several files adds no height until asked). The key is the kit's line key with the chevron
 * trailing, turned while open; what it holds is drawn either way and only hidden, so it reads without script.
 *
 * It returns the key and what it holds side by side, marked data-fold-key and data-fold-body: where each sits in its
 * row is the row's business. It takes no class and no style.
 */

import { useId, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Glyph, ICON } from "./Glyph";
import f from "./fold.module.css";

export function FoldKey({ line, label, open, children }: { line: string; label: string; open?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(!!open);
  const id = useId();
  return (
    <>
      <span className={f.key} data-fold-key="">
        <Button
          look="line"
          aria-expanded={shown}
          aria-controls={id}
          aria-label={label}
          onClick={() => setShown((v) => !v)}
          trail={<Glyph name="chevron" size={ICON.small} />}
        >
          {line}
        </Button>
      </span>
      <div id={id} className={f.keyBody} data-fold-body="" hidden={!shown}>
        {children}
      </div>
    </>
  );
}
