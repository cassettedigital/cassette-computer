"use client";

/**
 * The Radio page's body: what's on now across your stations, a section rail to jump with, and the whole dial in
 * two columns. One page for every window that draws it, so they stay the same page (the founder, 2026-11-09:
 * "kept the radio tab in the web view, exactly as it is in desktop view"; 2026-11-16: the website's own /radio
 * too): the Mac app's library window (desk/radio, desk/Shelves Radio), the website's account window
 * (account/radio) and the public website (radio/WebDial).
 *
 * The window says how a station is looked into (the desk's side view; the account window's panel, where the
 * station's own page opens beside the dial; the public website's own page for it, a real link), what its right
 * click offers, and its play disc. A click on a station looks into it; only the play disc tunes in, so a click
 * never changes what's on.
 *
 * On now fills in card by card in reading order (the founder, 2026-11-07: "load sequentially"), but a card
 * that's slow to answer no longer holds the ones after it: each gets a short wait, then the next goes ahead
 * and the slow one settles whenever it's ready (2026-11-16: The Current's dead feed held the whole row 2s).
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { Bone, PictureBusy, arrive, depart, fromGlyph, PlayKey, StationRow, StationRowWaiting, WordArt, useKitLink, type TilePlay, SectionHead } from "@discovery/cassette-kit";
import { Art } from "@/app/desk/Art";
import { dailyTurn } from "@/lib/radio/daily-turn";
import type { DialStation, RadioNowPlaying } from "@/lib/radio/types";
import { ON_NOW_FRAME, recallOnAir, rememberDrawn, rememberOnAir } from "./on-air-memory";
import { useRadio } from "./RadioProvider";
import r from "./RadioDial.module.css";
import { useClock } from "@/lib/clock/use-clock";
import { named } from "@discovery/cassette-kit/names";
import { missed } from "@/lib/fetch-missed";
import { RADIO_NIGHT_BANNER_ON, RadioNightCard, useRadioNight } from "./RadioNightBanner";
import { nightOnAir, nightPlaying } from "@/lib/radio/night-now";

/** A station looked into: whether it's the one shown beside the dial, and the click that shows it, or (the public
    website) the station's own page to go to, a real link. */
export type StationLook = { selected: boolean; onSelect?: (e: MouseEvent) => void; href?: string };

export type RadioDialProps = {
  stations: DialStation[];
  /** the person's saved stations' slugs, newest saved first */
  saved: string[];
  /** a station's play disc: tune in, or stop while it's on */
  disc: (s: Pick<DialStation, "slug" | "name">) => TilePlay;
  look: (slug: string) => StationLook;
  /** a station's right-click menu */
  menuFor?: (slug: string) => (e: MouseEvent) => void;
  /** the website's: the section rail, pinned, takes the top of the window and the masthead sits below it
      (data-pins-top, Masthead.tsx) */
  pinsTop?: boolean;
};

/** What's on a station now, read once when its card shows (the route caches it 15 seconds): undefined
    while asking, null when the station said nothing. A card shown again on this visit (back from a station's
    page) starts from what was last seen (on-air-memory) while it asks again. */
function useOnAir(slug: string, on: boolean) {
  const [np, setNp] = useState<RadioNowPlaying | null | undefined>(() => (on ? (recallOnAir(slug) ?? undefined) : null));
  // asking the station, from the card's first drawing until it answers (its art carries the turning mark meanwhile)
  const [asking, setAsking] = useState(on);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    setAsking(true);
    // the same end as the station page's: the mark leaves on an answer, on nothing, on a failure, or after ASK_MS (a
    // plain timer, which every browser has: AbortSignal.timeout throws on Safari and iOS before 16)
    const stop = new AbortController();
    const timer = window.setTimeout(() => stop.abort(), ASK_MS);
    fetch(`/api/radio/now-playing?station=${encodeURIComponent(slug)}`, { signal: stop.signal })
      .then((res) => (res.ok ? res.json() : missed(res, null)))
      .then((j: RadioNowPlaying | null) => {
        if (gone) return;
        rememberOnAir(slug, j);
        setNp(j);
      })
      .catch(() => !gone && setNp(null))
      .finally(() => {
        window.clearTimeout(timer);
        if (!gone) setAsking(false);
      });
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [slug, on]);
  return { np, asking };
}

