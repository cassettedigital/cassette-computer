"use client";

import { Tile, type TileProps } from "./Tile";

/**
 * RecordTile (design wave 5 stop 3d, board #1155; the navigator's go on stop 3b's pictures): one record in a grid or
 * a shelf, the same part in the website's grids and the Mac and Windows windows', so a change in one place is a change
 * in all (the founder, 11-20). It is the Tile's record form:
 *
 *   cover   the page's art for the record (the website's Sleeve, the window's Art over a Sleeve: a missing cover shows
 *           its name typeset, never a blank box), 2px corners (R-round), the one cover shadow and the kit's faint ring,
 *           and CoverArt's one hover lift (3px on the spring). Its keys ride up with it, growing in where they sit: the
 *           play disc (big and centred on the website, the founder's 11-06 hover-play; in its corner in the window,
 *           where a click on the picture selects), "more" in the window, and the website's Buy and Save (CoverActions,
 *           `over`) where a page offers them
 *   name    the name role (21/700, condensed, D19), its compact step (18) in the compact frames and in a one-line
 *           shelf under 560 (the founder's B, 2026-11-28): two lines at most in a grid, one in a shelf, then cut, and
 *           no empty line held (the founder, 2026-11-29)
 *   line    the meta role, the page's words for it ("ARTIST · YEAR" on the website, the artist in the window)
 *   note    why this record is here, a short sentence, when the page says
 *   here    the record you are on, on its own page's band: a short bar in its colour under the cover (CoverMark's), and
 *           not a link
 *
 * Its name takes up to two lines in a grid, the kit's or a page's, and one line in a shelf (R2-shelf.caption: "Shelves
 * cut, grids full"): a kit Shelf says so itself, a page's own shelf passes `shelf`. It holds no empty line for a longer
 * neighbour: the name and its line sit together (the founder, 2026-11-29).
 */
export function RecordTile(props: Omit<TileProps, "shape" | "count" | "record">) {
  return <Tile {...props} record />;
}
