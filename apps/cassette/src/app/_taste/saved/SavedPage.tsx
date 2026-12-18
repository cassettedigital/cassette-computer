"use client";

/**
 * Saved, the one place a person comes back to what they saved (round Save, card 1381). The same page on the website
 * (/saved, and Discover's second view) and in the Mac and Windows windows. It is not the library: a song you don't own
 * only ever plays as its preview here.
 *
 * The founder, 12-05, after seeing the piles built: "We don't need to actually try to ANSWER that question through
 * categorization, we just need to give them buttons to help them answer those questions, and the filters to do it",
 * and "Owned vs not owned should be a filter, too - they are two different categories of intent, entirely". So it shows
 * the read's one list in two switches of facts, never blended (lib/saved/shape.ts), the house's Tabs for each:
 *
 *   Yours | Not yours        then   Songs | Records   (Artists under Not yours, once one is saved)
 *
 * each choice only when it holds something, newest first under Today, This week and Earlier, opening on the view the
 * person used last (a cookie the server reads, so the first frame is already it). Yours › Songs is the saved-songs
 * playlist: the windows put Play and Shuffle over it (`songsHead`); the website never plays your library.
 *
 * Each row carries every key its facts allow (words where there's room, the glyphs that fit on a phone):
 *
 *   a song of yours            Add to playlist (pick several, ticked where it is), Share; the windows play it on a press
 *   a song you don't own       Preview, Buy (the song first, then its record's stores: the one BuyMenu), Share; on a
 *                              phone the row's own press is Preview, so the row keeps Buy beside a whole name
 *   a radio song not named yet Look for it
 *   a record you don't own     Preview (its page, where its songs preview), Buy (the record's own BuyMenu)
 *   a record of yours          its row: the windows play it, the website opens its page
 *   an artist                  their page, NEW on a new record
 *
 * and the filled bookmark that takes it out. Nothing settles: adding to a playlist keeps the song, buying moves it to
 * Yours once it's in the library, and only the person takes a save out, with the kit's Toast and Undo.
 */

import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Button, EmptyInvite, Glyph, SaveKey, SectionHead, Segmented, Toast, tokens, useMenu } from "@discovery/cassette-kit";
import { Picture } from "@discovery/cassette-kit/picture";
import { picture } from "@/lib/images/picture";
import { BuyMenu } from "@/app/(taste)/album/[slug]/BuyMenu";
import { ArtistRows } from "@/app/_taste/ArtistRows";
import { CoverActions } from "@/app/_taste/CoverActions";
import { searchFor } from "@/app/_taste/links";
import type { Playable } from "@/app/_taste/play";
import { usePlayer } from "@/app/_taste/player";
import { ShareSong } from "@/app/_taste/ShareSong";
import { SongList, type SongItem } from "@/app/_taste/SongList";
import { Tabs } from "@/app/_taste/Tabs";
import { songBuy } from "@/lib/song-buy";
import type { Surface } from "@/lib/app-surface";
import type { SaveItem, SavedList, SavedView, What, Whose } from "@/lib/saved/shape";
import { useHourCycle } from "@/lib/clock/use-clock";
import type { HourCycle } from "@/lib/clock/hour-cycle";
import { inView, openingView, sourceParts, viewWord, WHEN_WORDS, whatsOf, whenOf, whosesOf } from "@/lib/saved/shape";
import { removeIt, restoreIt, type SaveRequest } from "./client";
import { playlistTicks } from "./playlists";
import v from "./saved.module.css";
import { named } from "@discovery/cassette-kit/names";

const keyOf = (x: SaveItem) => `${x.kind}:${x.id}`;
const WHOSE_WORD: Record<Whose, string> = { yours: "Yours", not: "Not yours" };
const WHAT_WORD: Record<What, string> = { song: "Songs", record: "Records", artist: "Artists" };