/** How long a card asks the station what's on before it settles without an answer (its turning mark leaves). */
const ASK_MS = 10_000;
/** How long a cover gets to arrive before the card settles without it (its mark stays whole; the cover still
    takes its place when it lands). */
const COVER_WAIT_MS = 1500;
/** The beat between one On now card settling and the next (the founder, 2026-11-07: "load sequentially"). */
const TURN_MS = 160;
/** How long a card's turn waits for it before the next card goes ahead anyway. */
const TURN_WAIT_MS = 450;

/**
 * On now's cards change one after another, in reading order: a card settles once what it's playing is
 * known and its cover has fully arrived, and only after the card before it has. The list's own order
 * restarts the turns (your saved stations arriving first, say).
 */
function useTurns(order: string[]) {
  const key = order.join("|");
  const [ready, setReady] = useState<{ key: string; slugs: Set<string> }>({ key, slugs: new Set() });
  const [turn, setTurn] = useState<{ key: string; at: number }>({ key, at: 0 });
  const slugs = ready.key === key ? ready.slugs : new Set<string>();
  const at = turn.key === key ? turn.at : 0;
  // a new order starts its turns at the first card: a turn left from the old order counts as 0, so the turns move on
  // after On now's order changes (saving a station, a radio night's card arriving) rather than stopping at the first
  const advance = useCallback(
    (from: number) =>
      setTurn((x) => {
        const was = x.key === key ? x.at : 0;
        return was === from ? { key, at: from + 1 } : x;
      }),
    [key],
  );
  // the card whose turn it is goes a beat after it's ready...
  useEffect(() => {
    const next = order[at];
    if (!next || !slugs.has(next)) return;
    const t = window.setTimeout(() => advance(at), TURN_MS);
    return () => window.clearTimeout(t);
  }, [at, slugs, order, advance]);
  // ...or, slow to answer, after a short wait from when its turn began (not from the last card that got ready)
  useEffect(() => {
    if (!order[at]) return;
    const t = window.setTimeout(() => advance(at), TURN_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [at, order, advance]);
  const markReady = useCallback(
    (slug: string) => setReady((x) => (x.key === key && x.slugs.has(slug) ? x : { key, slugs: new Set([...(x.key === key ? x.slugs : []), slug]) })),
    [key],
  );
  // a card has settled when its turn has come (or gone by) and it's ready; once settled it stays so when On now's
  // order changes (a radio night's card arriving, or the hour moving it to another station), so the cards already
  // showing what's on never go back to waiting their turn (only one that's new to the row takes its turn)
  const done = useRef(new Set<string>());
  const settled = (slug: string) => {
    if (done.current.has(slug)) return true;
    const i = order.indexOf(slug);
    const now = i >= 0 && slugs.has(slug) && i <= at;
    if (now) done.current.add(slug);
    return now;
  };
  return { settled, markReady };
}

function OnAirCard({
  s,
  look,
  disc,
  onMenu,
  settled,
  onReady,
}: {
  s: DialStation;
  look: StationLook;
  disc: TilePlay;
  onMenu?: (e: MouseEvent) => void;
  settled: boolean;
  onReady: (slug: string) => void;
}) {
  const radio = useRadio();
  const Link = useKitLink();
  const { np, asking } = useOnAir(s.slug, s.live);
  // what it's playing, when that has a picture of its own (a record's cover, the show's): the record
  // then wears the station's mark on its corner (the founder, 2026-11-07: "both feel relevant")
  const cover = np ? (np.match?.coverUrl ?? np.track?.coverUrl ?? np.show?.image ?? null) : null;
  const wear = cover && cover !== s.image ? cover : null;
  // the cover is drawn unseen under the mark until its own picture has fully arrived and been decoded, so
  // the first frame it shows in is the whole picture. Only the cover's picture counts: the mark's, nearly
  // always there already, once counted too, and slid the mark into the corner over an empty square (the
  // founder, 2026-11-16, KEXP)
  const coverBox = useRef<HTMLSpanElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    setLoaded(false);
    setWaited(false);
    const el = coverBox.current;
    if (!wear || !el) return;
    let gone = false;
    const take = (img: HTMLImageElement) => {
      void img
        .decode()
        .catch(() => undefined)
        .then(() => {
          if (!gone && img.complete && img.naturalWidth > 0) {
            setLoaded(true);
            // a station page leading with this song draws this copy under its own (on-air-memory underOnNow)
            rememberDrawn(wear);
          }
        });
    };
    const there = [...el.querySelectorAll("img")].find((i) => i.complete && i.naturalWidth > 0);
    if (there) take(there);
    // a picture's load doesn't bubble, but an ancestor hears it on the way down
    const on = (e: Event) => {
      if (e.target instanceof HTMLImageElement) take(e.target);
    };
    el.addEventListener("load", on, true);
    const t = window.setTimeout(() => setWaited(true), COVER_WAIT_MS);
    return () => {
      gone = true;
      el.removeEventListener("load", on, true);
      window.clearTimeout(t);
    };
  }, [wear]);
  const ready = np !== undefined && (!wear || loaded || waited);
  useEffect(() => {
    if (ready) onReady(s.slug);
  }, [ready, onReady, s.slug]);
  const show = settled && ready;
  const worn = show && !!wear && loaded;
  const until = show && np?.show?.until ? new Date(np.show.until) : null;
  const on = radio.isCurrent(s.slug) && radio.status !== "idle";
  const clock = useClock();
  const lineOf = (u: Date | null) => [s.network !== s.name ? s.network : null, clock(u) ? `until ${clock(u)}` : null].filter(Boolean).join(" · ");
  // the words of what's on, once the card has settled on it. While a new answer readies (its cover on its way) the last
  // settled words stay, so the new song pushes the old one out, never the station's own line flashing between them (the
  // navigator's review of round skeletons 2)
  const settledNow = show && np ? (np.track ? `${named(np.track.artist)} · ${named(np.track.title)}` : (np.show?.name ?? s.description)) : null;
  const settledMeta = lineOf(until);
  const [kept, setKept] = useState<{ now: string; meta: string } | null>(null);
  useLayoutEffect(() => {
    if (settledNow !== null) setKept({ now: settledNow, meta: settledMeta });
  }, [settledNow, settledMeta]);
  // a read that failed, timed out or said nothing: the words settle to the station's own line, as the picture settles
  // to its mark, so the two never disagree (the navigator's check of round 2)
  useLayoutEffect(() => {
    if (np === null) setKept(null);
  }, [np]);
  const now = settledNow ?? kept?.now ?? s.description;
  const meta = settledNow !== null ? settledMeta : (kept?.meta ?? lineOf(null));
  // what's on changed (the card settling on its song, or the station answering with another): the new words push the old
  // ones out, the new coming in from the side as the old leave to the other, the kit's arrival on the same move as a
  // station page's Just played (the navigator's review: never a cut, then a slide). The same words move nothing.
  const wordsRef = useRef<HTMLSpanElement>(null);
  const leavingRef = useRef<HTMLSpanElement>(null);
  const wordsWere = useRef({ now, meta });
  const [leaving, setLeaving] = useState<{ now: string; meta: string } | null>(null);
  useLayoutEffect(() => {
    const was = wordsWere.current;
    if (was.now === now && was.meta === meta) return;
    wordsWere.current = { now, meta };
    setLeaving(was);
  }, [now, meta]);
  useLayoutEffect(() => {
    if (!leaving) return;
    const el = wordsRef.current;
    const old = leavingRef.current;
    const by = el?.parentElement?.getBoundingClientRect().width ?? 0;
    const moves = [...arrive(el ? [el] : [], by), ...depart(old ? [old] : [], by)];
    if (!moves.length) return setLeaving(null);
    let gone = false;
    void Promise.allSettled(moves.map((m) => m.finished)).then(() => !gone && setLeaving(null));
    return () => {
      gone = true;
    };
  }, [leaving]);
  return (
    <OnAirFace
      card={{ s, look, onMenu, on, wear, worn, coverBox, now, meta, wordsRef, leaving, leavingRef, busy: s.live && (asking || (!show && kept === null)), Link }}
      play={<PlayKey job="card" {...fromGlyph(disc.state)} label={disc.label} busy={disc.busy} onPress={disc.onClick} />}
    />
  );
}

