/**
 * The desk window's columns, as DeskShell and desk.module.css draw them: the library rail, the page, the side view. One
 * home for the two widths where the window gives way, so the shell's media queries and every drawing of a window at a
 * given width (the state plans' frames, #1293) agree:
 *
 *   the rail      17% of the window between 204 and 248 (desk.module.css --side); under 1180 it folds to its 72 icons
 *   the side view tokens.json hold.aside (300 to 380, 26vw); under 980 it floats over the page and takes no width
 */
import { SYSTEM } from "@discovery/cassette-kit/scales";

export const RAIL = { min: 204, vw: 17, max: 248, folded: 72 } as const;
/** Under this width the rail folds to its icons on its own (opened by hand, it floats over the page). */
export const RAIL_FOLDS_BELOW = 1180;
/** Under this width the side view floats over the page instead of taking a column. */
export const ASIDE_FLOATS_BELOW = 980;
export const NARROW_RAIL = `(max-width: ${RAIL_FOLDS_BELOW - 0.02}px)`;
export const NARROW_ASIDE = `(max-width: ${ASIDE_FLOATS_BELOW - 0.02}px)`;

const fluid = (w: number, z: { min: number; vw: number; max: number }) => Math.min(z.max, Math.max(z.min, (z.vw / 100) * w));

/** The page's column in a window `w` wide: the rail (folded when the window folds it, or by hand) and the side view
    (docked, unless the window floats it or it's put away) taken off. */
export function paneWidth(w: number, { slim = false, aside = true }: { slim?: boolean; aside?: boolean } = {}): number {
  const rail = slim || w < RAIL_FOLDS_BELOW ? RAIL.folded : fluid(w, RAIL);
  const side = aside && w >= ASIDE_FLOATS_BELOW ? fluid(w, SYSTEM.hold.aside) : 0;
  return Math.round(w - rail - side);
}