/** The view and the clock, kept for the next visit, so the server draws the first frame as the person left it. */
const YEAR = 60 * 60 * 24 * 365;
function keep(name: string, value: string) {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; samesite=lax`;
  } catch {
    /* a browser that keeps no cookies opens on the usual view */
  }
}
const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

/** A song's preview, as search's rows look it up, so a press plays it in the dock. */
async function preview(x: SaveItem): Promise<Playable | null> {
  if (x.trackId == null) return null;
  try {
    const res = await fetch(`/api/preview/youtube?trackId=${encodeURIComponent(String(x.trackId))}`);
    const data = (await res.json()) as { videoId?: string | null; fallbackVideoIds?: string[] };
    if (!data?.videoId) return null;
    return {
      trackId: x.trackId,
      title: x.title,
      artist: x.artist ?? "",
      artistSlug: "",
      album: x.record?.title ?? null,
      albumSlug: x.record?.slug ?? null,
      cover: x.image,
      videoId: data.videoId,
      fallbackVideoIds: data.fallbackVideoIds ?? [],
      seconds: null,
    };
  } catch {
    return null;
  }
}

type Settled = { key: string; title: string; words: string; restore: SaveRequest };

export function SavedPage({
  list,
  first = null,
  zone,
  go = (href: string) => (window.location.href = href),
  playOwn,
  songsHead,
  changed,
  segmented = false,
  surface,
}: {
  list: SavedList;
  /** The view the person used last (the server reads it from the cookie); null opens on the usual one. */
  first?: SavedView | null;
  /** The person's clock as last seen, for the time headers' first frame; the browser's own takes over if it differs. */
  zone?: string;
  go?: (href: string) => void;
  /** The windows play your own song or record where it is: true when it played. The website never plays the library. */
  playOwn?: (x: SaveItem) => boolean;
  /** The windows' Play and Shuffle over Yours › Songs, the saved-songs playlist, given those songs newest first. */
  songsHead?: (songs: SaveItem[]) => ReactNode;
  /** After a playlist edit lands (the window reads its playlists again). */
  changed?: () => void;
  /** The windows' switch, the kit's Segmented (Tabs' twin there), in place of the website's Tabs. */
  segmented?: boolean;
  /** Where it's drawn, for Buy: the window ("desk") hands a store to the browser, as every Buy there does. */
  surface?: Surface;
}) {
  const { play } = usePlayer();
  const cm = useMenu();
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const [settled, setSettled] = useState<Settled | null>(null);
  // what Undo couldn't put back, said rather than lost (hostile review 1)
  const [failed, setFailed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<SavedView | null>(first);
  // the first frame's clock is one the server and the browser agree on (the person's, once a visit has told us; UTC
  // before), so nothing changes as the page wakes; the browser's own takes over after, and is kept for next time
  const [clock, setClock] = useState<string>(zone ?? "UTC");
  // the source lines' times are written once the page is in the person's browser
  const [now, setNow] = useState<Date | null>(null);
  // and in their 12 or 24 hours (lib/clock), likewise only in their browser
  const cycle = useHourCycle();
  useEffect(() => {
    setNow(new Date());
    const mine = browserZone();
    if (mine && mine !== (zone ?? "UTC")) {
      keep("saved-tz", mine);
      setClock(mine);
    }
  }, [zone]);
  // the Toast passes after a moment, as the kit's does elsewhere
  useEffect(() => {
    if (!settled) return;
    const t = setTimeout(() => setSettled(null), 6000);
    return () => clearTimeout(t);
  }, [settled]);
  useEffect(() => {
    if (!failed) return;
    const t = setTimeout(() => setFailed(null), 6000);
    return () => clearTimeout(t);
  }, [failed]);

  const shown = useMemo(() => list.saves.filter((x) => !gone.has(keyOf(x))), [list, gone]);
  const view = openingView(shown, chosen);
  const choose = (next: SavedView) => {
    setChosen(next);
    keep("saved-view", viewWord(next));
  };

  async function takeOut(x: SaveItem) {
    const key = keyOf(x);
    setGone((g) => new Set(g).add(key));
    const restore = await removeIt(key, x.kind, x.id, "removed");
    if (restore === "signed-out" || restore === null) {
      if (restore === null) setGone((g) => withOut(g, key));
      return;
    }
    setSettled({ key, title: x.title, words: `Took ${x.title} out of Saved`, restore });
  }

  async function undo() {
    if (!settled) return;
    const { key, title, restore } = settled;
    setSettled(null);
    if (await restoreIt(key, restore)) setGone((g) => withOut(g, key));
    else setFailed(`Couldn't put ${title} back`);
  }

  // Add to playlist: the kit menu's pick-several lines, ticked where the song is; the song stays in Saved
  const addTo = async (x: SaveItem, e: MouseEvent) => {
    const at = { clientX: e.clientX, clientY: e.clientY, preventDefault: () => {} } as unknown as MouseEvent;
    const lines = await playlistTicks({ localId: x.localId, mbid: x.mbid, title: x.title }, changed);
    if (lines) cm.open(at, lines);
  };

  // where there's room, the bookmark that takes it out; a phone's row keeps its keys and its name whole (review 1).
  // Alone (an artist, a record of yours) it is bare (C-glyph-keys: the founder, 2026-12-13, "we shouldn't use the circle
  // convention unless it's there for a good reason"); beside keys with words it keeps today's line while the founder's
  // call on that is open (OPEN glyph-keys.side-by-side, card 1566)
  const lone = (x: SaveItem) => <SaveKey saved round look="word" onPress={() => void takeOut(x)} name={x.title} />;
  const inRow = (x: SaveItem) => <SaveKey saved round look="line" onPress={() => void takeOut(x)} name={x.title} />;
  // an artist's row has no other key, so its bookmark has room at every width, at the row keys' size (hostile review 3)
  const artistKeys = (x: SaveItem) => <span className={v.keys}>{lone(x)}</span>;
  const out = (x: SaveItem) => (
    <span key="out" className={v.out}>
      {inRow(x)}
    </span>
  );
  const keys = (...k: ReactNode[]) => <span className={v.keys}>{k}</span>;
  // a key in words where there's room, its glyph alone on a phone
  const both = (id: string, glyph: "playlist" | "play" | "search", words: string, name: string, press: { onClick?: (e: MouseEvent) => void; href?: string }) => (
    <span key={id} className={v.pair}>
      <span className={v.wide}>
        <Button look="line" give="keep" icon={<Glyph name={glyph} size={16} />} {...press}>
          {words}
        </Button>
      </span>
      <span className={v.narrow}>
        <Button look="line" round icon={<Glyph name={glyph} size={16} />} aria-label={name} {...press} />
      </span>
    </span>
  );
  // Preview, worded where there's room; on a phone the row's own press is Preview, so its name stays whole
  const previewKey = (x: SaveItem, press: () => void) => (
    <span key="preview" className={v.more}>
      <Button look="line" give="keep" icon={<Glyph name="play" size={16} />} onClick={press} aria-label={`Preview ${x.title}`}>
        Preview
      </Button>
    </span>
  );
  const listen = (x: SaveItem) =>
    void preview(x).then((p) => {
      if (p) play(p);
    });

  const row = (x: SaveItem): SongItem => {
    const line = sourceOf(x, now, clock, cycle);
    const base = {
      key: keyOf(x),
      title: x.title,
      cover: x.image,
      sleeve: x.record?.title ?? x.title,
      seconds: null,
      play: null,
      under: line ? (
        <>
          {x.source.mark ? (
            <span className={v.mark}>
              <Picture {...picture(x.source.mark, "station")} frame={16} width={16} height={16} alt="" />
            </span>
          ) : null}
          {/* the words may shorten; the time never does (review W3) */}
          <span className={v.line}>
            <span className={v.label}>{line.label}</span>
            {line.when ? <span className={v.when}>, {line.when}</span> : null}
          </span>
        </>
      ) : undefined,
    };
    if (x.kind === "song" && x.owned) {
      return {
        ...base,
        meta: [named(x.artist), named(x.record?.title)].filter(Boolean).join(" · "),
        open: () => (playOwn?.(x) ? undefined : x.href ? go(x.href) : undefined),
        openLabel: playOwn ? `Play ${x.title}` : x.href ? `Go to ${x.record?.title ?? "its record"}` : x.title,
        end: keys(
          x.localId ? both("add", "playlist", "Add to playlist", `Add ${x.title} to a playlist`, { onClick: (e) => void addTo(x, e) }) : null,
          <span key="share" className={v.more}>
            {x.record && x.trackId != null ? (
              <ShareSong albumSlug={x.record.slug} trackId={x.trackId} title={x.title} hasVideo round />
            ) : null}
          </span>,
          out(x),
        ),
      };
    }
    if (x.kind === "song" && x.trackId != null) {
      return {
        ...base,
        meta: [named(x.artist), named(x.record?.title)].filter(Boolean).join(" · "),
        resolve: () => preview(x),
        end: keys(
          previewKey(x, () => listen(x)),
          <CoverActions
            key="buy"
            form="row"
            shown
            save={false}
            track={{ id: x.trackId, title: x.title, buy: songBuy({ artist: x.artist ?? "", title: x.title, apple: true }), record: x.record ?? null }}
            surface={surface}
          />,
          <span key="share" className={v.more}>
            {x.record ? <ShareSong albumSlug={x.record.slug} trackId={x.trackId} title={x.title} hasVideo round /> : null}
          </span>,
          out(x),
        ),
      };
    }
    if (x.kind === "air_song") {
      const look = searchFor({ artist: x.artist ?? "", title: x.title });
      return {
        ...base,
        meta: [named(x.artist), x.source.label ? `heard on ${named(x.source.label)}` : null].filter(Boolean).join(" · "),
        under: undefined,
        open: () => go(look),
        openLabel: `Look for ${x.title}`,
        end: keys(both("look", "search", "Look for it", `Look for ${x.title}`, { href: look }), out(x)),
      };
    }
    // a record
    return {
      ...base,
      meta: [named(x.artist), "Record"].filter(Boolean).join(" · "),
      open: () => (x.owned && playOwn?.(x) ? undefined : x.href ? go(x.href) : undefined),
      openLabel: x.owned && playOwn ? `Play ${x.title}` : `Go to ${x.title}`,
      end: x.owned
        ? keys(<span key="out" className={v.out}>{lone(x)}</span>)
        : keys(
            x.href ? previewKey(x, () => go(x.href as string)) : null,
            // the one Buy (the founder, 12-04): the record's own BuyMenu, its stores read with the save
            x.slug && x.buy && (x.buy.options.length > 0 || x.buy.apple) ? (
              <BuyMenu key="buy" slug={x.slug} options={x.buy.options} pick={x.buy.pick} apple={x.buy.apple} signedIn face="cover" look="line" name={x.title} early surface={surface} />
            ) : null,
            out(x),
          ),
    };
  };

  // one view: newest first under its time headers; Yours › Songs with the windows' Play and Shuffle over it
  const body = (at: SavedView) => {
    const these = shown.filter((x) => inView(x, at));
    return (
      <div className={v.view}>
        {at.whose === "yours" && at.what === "song" && songsHead ? songsHead(these) : null}
        {WHEN_WORDS.map(([w, words]) => {
          const here = these.filter((x) => whenOf(x.savedAt, now ?? undefined, clock) === w);
          if (!here.length) return null;
          return (
            <section key={w} className={v.group} aria-label={words}>
              <SectionHead>{words}</SectionHead>
              {at.what === "artist" ? (
                <ArtistRows
                  single
                  wholeRows={false}
                  rows={here.map((x) => ({ slug: x.slug ?? x.id, name: x.title, photo: x.image, cover: x.image, line: x.fresh ? `New: ${named(x.fresh.title)}` : undefined,
                    end: artistKeys(x),
                  }))}
                />
              ) : (
                <SongList one label={`${WHOSE_WORD[at.whose]}, ${WHAT_WORD[at.what]}, ${words}`} items={here.map(row)} />
              )}
            </section>
          );
        })}
      </div>
    );
  };

  return (
    <div className={v.page}>
      {shown.length === 0 ? (
        <EmptyInvite
          head="Nothing saved yet"
          next={{ line: "Tap the bookmark on a song, a record or an artist, and it waits here.", action: { label: "Discover", href: "/discover" } }}
        />
      ) : segmented ? (
        <>
          <div className={v.switches}>
            <Segmented<Whose>
              label="Saved"
              value={view.whose}
              onChange={(whose) => {
                if (!whose) return;
                const whats = whatsOf(shown, whose);
                choose({ whose, what: whats.includes(view.what) ? view.what : whats[0] });
              }}
              options={whosesOf(shown).map((w): [Whose, string] => [w, WHOSE_WORD[w]])}
            />
            <Segmented<What>
              label={WHOSE_WORD[view.whose]}
              value={view.what}
              onChange={(what) => what && choose({ whose: view.whose, what })}
              options={whatsOf(shown, view.whose).map((w): [What, string] => [w, WHAT_WORD[w]])}
            />
          </div>
          {body(view)}
        </>
      ) : (
        <Tabs
          aria-label="Saved"
          selected={view.whose}
          onSelect={(id) => {
            const whose = id as Whose;
            const whats = whatsOf(shown, whose);
            choose({ whose, what: whats.includes(view.what) ? view.what : whats[0] });
          }}
          tabs={whosesOf(shown).map((whose) => {
            const whats = whatsOf(shown, whose);
            const what = whose === view.whose ? view.what : whats[0];
            return {
              id: whose,
              label: WHOSE_WORD[whose],
              content: (
                <Tabs
                  aria-label={WHOSE_WORD[whose]}
                  selected={what}
                  onSelect={(id) => choose({ whose, what: id as What })}
                  tabs={whats.map((w) => ({ id: w, label: WHAT_WORD[w], content: body({ whose, what: w }) }))}
                />
              ),
            };
          })}
        />
      )}
      {cm.menu}
      {failed && !settled ? (
        <div className={`${tokens.kit} ${tokens.follow}`}>
          <Toast>{failed}</Toast>
        </div>
      ) : null}
      {settled ? (
        <div className={`${tokens.kit} ${tokens.follow}`}>
          <Toast>
            {settled.words}{" "}
            <Button look="word" icon={<Glyph name="undo" size={16} />} onClick={() => void undo()}>
              Undo
            </Button>
          </Toast>
        </div>
      ) : null}
    </div>
  );
}

function withOut(set: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(set);
  next.delete(key);
  return next;
}

/** The row's source line: its words from the first frame, so the row never grows, and the time in the person's own
 *  clock joins the same line once the page is in their browser. */
function sourceOf(x: SaveItem, now: Date | null, zone: string | undefined, cycle: HourCycle | null): { label: string; when: string | null } | null {
  if (x.kind === "air_song" || !x.source.label) return null;
  return now && cycle ? sourceParts(x.source, now, zone, cycle) : { label: x.source.label, when: null };
}