// the dial's waiting form's guesses: the On now names' widths, the rail's section names' widths
const ON_AIR_NAMES = [46, 38, 54, 42, 50, 35];
const CHIPS = [7, 5.5, 6, 4, 4.5, 4, 5];

/** What an On now card shows, worked out by OnAirCard from what the station is playing. */
type OnAirShown = {
  s: DialStation;
  look: StationLook;
  onMenu?: (e: MouseEvent) => void;
  on: boolean;
  wear: string | null;
  worn: boolean;
  coverBox: RefObject<HTMLSpanElement | null>;
  now: string;
  meta: string;
  /** The words on show, and the ones they replaced while they leave (OnAirCard pushes the old out with the new). */
  wordsRef: RefObject<HTMLSpanElement | null>;
  leaving: { now: string; meta: string } | null;
  leavingRef: RefObject<HTMLSpanElement | null>;
  /** Asking the station what's on (or, before it has ever settled, waiting its turn): the kit's turning mark over the
      card's art. A card that has settled keeps its words while its turn comes again (the saved stations arriving late
      reorder the cards), so the mark stays down and nothing slides but a changed song (the hostile read of round 2). */
  busy: boolean;
  Link: ReturnType<typeof useKitLink>;
};

/** An On now card as it is drawn: the station's mark (and what it's playing's cover under it), its name, what's on, and
 *  its play disc. Given nothing (inside the kit's Waiting), each a bone in its own slot. */
