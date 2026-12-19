"use client";

/**
 * A station looked into, in the side view: one drawing for the Mac app's right column (desk/Rail.tsx, a station
 * selected) and the website's right rail (_taste/radio/RadioRail.tsx, a station tuned in), so the two never
 * drift (the founder, 2026-11-16: "we should make an effort to unify these"). It draws in the player kit's
 * look, so its host puts it inside the kit's scope (the desk is; the website wraps it).
 *
 * The founder's calls it keeps (2026-10-27, 10-29, 11-16): its art, its name and where it's from, Tune in and
 * Save side by side (the phone's way), then what's on the air as a log down a thread: the show on now with its
 * picture, the song on now, the songs before it at their times with their covers, the shows coming up; then
 * the stations like it. No chips (11-16: what it plays is no news on a station you're already looking at) and
 * no about text: its website and where to support it are in the station's "…" menu, as on the phone. Once the
 * head scrolls out of the column, a slim bar at its top says which station this is and what's on (11-16: "why
 * do I just see 'station', instead of the actual name of the station").
 *
 * It only draws. Each host passes what differs: its own pictures (the desk's come through its hub-aware Art,
 * the website's through the image ladder), its keys, what a click on a song does (the desk opens the record
 * in its middle column; the website goes to the record's page) and on a station like it (the desk shows it
 * here; the website opens its page). A song wears the record we carry first, then the station's own cover,
 * the one order every radio picture keeps (lib/radio/live-art).
 *
 * Until the station's page first answers (the founder, 0.5.62-dev.3, 2026-12-18: a station looked into showed its
 * picture, its name and its keys, then nothing): what the radio last saw of it (on-air-memory) stands in under the
 * kit's turning mark, as the station's page does while it checks; with nothing seen, On the air's own rows wait as
 * bones. Answered with nothing on the air, On the air says so in one quiet line.
 */

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Bone, PictureBusy, Waiting, WithNames, WordArt } from "@discovery/cassette-kit";
import type { RadioMatch, RadioNowPlaying, RadioStationPage } from "@/lib/radio/types";
import { AGAIN_MS, edgeRefreshing, older } from "@/lib/radio/live-copy";
import { recallAir, rememberOnAir, rememberPlayed } from "./on-air-memory";
import s from "./station-side.module.css";
import { named } from "@discovery/cassette-kit/names";
import { useClock } from "@/lib/clock/use-clock";

/** How often a station looked into is read again while it stays in view. */
const STATION_PAGE_MS = 30_000;

/** A song in the log, as a click on it needs it. */
export type SideSong = { title: string; artist: string; match?: RadioMatch | null };

/** What a click does: go somewhere, or the host's own action; a right click for the host's menu. */
export type SideHit = { href?: string; onClick?: () => void; onContextMenu?: (e: MouseEvent) => void; label: string };

/** A station like this one, as the host has it (its art and its line from the host's own list). */
export type SideStation = { slug: string; name: string; image: string | null; accent: string; line: string };

/**
 * The station's page (lib/radio/station-page, the route the phones read too): what's on, where it's from and
 * what it plays, its latest songs each matched to its record on Cassette, the stations like it. Read when it's
 * looked into, again every half minute while it stays there, and as soon as the radio hears the song change
 * (`song`); the last answer stays up meanwhile. Undefined until the first answers (still reading); null when it
 * answered with nothing (a refusal, an error, no network) or there's no station to read. `primed`: the caller already
 * holds a fresh read (a station page the server just drew), so the first read waits the half minute rather
 * than asking again the moment the page appears. Each read also tells the dial what's on (on-air-memory), so
 * its card is current when you go back to it.
 */
