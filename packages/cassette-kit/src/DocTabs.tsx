/**
 * DocTabs: the documents open in one piece of work, as tabs to move between (the merch maker's products in a set: an
 * all-over tee, a second one blank). Each tab is its document's own colour as a dot (the fabric), its name as written
 * in the body type, and a Light when something in it needs a look; the open one is ringed in the ink. `add` ends the
 * row: a Menu with what can be added. A row that runs short wraps. Its own file and sheet, so only an editor carries
 * it.
 */

import type { CSSProperties, ReactNode } from "react";
import { Light } from "./Light";
import d from "./doctabs.module.css";

export type DocTab = { id: string | number; name: string; colour?: string; needs?: "warning" | "danger" };

export function DocTabs({ label, tabs, open, onOpen, add }: { label: string; tabs: DocTab[]; open: number; onOpen: (index: number) => void; add?: ReactNode }) {
  return (
    <div className={d.tabs}>
      <div className={d.list} role="tablist" aria-label={label}>
        {tabs.map((t, i) => (
          <button key={t.id} type="button" role="tab" aria-selected={i === open} className={d.tab} onClick={() => i !== open && onOpen(i)}>
            {t.colour && <span className={d.dot} style={{ "--dot": t.colour } as CSSProperties} aria-hidden="true" />}
            <span>{t.name}</span>
            {t.needs && <Light tone={t.needs} size="small" />}
          </button>
        ))}
      </div>
      {add}
    </div>
  );
}