// bones: own slots (with no station, its mark, its name, what's on and its play disc each a bone in its slot)
function OnAirFace({ card, play, i = 0 }: { card?: OnAirShown; play?: ReactNode; i?: number }) {
  const c = card;
  const words = (
    <>
      {/* no live dot: "On now" already says it, and the dot beside the name read as noise (the founder,
          2026-11-07) */}
      <span className={r.onAirStation}>{c ? c.s.name : <Bone shape="text" w={`${ON_AIR_NAMES[i % ON_AIR_NAMES.length]}%`} />}</span>
      {/* what's on and its line, one group: as they change the new push the old out to the side (OnAirCard), both in
          one place, inside the words' own column */}
      <span className={r.onAirSwap}>
        {c?.leaving && (
          <span ref={c.leavingRef} className={r.onAirWords} aria-hidden="true">
            <span className={r.onAirNow}>{c.leaving.now}</span>
            <span className={r.onAirMeta}>{c.leaving.meta}</span>
          </span>
        )}
        <span key={c ? `${c.now}\u0000${c.meta}` : undefined} ref={c?.wordsRef} className={r.onAirWords}>
          <span className={r.onAirNow}>{c ? c.now : <Bone shape="text" w="82%" />}</span>
          <span className={r.onAirMeta}>{c ? c.meta : <Bone shape="text" w="34%" />}</span>
        </span>
      </span>
    </>
  );
  return (
    <li
      className={r.onAir}
      data-on={c?.on || undefined}
      data-selected={c?.look.selected || undefined}
      onContextMenu={c?.onMenu}
      // the station's colour, for the card's pointed-at wash
      style={c?.s.accent ? ({ "--q": c.s.accent } as CSSProperties) : undefined}
    >
      {/* the station's mark, shaped like an app icon, until what it's playing has a cover that has fully
          arrived; then the cover fades up under it and the mark settles into the corner */}
      <span className={r.onAirArt} data-worn={c?.worn || undefined}>
        {c?.wear && (
          <span ref={c.coverBox} className={r.onAirCover}>
            <Art src={c.wear} sizes={ON_NOW_FRAME} />
          </span>
        )}
        {c?.busy && <PictureBusy label={`Checking what's on ${c.s.name}`} />}
        {c ? (
          <span className={r.onAirMark} data-station-glass="">
            {c.s.image ? <Art src={c.s.image} sizes="112px" /> : <WordArt name={c.s.name} accent={c.s.accent} />}
          </span>
        ) : (
          <span className={r.onAirMark}>
            <Bone shape="cover" />
          </span>
        )}
      </span>
      {/* a click looks into the station (the window shows it beside the dial, or the website opens its page); its
          play disc tunes in */}
      {!c ? (
        <span className={r.onAirText}>{words}</span>
      ) : c.look.href ? (
        <c.Link href={c.look.href} className={r.onAirText}>
          {words}
        </c.Link>
      ) : (
        <button type="button" className={r.onAirText} onClick={c.look.onSelect}>
          {words}
        </button>
      )}
      <span className={r.onAirPlay}>{c ? play : <Bone shape="circle" w={40} />}</span>
    </li>
  );
}