export function useStationPage(slug: string | null, song: string | null, primed = false): RadioStationPage | null | undefined {
  const [got, setGot] = useState<{ slug: string; page: RadioStationPage | null } | null>(null);
  const skipFirst = useRef(primed);
  useEffect(() => {
    if (!slug) return;
    let gone = false;
    // the newest reading of the station this hook has had: an older copy never takes its place (lib/radio/live-copy)
    let last: RadioNowPlaying | null = null;
    let again = 0;
    const read = (follow: boolean) => {
      if (document.visibilityState !== "visible") return;
      fetch(`/api/radio/station/${encodeURIComponent(slug)}`)
        .then((r) => {
          // a stale copy: the edge is fetching a newer one behind it, so ask once more a moment later for that one
          if (follow && r.ok && edgeRefreshing(r) && !gone) {
            window.clearTimeout(again);
            again = window.setTimeout(() => read(false), AGAIN_MS);
          }
          return r.ok ? (r.json() as Promise<RadioStationPage>) : null;
        })
        .then(
          (page) => {
            if (gone) return;
            if (page && older(page.live, last)) return;
            if (page) {
              last = page.live ?? last;
              rememberOnAir(slug, page.live);
              rememberPlayed(slug, page.recent);
            }
            setGot((was) =>
              page && was?.slug === slug && older(page.live, was.page?.live) ? was : page || was?.slug !== slug ? { slug, page } : was,
            );
          },
          // no answer (no network, a failed read): answered with nothing, so the side view stops waiting
          () => {
            if (!gone) setGot((was) => (was?.slug === slug ? was : { slug, page: null }));
          },
        );
    };
    if (skipFirst.current) skipFirst.current = false;
    else read(true);
    const id = window.setInterval(() => read(true), STATION_PAGE_MS);
    return () => {
      gone = true;
      window.clearInterval(id);
      window.clearTimeout(again);
    };
  }, [slug, song]);
  if (!slug) return null;
  return got?.slug === slug ? got.page : undefined;
}

/** The nearest box around `el` that scrolls (the side view's column), or null for the window. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if (y === "auto" || y === "scroll") return p;
  }
  return null;
}

const same = (a: { artist: string; title: string }, b: { artist: string; title: string }) =>
  a.artist.trim().toLowerCase() === b.artist.trim().toLowerCase() && a.title.trim().toLowerCase() === b.title.trim().toLowerCase();

/** One song in the log: its time, its cover a bead on the thread, its name over its artist, the whole row its key. With
    nothing given (inside the kit's Waiting) each slot is its bone; `n` varies the bones' widths. */
// bones: own slots (with nothing given, the time, the bead and the song's two lines each a bone in its slot)
function LogRow({ n = 0, now, when, bead, title, artist, hit }: { n?: number; now?: boolean; when?: ReactNode; bead?: ReactNode; title?: string; artist?: string; hit?: SideHit }) {
  return (
    <li data-now={now || undefined}>
      <span className={s.stWhen}>{when ?? <Bone shape="text" w="3.2em" />}</span>
      <span className={s.stBead}>{bead ?? <Bone shape="cover" w="100%" />}</span>
      <span className={s.stSong}>
        <span className={s.stSongTitle}>{title ?? <Bone shape="text" w={`${LOG_TITLES[n % LOG_TITLES.length]}%`} />}</span>
        <span className={s.stSongArtist}>{artist ?? <Bone shape="text" w={`${LOG_ARTISTS[n % LOG_ARTISTS.length]}%`} />}</span>
      </span>
      {hit && <Hit hit={hit} />}
    </li>
  );
}
// a waiting row's name and artist widths, so the log reads as songs and not a ruled pad
const LOG_TITLES = [64, 78, 52, 70];
const LOG_ARTISTS = [42, 36, 50, 30];
/** On the air's rows while the station is first read with nothing seen of it: about what a station's log holds. */
const LOG_WAITING = 4;

/** The row's key over the whole row: a link where the host gives one, else a button. */
function Hit({ hit }: { hit: SideHit }) {
  return hit.href ? (
    <Link href={hit.href} className={s.stHit} onContextMenu={hit.onContextMenu} aria-label={hit.label} title={hit.label} prefetch={false} />
  ) : (
    <button type="button" className={s.stHit} onClick={hit.onClick} onContextMenu={hit.onContextMenu} aria-label={hit.label} title={hit.label} />
  );
}

