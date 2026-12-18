/**
 * Home's On repeat in the Mac and Windows window: the kit's quick cards in whole rows (BUG-1473; R-whole-rows, the
 * founder, 2026-11-06: one short row says that's all there is, a short second row says we stopped in the wrong place).
 * The columns step with the page's width, never with how many records there are (desk.module.css .quickGrid: two
 * across, three from a pane of 864, four from 1134), so every card is one size at a width. The window keeps up to two
 * rows at the widest (ON_REPEAT_ASK, which Home's On repeat row fills: lib/home-shelves/listening's take), and the grid
 * shows two full rows when it has them, else one, else the few there are. A record this computer doesn't hold is
 * dropped before it gets here (useOnMac), never hidden, so the count the grid culls by is the count drawn.
 *
 * Its own module, apart from Shelves.tsx, so the state plan (scripts/ci/states/on-repeat.states.tsx) draws the grid
 * the window draws without reaching the desk's server code.
 */
import type { ReactNode } from "react";
import d from "./desk.module.css";

/** Two rows at the widest the grid goes (four across). */
export const ON_REPEAT_ASK = 8;

export function QuickGrid({ children }: { children: ReactNode[] }) {
  return <ol className={d.quickGrid}>{children.slice(0, ON_REPEAT_ASK)}</ol>;
}
