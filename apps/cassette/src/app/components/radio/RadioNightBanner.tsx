"use client";

/**
 * The radio night's banner, on the homepage and the radio page, all through the night's own day (founder,
 * 2026-11-19: the event page is hidden, "which we will also post, somehow, on our homepage and radio page"; 11-20: "a
 * banner for the event that we run all day on the site + 'open' once the show is live. And pre-show, we should have a
 * countdown running, making it easy to engage and click through to join the show").
 *
 * It is the event page's flyer, pasted on and taped down (founder, 2026-11-20: taped on, as the player's record is):
 * an ink panel, two strips of tape across its top, a paper strip to join, the test card's teletext for its clock.
 * Before the first show it counts down to it, every second; once a show is on it opens: the on-air light, the show
 * and its station, what's next up, and the hour filling along its foot. The clock is the pre-show's only (founder,
 * 2026-11-20: counting down to every next show felt stressful). The flyer is one link to the night (/radio/tonight),
 * which plays its warm-up before the first show; the Schedule key on it opens the night's lineup, a sheet taped on
 * beside it (NightSchedule, the same sheet the event page shows while you wait).
 *
 * It asks /api/radio/night for tonight's night (only a night whose post is ready, only on its own day) and decides
 * by the reader's own clock, never on the server: the homepage is kept an hour at the edge. A dev server can set
 * the clock with ?at=2026-11-20T17:59:50-05:00, as the event page can.
 */

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { preload } from "react-dom";
import type { Night } from "./RadioNightFlyer";
import { missed } from "@/lib/fetch-missed";

// The flyer (its look, its clock's letters, the lineup sheet) is its own file, asked for beside the night's answer and
// drawn only once a night is on: a page carrying the banner no longer waits on its styling before it draws, and on the
// homepage, where the banner is off, none of it loads at all (board #1454).
const loadFlyer = () => import("./RadioNightFlyer");
const RadioNightFlyer = dynamic(() => loadFlyer().then((m) => m.RadioNightFlyer), { ssr: false });

/**
 * Whether the banners are up at all. Off from 2026-11-20 while KEXP and NTS were asked whether they're happy to be
 * featured; back on 2026-12-15 (founder: "They never responded. IMO we keep them in unless we hear otherwise", board
 * #1056). A no from a station takes it off the lineup; this switch takes every banner down at once.
 */
export const RADIO_NIGHT_BANNER_ON = true;

/**
 * Tonight's night and the reader's clock, for the banner and the night's card in On now (RadioDial). Null until the
 * answer lands, and while no night is up today. `every`: how often the clock moves, on the second (the banner's
 * countdown) or every half minute (the card, which only needs to know which hour it's in). The answer is asked for again
 * every quarter hour, so a window left open from the day before still finds tonight's night.
 */
export function useRadioNight(every: 1000 | 30_000 = 1000): { night: Night; now: number } | null {
  const [night, setNight] = useState<Night | null>(null);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let gone = false;
    const asked = process.env.NODE_ENV !== "production" ? Date.parse(new URLSearchParams(window.location.search).get("at") ?? "") : NaN;
    const shift = Number.isFinite(asked) ? asked - Date.now() : 0;
    // on the beat (every second, or on the minute and the half), so the clock turns over when a wall clock would
    let id = 0;
    const tick = () => {
      const t = Date.now() + shift;
      setNow(t);
      id = window.setTimeout(tick, every - (t % every) + 5);
    };
    tick();
    // the flyer's code and look come beside the answer, not after it, so the flyer lands when it always did
    loadFlyer()
      .then((m) => m.warmFace())
      .catch(() => {});
    const ask = () =>
      fetch("/api/radio/night")
        .then((r) => (r.ok ? r.json() : missed(r, null)))
        .then((d: { night: Night | null } | null) => !gone && setNight(d?.night ?? null))
        .catch(() => {});
    void ask();
    const again = window.setInterval(ask, 15 * 60_000);
    return () => {
      gone = true;
      window.clearTimeout(id);
      window.clearInterval(again);
    };
  }, [every]);
  return night && now !== null ? { night, now } : null;
}

/**
 * `float`: pinned to the foot of the window (the homepage, whose top is the masthead's); else in the page's flow.
 * `beforeShows`: up only until the first show starts (the radio page, where the night's card takes On now's slot once
 * it's on, so the night is never on the page twice).
 */
/** Where a person's "hide it" is kept: the night's date, so it stays down for that night only and the next night's
 *  banner comes up as usual (founder, 2026-12-18: "a way for users to dismiss ... if you're not interested"). */
const HIDDEN_KEY = "cassette:radio-night-hidden";

export function RadioNightBanner({ className, float = false, beforeShows = false }: { className?: string; float?: boolean; beforeShows?: boolean }) {
  // the night's asked for as the page starts loading (a preload in its head), not once the page's code has run, so the
  // banner comes with the page rather than after it (founder, 2026-11-20: slow on the radio page); the fetch in
  // useRadioNight picks up that same answer
  preload("/api/radio/night", { as: "fetch", crossOrigin: "anonymous" });
  const tonight = useRadioNight(1000);
  // the night a person hid, read once the page is up (it's kept in their browser, never on the server)
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    try {
      setHidden(window.localStorage.getItem(HIDDEN_KEY));
    } catch {}
  }, []);
  if (!tonight) return null;
  const { night, now } = tonight;
  if (hidden === night.date) return null;
  if (now < Date.parse(night.opens) || now >= Date.parse(beforeShows ? night.start : night.end)) return null;
  const hide = () => {
    setHidden(night.date);
    try {
      window.localStorage.setItem(HIDDEN_KEY, night.date);
    } catch {}
  };
  return <RadioNightFlyer night={night} now={now} className={className} float={float} onHide={hide} />;
}

/**
 * The night as a card in On now (founder, 2026-12-18: "a custom button to the radio shelf ... 'creating our own
 * station' to feature there (after saved stations) when the event is live"; of the drawings, "use our 'tonight on the
 * radio' banner design from the homepage ... This is fun and I love it"). The banner's own flyer at a card's size: the
 * show on now and its station, what's next, the strip to join. RadioDial draws it only while the shows are on.
 */
export function RadioNightCard({ night, now }: { night: Night; now: number }) {
  return <RadioNightFlyer night={night} now={now} float={false} size="card" />;
}
