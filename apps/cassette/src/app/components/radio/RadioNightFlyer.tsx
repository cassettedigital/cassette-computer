"use client";

/**
 * The radio night's flyer (RadioNightBanner draws it once tonight's night is on): its look, the test card's letters
 * for its clock and the lineup sheet, loaded only then, so a page that carries the banner never waits for them before
 * it draws (board #1454). Everything a person sees is as it was; the banner says when and why it shows.
 *
 * It is a moment (MOMENTS in the kit's system/intent.ts, R-moments, the founder, 2026-12-18): a one-off event face with
 * its own look on purpose. data-moment on its root is how a drawn page tells the design gate so; a new moment is the
 * founder's to name, never added here on its own.
 */

import Link from "next/link";
// the test card's letters, for the clock (flyer-font.ts)
import { tele } from "./flyer-font";
import { useEffect, useId, useRef, useState } from "react";
import { NightSchedule, type ScheduleSlot } from "./NightSchedule";
import b from "./radio-night-banner.module.css";
import { Glyph, ICON } from "@discovery/cassette-kit";
import { clock } from "@/lib/radio/party-clock";
import { useHourCycle } from "@/lib/clock/use-clock";

export type Night = { post: number; date: string; opens: string; start: string; end: string; slots: ScheduleSlot[] };

const ET = "America/New_York";

