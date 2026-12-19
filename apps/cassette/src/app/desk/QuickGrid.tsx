/**
 * Home's On repeat in the Mac and Windows window: the kit's quick cards in whole rows (BUG-1473; R-whole-rows, the
 * founder, 2026-11-06: one short row says that's all there is, a short second row says we stopped in the wrong place).
 * The columns step with the page's width, never with how many records there are (desk.module.css .quickGrid: two
 * across, three from a pane of 864, four from 1134), so every card is one size at a width. How many it draws at each
 * column count is Home's (on-repeat.ts's fillOnRepeat, the founder, 2026-12-18: a first row past the two records on
 * repeat, a second only once those run past it), handed in as `drawn` and set on the list, so the sheet shows that many
 * at each width and hides the rest: one row, or two, never a part-filled second row. A record this computer doesn't
 * hold is dropped before it gets here (useOnMac), never hidden, so the count the grid culls by is the count drawn.
 *
 * Its own module, apart from Shelves.tsx, so the state plan (scripts/ci/states/on-repeat.states.tsx) draws the grid
 * the window draws without reaching the desk's server code.
 */
import type { ReactNode } from "react";
import d from "./desk.module.css";
import type { OnRepeatColumns } from "./on-repeat";

export function QuickGrid({ children, drawn }: { children: ReactNode[]; drawn: Record<OnRepeatColumns, number> }) {
  return (
    <ol className={d.quickGrid} data-two={drawn[2]} data-three={drawn[3]} data-four={drawn[4]}>
      {children}
    </ol>
  );
}