export function StationSide({
  station,
  page,
  live,
  keys,
  picture,
  songHit,
  similar,
  stationHit,
  titleHref,
  style,
  classNames,
}: {
  station: { slug: string; name: string; image: string | null; accent: string; kicker: string };
  /** The station's page read (useStationPage): undefined until it first answers, null when it answered with nothing. */
  page: RadioStationPage | null | undefined;
  /** What's on: the radio's own line while it's tuned (it keeps itself fresh), else the page's. */
  live: RadioNowPlaying | null;
  /** Tune in (or Stop) and Save, the host's own. */
  keys: ReactNode;
  /** A picture filling a box `px` across: the host's own way to draw one. */
  picture: (src: string, px: number, opts?: { priority?: boolean }) => ReactNode;
  /** What a click on a song in the log does. */
  songHit: (song: SideSong) => SideHit;
  /** The stations like it, as the host has them; the page's when it has none of its own. */
  similar?: SideStation[];
  stationHit: (x: SideStation) => SideHit;
  /** Where the station's name goes (the website: its page); the desk's name is plain. */
  titleHref?: string;
  /** The station's colour on the column (the host's tint). */
  style?: CSSProperties;
  /** The host's own classes beside these, for its own rules (the desk draws the head small under a video). */
  classNames?: Partial<Record<"look" | "art" | "text" | "title", string>>;
}) {
  const cx = (mine: string, theirs?: string) => (theirs ? `${mine} ${theirs}` : mine);
  // "8:00 PM" or "20:00", in the listener's own clock (lib/clock)
  const clock = useClock();
  // the head scrolled out of the column: the bar at its top takes over saying what station this is and what's on
  const headRef = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // measured against the column that scrolls (not the window: the website's rail slides in from off-screen, so
    // against the window its head read as scrolled away until something moved)
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { root: scroller(el) });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // still reading the page: what the radio last saw of the station stands in (on-air-memory; the song on now only while
  // it's still about one song old), under the turning mark (show the checking, the founder 2026-12-09)
  const reading = page === undefined;
  const kept = reading ? recallAir(station.slug) : null;
  const onAir = live ?? (kept?.fresh ? kept.np : null);
  const checking = reading && !live && !!(onAir || kept?.recent?.length);
  const show = onAir?.show ?? null;
  const track = onAir?.track ?? null;
  // a song wears the record we carry, else the station's cover for it, else the station's own mark
  const nowCover = onAir?.match?.coverUrl || track?.coverUrl || station.image || null;
  const later = (page?.live?.next ?? []).slice(0, 2);
  // the radio can hear a new song before the page catches up: never the song on now twice
  const recent = (page?.recent ?? kept?.recent ?? []).filter((p) => !track || !same(p, track)).slice(0, 6);
  const busy = checking ? <PictureBusy label={`Checking what's on ${station.name}`} /> : null;
  // answered with nothing on the air: one quiet line in its place (no feed I read, or no answer; else a feed saying nothing)
  const quiet = !reading && !show && !track && !recent.length ? (page?.live ? `${station.name} hasn't said what's on.` : `I can't see what's on ${station.name}.`) : null;
  // On the air: what's on and before it; or, first reading with nothing seen, its rows waiting; or its quiet line
  const air = show || track || recent.length > 0 ? "on" : quiet ? "quiet" : reading ? "waiting" : null;
  const nowLine = track ? `${named(track.title)} · ${named(track.artist)}` : show ? [show.name, show.host ? `with ${show.host}` : null].filter(Boolean).join(" ") : null;
  const like: SideStation[] =
    similar ?? (page?.similar ?? []).map((x) => ({ slug: x.slug, name: x.name, image: x.image, accent: x.accent, line: [x.sourceLabel, x.cityLabels[0]].filter(Boolean).join(" · ") }));

  return (
    <div className={cx(s.look, classNames?.look)} style={style}>
      <div className={s.peekAt} aria-hidden={!away || undefined}>
        <div className={s.peek} data-on={away || undefined}>
          <span className={s.peekArt} data-station-glass="">{station.image ? picture(station.image, 32) : <WordArt name={station.name} accent={station.accent} />}</span>
          <span className={s.peekText}>
            <span className={s.peekName}>{station.name}</span>
            {nowLine && (
              <span className={s.peekNow}>
                <i className={s.liveDot} aria-hidden="true" />
                <span className={s.peekNowText}>{nowLine}</span>
              </span>
            )}
          </span>
        </div>
      </div>
      <span className={cx(s.lookArt, classNames?.art)} data-app="" data-station-glass="">
        {station.image ? picture(station.image, 380, { priority: true }) : <WordArt name={station.name} accent={station.accent} />}
      </span>
      <div ref={headRef} className={cx(s.lookText, classNames?.text)}>
        <h2 className={cx(s.lookTitle, classNames?.title)}>{titleHref ? <Link href={titleHref}>{station.name}</Link> : station.name}</h2>
        {station.kicker && <p className={s.lookBy}><WithNames text={station.kicker} /></p>}
      </div>
      {keys}

      {air && (
        <section className={s.stSection} aria-label="On the air">
          <h3 className={s.stHead}>On the air</h3>
          {air === "quiet" && <p className={s.stQuiet}>{quiet}</p>}
          {air === "waiting" && (
            <Waiting label={`What's on ${station.name}, on its way`}>
              <ol className={s.stLog}>
                {Array.from({ length: LOG_WAITING }, (_, i) => (
                  <LogRow key={i} n={i} />
                ))}
              </ol>
            </Waiting>
          )}
          {show && (
            <div className={s.stShow}>
              <span className={s.stShowArt}>
                {show.image ? picture(show.image, 48) : <WordArt name={show.name} accent={station.accent} />}
                {busy}
              </span>
              <span className={s.stShowText}>
                <span className={s.stShowName}>{show.name}</span>
                <span className={s.stShowLine}>{[show.host ? `with ${show.host}` : null, clock(show.until) ? `until ${clock(show.until)}` : null].filter(Boolean).join(" · ")}</span>
              </span>
            </div>
          )}
          {(track || recent.length > 0) && (
            <ol className={s.stLog}>
              {track && (
                <LogRow
                  now
                  when={
                    <>
                      <i className={s.liveDot} aria-hidden="true" />
                      Now
                    </>
                  }
                  bead={
                    <>
                      {nowCover ? picture(nowCover, 44) : <i aria-hidden="true" />}
                      {!show && busy}
                    </>
                  }
                  title={track.title}
                  artist={track.artist}
                  hit={songHit({ title: track.title, artist: track.artist, match: onAir?.match ?? null })}
                />
              )}
              {recent.map((p, i) => {
                const cover = p.match?.coverUrl || p.coverUrl || null;
                return (
                  <LogRow
                    key={`${p.artist}-${p.title}-${i}`}
                    when={clock(p.playedAt) ?? ""}
                    bead={
                      <>
                        {cover ? picture(cover, 40) : <i aria-hidden="true" />}
                        {!show && !track && i === 0 && busy}
                      </>
                    }
                    title={p.title}
                    artist={p.artist}
                    hit={songHit(p)}
                  />
                );
              })}
            </ol>
          )}
          {later.length > 0 && <h3 className={`${s.stHead} ${s.stHeadLater}`}>Coming up</h3>}
          {later.length > 0 && (
            <ol className={s.stLater} aria-label="Coming up">
              {later.map((x, i) => (
                <li key={`${x.name}-${x.starts}-${i}`}>
                  <span className={s.stWhen}>{clock(x.starts) ?? ""}</span>
                  <span className={s.stLaterName}>
                    {x.name}
                    {x.host ? <span className={s.stSongArtist}> with {x.host}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {like.length > 0 && (
        <section className={s.stSection} aria-label="Stations like it">
          <h3 className={s.stHead}>Stations like it</h3>
          <ul className={s.stLike}>
            {like.slice(0, 4).map((x) => {
              const hit = stationHit(x);
              const face = (
                <>
                  <span className={s.stLikeArt} data-station-glass="">{x.image ? picture(x.image, 40) : <WordArt name={x.name} accent={x.accent} />}</span>
                  <span className={s.stLikeText}>
                    <span className={s.stLikeName}>{x.name}</span>
                    <span className={s.stLikeLine}><WithNames text={x.line} /></span>
                  </span>
                </>
              );
              return (
                <li key={x.slug}>
                  {hit.href ? (
                    <Link href={hit.href} className={s.stLikeKey} aria-label={hit.label} prefetch={false}>
                      {face}
                    </Link>
                  ) : (
                    <button type="button" className={s.stLikeKey} onClick={hit.onClick} aria-label={hit.label}>
                      {face}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