/** "8:21:44" or "34:12": hours only while there are any, minutes and seconds always two figures. */
function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${two(m)}:${two(s % 60)}`;
}

/**
 * The clock's figures, each in its own window: a figure that changes rolls up out of it as the new one rolls in, the
 * way a counter turns over. A window remembers the figure it showed last, so only the figures that change move.
 */
function Clock({ text }: { text: string }) {
  const last = useRef<string>(text);
  // lined up from the right, so "1:00:00" turning to "59:59" rolls the figures that share a place
  const prev = last.current;
  const was = prev.length >= text.length ? prev.slice(prev.length - text.length) : prev.padStart(text.length, " ");
  useEffect(() => {
    last.current = text;
  }, [text]);
  return (
    <span className={`${b.clock} ${tele.className}`} aria-hidden="true">
      {[...text].map((ch, i) => {
        const before = was[i];
        if (ch === ":") return <span key={`c${i}`} className={b.colon}>:</span>;
        // keyed by place and figure, so a new figure starts its roll afresh
        const rolls = before !== undefined && before !== ch && before !== " ";
        return (
          <span key={`f${text.length - i}`} className={b.cell}>
            <span key={ch} className={b.roll} data-rolls={rolls || undefined}>
              {rolls && <span className={b.fig}>{before}</span>}
              <span className={b.fig}>{ch}</span>
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** The clock's face asked for as soon as this file arrives, beside the night's own answer, so the countdown shows in
 *  its own letters the moment it lands (the face was preloaded with every page before). */
export function warmFace(): void {
  void document.fonts?.load(`1em ${tele.style.fontFamily}`).catch(() => {});
}

/**
 * `size="card"`: the night's card in On now (RadioNightCard), the same flyer at a station card's size: the show on now
 * and its station, what's next, the strip to join. The lineup stays on the event page, so it has no Schedule key.
 */
export function RadioNightFlyer({
  night,
  now,
  className,
  float,
  size,
  onHide,
}: {
  night: Night;
  now: number;
  className?: string;
  float: boolean;
  size?: "card";
  /** The banner's close key: takes it down for the rest of the night (RadioNightBanner keeps that). The card in On now
   *  has none: it sits in a station's slot, in the way of nothing. */
  onHide?: () => void;
}) {
  const [open, setOpen] = useState(false);
  // the night's own Eastern time, on the reader's 12 or 24 hours (lib/clock)
  const cycle = useHourCycle();
  const hour = (iso: string) => clock(iso, ET, cycle);
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetId = useId();

  // the schedule closes on a click anywhere else, or Escape
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const live = now >= Date.parse(night.start);
  const index = night.slots.findIndex((s) => now >= Date.parse(s.start) && now < Date.parse(s.end));
  const on = index >= 0 ? night.slots[index] : null;
  const next = on ? (night.slots.slice(index + 1).find((s) => s.kind !== "gap") ?? null) : null;
  const stations = [...new Set(night.slots.map((s) => s.channel).filter(Boolean))];

  // what the panel says, before and on
  const kicker = !live ? `${hour(night.start)} to ${hour(night.end)} ET` : on?.kind === "show" && on.channel ? `On air · ${on.channel}` : "On air";
  const title = !live ? "Tonight on the radio" : on?.kind === "show" ? on.title : on?.kind === "intermission" ? "Intermission" : "Between shows";
  // once it's on, no clock (founder, 2026-11-20: a countdown to whatever's next is stressful): how far into the hour
  // it is, and what comes next
  const through = on ? Math.min(1, Math.max(0, (now - Date.parse(on.start)) / (Date.parse(on.end) - Date.parse(on.start)))) : 0;
  const nextLine = next ? `Next up · ${hour(next.start)}` : "Last show";
  const nextWhat = next ? (next.kind === "intermission" ? "Intermission" : next.title) : `Until ${hour(night.end)}`;
  const said = !live
    ? `Tonight on the radio, ${hour(night.start)} to ${hour(night.end)} Eastern, on ${stations.join(", ")}. Join the night.`
    : `On air now: ${title}${on?.channel ? ` on ${on.channel}` : ""}. ${next ? `Next up at ${hour(next.start)}: ${nextWhat}` : "The last show"}. Join the night.`;

  return (
    <div ref={rootRef} className={[b.banner, float ? b.float : "", className ?? ""].filter(Boolean).join(" ")} data-moment="radio-night-flyer" data-live={live || undefined} data-open={open || undefined} data-size={size}>
      {/* keyed by what's on, so the flyer is slapped down afresh when the night opens and on every hour */}
      <div key={live ? `on-${index}` : "before"} className={b.flyer}>
        {/* the flyer is the link, all of it but the Schedule key */}
        <Link href="/radio/tonight" prefetch={false} aria-label={said} className={b.whole} />
        <i className={`${b.tape} ${b.tapeL}`} aria-hidden="true" />
        <i className={`${b.tape} ${b.tapeR}`} aria-hidden="true" />
        {/* the close key: a tack pushed into the free corner, over the flyer's edge, out of the way of what it says */}
        {onHide && (
          <button type="button" className={b.pin} aria-label="Hide tonight's radio banner" title="Hide for tonight" onClick={onHide}>
            <Glyph name="close" size={ICON.small} />
          </button>
        )}
        <span className={b.info} aria-hidden="true">
          <span className={b.kicker}>
            {live && <i className={b.light} />}
            {kicker}
          </span>
          <span className={b.title}>{title}</span>
        </span>
        {live ? (
          <span className={b.next} aria-hidden="true">
            <span className={b.toward}>{nextLine}</span>
            <span className={b.nextWhat}>{nextWhat}</span>
          </span>
        ) : (
          <span className={b.count} aria-hidden="true">
            <span className={b.toward}>On air in</span>
            <Clock text={countdown(Date.parse(night.start) - now)} />
          </span>
        )}
        <span className={b.keys}>
          {size !== "card" && (
            <button type="button" className={b.lineup} aria-expanded={open} aria-controls={sheetId} onClick={() => setOpen((o) => !o)}>
              <Glyph name="list" size={14} />
              <span className={b.lineupWord}>Schedule</span>
            </button>
          )}
          <span className={b.join} aria-hidden="true">
            Join →
          </span>
        </span>
        {/* the hour, filling along the foot of the flyer while it's on */}
        {live && (
          <span className={b.hour} aria-hidden="true">
            <span className={b.done} style={{ transform: `scaleX(${through})` }} />
          </span>
        )}
      </div>
      {open && <NightSchedule id={sheetId} slots={night.slots} now={now} cycle={cycle} className={b.sheet} />}
    </div>
  );
}
