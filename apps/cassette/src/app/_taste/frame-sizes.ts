/**
 * The `sizes` of picture frames whose box the CSS works out from the page's width, written out for the browser, which
 * picks a picture's size from `sizes` before the page is laid out (board #1457: frames that said they were wider than
 * drawn took a size or two too big, so more bytes and slower pictures, most on phones). Each names the CSS rule it
 * follows, and frame-sizes.test.ts holds each to that rule across the widths people use. A frame of one fixed size
 * says it where it is drawn ("44px"); these are the ones that move.
 *
 * Media queries read the window's width. That is the taste container's (`.body`, which the CSS's cqi reads) on a phone,
 * and within a scrollbar's width of it on a computer that draws one, close enough for a choice between sizes.
 */

/** The record beside the list on a wide artist page (artist.module.css .viewCover: min(320px, 100%), 320px wherever it shows). */
export const PANEL_COVER = "320px";

/**
 * The artist header's front cover (artist.module.css .introGrid --cv: clamp(124px, 38cqi, 168px) under 760). From 760
 * it asks for the record panel's size, not its own (188px to 272px): the front cover is the lead record, the one the
 * panel opens on, so the two share one download (BUG-998). A phone draws no panel.
 */
export const STACK_FRONT = `(max-width: 326px) 124px, (max-width: 442px) 38vw, (max-width: 759px) 168px, ${PANEL_COVER}`;

/**
 * The covers behind it, drawn at 0.88 of its side (.stackCover's scale(0.88); 0.9 for a stack of two): under 760 that of
 * clamp(124px, 38cqi, 168px), from 760 of clamp(188px, 19cqi, 272px). Pointed at, one grows to the front's size, a touch
 * softer for the moment it is lifted.
 */
export const STACK_BACK =
  "(max-width: 326px) 109.2px, (max-width: 442px) 33.44vw, (max-width: 759px) 147.9px, (max-width: 989px) 165.5px, (max-width: 1431px) 16.72vw, 239.4px";

/**
 * A kit shelf's tile across the taste wrap: Discover's shelves (tile.module.css .shelfSection, 2 to 8 columns by the
 * shelf's own width, a step every 180px from 350, 12px apart; taste.module.css .wrap, 20px gutters under 760, 32px from
 * it, at most 1200px wide).
 */
export const SHELF_TILE =
  "(max-width: 389px) calc(50vw - 26px), (max-width: 569px) calc(33.34vw - 21.33px), (max-width: 749px) calc(25vw - 19px), (max-width: 759px) calc(20vw - 17.6px), (max-width: 773px) calc(25vw - 25px), (max-width: 953px) calc(20vw - 22.4px), (max-width: 1133px) calc(16.67vw - 20.66px), (max-width: 1263px) calc(14.29vw - 19.43px), 161.2px";

/** One of a shelf tile's four covers (SetArt's two by two: a playlist, a label's shared piece, an outlet's decade): half
 *  the shelf tile, SHELF_TILE. */
export const SHELF_QUARTER = "(max-width: 759px) 25vw, 81px";

/**
 * The album page's band, More by and Albums like (album.module.css: 120px tiles under 760; from it .band's --n columns
 * 24px apart across the wrap, 5, then 6 from 960, then 7 from 1200).
 */
export const BAND_TILE =
  "(max-width: 759px) 120px, (max-width: 959px) calc(20vw - 32px), (max-width: 1199px) calc(16.67vw - 30.66px), (max-width: 1263px) calc(14.29vw - 29.71px), 150.9px";

/**
 * The focal artist face (artists.module.css .rows.big .face: clamp(64px, 6cqi, 84px)): Artists like on an artist page.
 * Its own box, so a photo stored with its size asks for the size it is drawn at by its own shape (board #1457).
 */
export const ARTIST_FACE_BIG = "(max-width: 1066px) 64px, (max-width: 1399px) 6vw, 84px";

/**
 * RecordGrid's cover (records.module.css .grid across the taste wrap: 2 columns 16px apart, 3 from 560, 4 from 760 and
 * 20px apart, 6 from 1100).
 */
export const RECORD_TILE =
  "(max-width: 559px) calc(50vw - 28px), (max-width: 759px) calc(33.34vw - 24px), (max-width: 1099px) calc(25vw - 31px), (max-width: 1263px) calc(16.67vw - 27.33px), 183.34px";

/**
 * A station page's mark, the opener's square (radio/[slug]/station.module.css .artCol: 168px under 760; from it the
 * first 4 of 12 columns of the wrap, clamp(20px, 2.6cqi, 36px) apart, at most 360px).
 */
export const STATION_ART = "(max-width: 759px) 168px, (max-width: 769px) calc(33.34vw - 34.67px), (max-width: 1206px) calc(31.6vw - 21.33px), 360px";

/**
 * A tile in the kit's Grid (tile.module.css .grid: as many 150px-or-wider columns as fit, 12px apart) on a wide account
 * pane: account search. On a phone the pane is the window less its 20px gutters (pane.module.css), so its box is
 * exact. On a computer the pane narrows with the rail and the side panel the person opens and drags, so it says the
 * widest a tile of two or more columns can be (150px + 162px / 2), never smaller than the box.
 */
export const PANE_GRID_TILE = "(max-width: 351px) calc(100vw - 40px), (max-width: 513px) calc(50vw - 26px), (max-width: 675px) calc(33.34vw - 21.33px), (max-width: 760px) calc(25vw - 19px), 231px";

/** A station's programme card picture (radio/[slug]/air.module.css .tile --art: clamp(116px, 12cqi, 156px)). */
export const AIR_CARD = "(max-width: 966px) 116px, (max-width: 1299px) 12vw, 156px";

/**
 * The same kit shelf's tile in the account window's Discover (account/discover/_parts/Shelves.tsx: its records, artists
 * and stations), across the pane rather than the taste wrap (studio.module.css .app: the window's rail
 * clamp(220px, 17vw, 248px) beside it; pane.module.css: 32px gutters, at most the 1200px frame; to 760 the rail is a bar
 * on top and the gutters 20px). With the side panel open the shelves narrow, and their tiles keep the size asked for
 * here, a little over their box.
 */
export const PANE_SHELF_TILE =
  "(max-width: 389px) calc(50vw - 26px), (max-width: 569px) calc(33.34vw - 21.33px), (max-width: 749px) calc(25vw - 19px), (max-width: 760px) calc(20vw - 17.6px), (max-width: 813px) calc(33.34vw - 102.66px), (max-width: 993px) calc(25vw - 80px), (max-width: 1173px) calc(20vw - 66.4px), (max-width: 1294px) calc(16.67vw - 57.33px), (max-width: 1366px) calc(13.84vw - 20.66px), (max-width: 1458px) calc(11.86vw - 19.42px), (max-width: 1511px) calc(14.29vw - 54.85px), 161.15px";

/** An outlet page's record, the cover beside its quote (press/[slug]/press.module.css .row): 112px on a phone, 200px from 760. */
export const OUTLET_COVER = "(max-width: 759px) 112px, 200px";
/** A writer page's record (writers/[slug]/writer.module.css .row): on a phone the cover runs the column's width over its
 *  quote, 480px at most; from 760 it sits beside it at 200px, as the outlet page's does (the founder, 2026-12-19). */
export const WRITER_COVER = "(max-width: 519px) calc(100vw - 40px), (max-width: 759px) 480px, 200px";