/** A section of the dial's name, the same for the dial and its waiting form. */
function DialLabel({ children }: { children: ReactNode }) {
  return <h2 className={r.sectionLabel}>{children}</h2>;
}

/** On now, the section rail and the dial. The window draws the page's title above it. */
export function RadioDial({ stations, saved, disc, look, menuFor, pinsTop }: RadioDialProps) {
  const radio = useRadio();
  // a radio night, while its shows are on: its card takes a slot in On now, after your stations, and the station it's
  // playing this hour gives up its own card, so the same show is never on two cards (founder, 2026-12-18)
  const tonight = useRadioNight(30_000);
  const night = RADIO_NIGHT_BANNER_ON && tonight && nightOnAir(tonight.night, tonight.now) ? tonight : null;
  const nightSlug = night ? nightPlaying(night.night, night.now) : null;
  // On now's list changes only when the night comes on or goes off, or its hour moves to another station; never on
  // the clock's own ticks (a list made afresh on every draw restarts the cards' turns)
  const nightOn = night !== null;
  // on now: your stations, then the live ones that publish what's on, in a different order each day so
  // the same few don't lead for weeks (the founder, 2026-11-07), six at most, the night's card one of them
  const day = Math.floor(Date.now() / 86_400_000);
  const onAir = useMemo(
    () =>
      [
        ...stations.filter((s) => saved.includes(s.slug)),
        ...stations.filter((s) => !saved.includes(s.slug) && s.live && s.image && s.kicker.endsWith("Live")).sort((a, b) => dailyTurn(day, a.slug) - dailyTurn(day, b.slug)),
      ]
        .filter((s) => s.slug !== nightSlug)
        .slice(0, nightOn ? 5 : 6),
    [stations, saved, day, nightSlug, nightOn],
  );
  const savedOn = onAir.filter((s) => saved.includes(s.slug)).length;
  const turns = useTurns(useMemo(() => onAir.map((s) => s.slug), [onAir]));
  const sections = useMemo(() => {
    const m = new Map<string, DialStation[]>();
    for (const s of stations) (m.get(s.section) ?? m.set(s.section, []).get(s.section)!).push(s);
    return [...m.entries()];
  }, [stations]);
  return (
    <RadioDialView
      live={{
        onAir,
        sections,
        settled: turns.settled,
        markReady: turns.markReady,
        disc,
        look,
        menuFor,
        pinsTop,
        onAirNow: (slug) => radio.isCurrent(slug) && radio.status !== "idle",
        playing: radio.status === "playing",
        night: night ? { card: <RadioNightCard night={night.night} now={night.now} />, at: savedOn } : null,
      }}
    />
  );
}

/** What the dial reads from the radio and keeps (RadioDial: On now's stations and turns, the sections), handed to the view. */
type DialLive = Pick<RadioDialProps, "disc" | "look" | "menuFor" | "pinsTop"> & {
  onAir: DialStation[];
  sections: Array<[string, DialStation[]]>;
  settled: (slug: string) => boolean;
  markReady: (slug: string) => void;
  onAirNow: (slug: string) => boolean;
  playing: boolean;
  /** a radio night's card while its shows are on, and its place in On now (after your stations) */
  night?: { card: ReactNode; at: number } | null;
};

