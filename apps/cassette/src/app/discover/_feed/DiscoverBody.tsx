/**
 * The Discover page's body, in the founder's order (feed-order.ts says what each part is and why), drawn from the
 * day's page as plain data (view.ts, made by feed-view.ts). One drawing for both windows: the website's /discover
 * (DiscoverFeed, under its title) and the desktop app's Discover (desk/Discover.tsx), so a change here is a change in
 * both.
 *
 *   Today's record → the day's angle and the listener's own shelves (signed in) → genres as versions → This month's find → New & notable → New from
 *   artists you love, and ones you might (signed in) or If you can't get enough of the new record from … (signed
 *   out) → the Radio band
 *
 * Every shelf is Shelf.tsx, the shared section head and the player kit's shelf; the two top picks are TopPick with the
 * album page's own buttons on the shared one-line row (own.tsx PickKeys). Each block sits at the page's one section
 * gap, and the shelves in a run closer, at a shelf's gap (order.module.css). The window passes its Radio band in
 * (`radio`): the website's tunes in and opens the station's page, the app's looks into a station in its side view.
 *
 * Reads nothing itself, so the desktop app's open-source copy carries it without the feed's reads.
 */

import type { ReactNode } from "react";
import { TopPick } from "@/app/discover/TopPick";
import { ShelfSection, Waiting, tokens as kit } from "@discovery/cassette-kit";
import type { Surface } from "@/lib/app-surface";
import { Accent } from "./Accent";
import { PickKeys, PickKeysWaiting } from "./own";
import { Shelves } from "./Shelf";
import { DiscoverTapsProvider } from "./taps";
import type { DiscoverHero, DiscoverView } from "./view";
import styles from "./feed.module.css";
import lanesStyles from "./lanes.module.css";

export function DiscoverBody({ view, signedIn, surface, radio }: { view: DiscoverView; signedIn: boolean; surface: Surface; radio: ReactNode }) {
  const { top, upper, find, lower } = view;
  // two runs of shelves either side of This month's find, or one run when the find is up top; the Radio band ends the
  // last run, at a shelf's gap like the shelves before it
  return (
    // a listener's taps: Not for me, I already know this, Less like this row (taps.tsx), each surface by its own door
    <DiscoverTapsProvider on={signedIn} surface={surface}>
      <div className={styles.feed}>
        {top && <Hero p={top} signedIn={signedIn} surface={surface} />}
        {find && upper.length > 0 && <Shelves shelves={upper} />}
        {find && <Hero p={find} signedIn={signedIn} surface={surface} />}
        <Shelves shelves={lower} after={radio} />
      </div>
    </DiscoverTapsProvider>
  );
}

/** A top pick (Today's record, This month's find): the cover and its words, the title in the record's colour, and the
 *  album page's own buttons on the shared row. */
function Hero({ p, signedIn, surface }: { p: DiscoverHero; signedIn: boolean; surface: Surface }) {
  return (
    <Accent cover={p.tint}>
      <TopPick
        id={p.id}
        slug={p.slug}
        title={p.title}
        cover={p.cover}
        kicker={p.kicker}
        artist={{ name: p.artist.name, href: `/artist/${p.artist.slug}` }}
        meta={p.meta ?? undefined}
        line={p.line}
        actions={<PickKeys p={p} signedIn={signedIn} surface={surface} />}
      />
    </Accent>
  );
}

/** Loading state while the page comes: the feed's own parts with nothing in them yet (inside the kit's Waiting), the
 *  top pick's waiting form (its cover, its words and its row of keys as bones) and two of the kit's shelves in theirs
 *  (a head, then as many whole tiles as the width holds), so the feed arrives where its shape stood (round skeletons,
 *  2026-12-09; the old copy laid the pick's keys out in a row of its own and the shelves' columns in a second copy). */
export function FeedSkeleton() {
  return (
    <Waiting label="Loading your feed">
      <div className={styles.feed}>
        <TopPick waiting actions={<PickKeysWaiting />} />
        <div className={`${kit.kit} ${kit.follow} ${lanesStyles.lanes}`}>
          <ShelfSection waiting={8} />
          <ShelfSection waiting={8} />
        </div>
      </div>
    </Waiting>
  );
}