const idOf = (name: string) => `dial-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

/**
 * The dial as it is drawn (round skeletons 2, 2026-12-09): On now, the section rail and the dial's sections. RadioDial
 * reads the radio and hands it here; nothing here reads it, so a state plan draws it. Given nothing (inside the kit's
 * Waiting, desk/radio/loading.tsx), its waiting form: On now's own section and cards, the rail's own chips and a
 * section of the kit's station rows, each slot a bone, so Radio arrives where its shape stood.
 */
// bones: own slots (with nothing given, the rail's chips and a section's name each a bone in its slot)
export function RadioDialView({ live }: { live?: DialLive }) {
  return (
    <>
      <section aria-labelledby="on-air-head" data-anchor="on-now">
        <SectionHead id="on-air-head" shout="On now" />
        <ol className={r.onAirGrid}>
          {live
            ? live.onAir.flatMap((s, i) => [
                ...(live.night && i === live.night.at ? [<li key="night" className={r.onAirNight}>{live.night.card}</li>] : []),
                <OnAirCard key={s.slug} s={s} look={live.look(s.slug)} disc={live.disc(s)} onMenu={live.menuFor?.(s.slug)} settled={live.settled(s.slug)} onReady={live.markReady} />,
              ]).concat(live.night && live.night.at >= live.onAir.length ? [<li key="night" className={r.onAirNight}>{live.night.card}</li>] : [])
            : ON_AIR_NAMES.map((_, i) => <OnAirFace key={i} i={i} />)}
        </ol>
      </section>
      <nav className={r.dialRail} aria-label="Sections of the dial" data-pins-top={live?.pinsTop || undefined} data-anchor="rail">
        {live
          ? live.sections.map(([name]) => (
              <a key={name} href={`#${idOf(name)}`} className={r.dialChip}>
                {name}
              </a>
            ))
          : CHIPS.map((w, i) => (
              <span key={i} className={r.dialChip}>
                <Bone shape="text" w={`${w}em`} />
              </span>
            ))}
      </nav>
      {(live ? live.sections : [null]).map((sec, k) => (
        <section key={sec?.[0] ?? k} id={sec ? idOf(sec[0]) : undefined} className={r.dialSection} data-anchor={k === 0 ? "dial" : undefined}>
          <DialLabel>{sec ? sec[0] : <Bone shape="text" w="8em" />}</DialLabel>
          <ol className={r.dialColumns} aria-label={sec?.[0]}>
            {sec && live
              ? sec[1].map((s) => (
                  <StationRow
                    key={s.slug}
                    mark={s.image ? <Art src={s.image} sizes="56px" size={56} /> : null}
                    name={s.name}
                    kicker={s.kicker}
                    description={s.description}
                    onAir={live.onAirNow(s.slug)}
                    live={live.playing}
                    play={live.disc(s)}
                    {...live.look(s.slug)}
                    onContextMenu={live.menuFor?.(s.slug)}
                  />
                ))
              : ON_AIR_NAMES.concat([47, 40]).map((_, i) => <StationRowWaiting key={i} n={i} />)}
          </ol>
        </section>
      ))}
    </>
  );
}

/** The saved stations' slugs, newest saved first: the list the page came with until the radio's own list (the
 *  signed-in person's, the same follow every app writes) is known, then that one, so a station saved or taken
 *  back shows at once. */
export function useSavedOrder(initial: string[]): string[] {
  const radio = useRadio();
  return useMemo(() => {
    if (!radio.savedKnown) return initial;
    const kept = initial.filter((slug) => radio.saved.has(slug));
    // saved here since the page loaded: the set keeps them in the order they were saved
    const added = [...radio.saved].filter((slug) => !initial.includes(slug)).reverse();
    return [...added, ...kept];
  }, [initial, radio.saved, radio.savedKnown]);
}
