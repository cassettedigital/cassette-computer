/**
 * A radio night's lineup, as a sheet of paper taped on (founder, 2026-11-20: "a clickable schedule to review ... This
 * schedule should also show up on the 'waiting' page"). One line an hour: when it starts (Eastern, the post's clock),
 * the show, its station. The hour that's on has the on-air light; the hours gone are faded. The banners open it
 * (RadioNightBanner), and the event page (app/radio/tonight) pastes it up while you wait and opens it during a show.
 */

import type { CSSProperties } from "react";
import s from "./night-schedule.module.css";
import { AsWritten } from "@discovery/cassette-kit";
import { clock } from "@/lib/radio/party-clock";
import type { HourCycle } from "@/lib/clock/hour-cycle";

/** `slug`: the show's station on the dial (null for the intermission, or a station the dial doesn't carry); a night
 *  page from before it was sent leaves it out. */
export type ScheduleSlot = { start: string; end: string; kind: string; title: string; channel: string; slug?: string | null };

/** "ET", "PT": the clock's short name, as a lineup heads its times. */
const zoneOf = (tz: string, at: number) =>
  (new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(at)).find((x) => x.type === "timeZoneName")?.value ?? "").replace(/^([A-Z])[SD]T$/, "$1T");

/** `tz`: the clock the lineup is told in (a night's post is Eastern; a station's own live page, its own city's). */
export function NightSchedule({
  slots,
  now,
  tz = "America/New_York",
  cycle,
  className,
  style,
  id,
}: {
  slots: ScheduleSlot[];
  now: number;
  tz?: string;
  /** The reader's 12 or 24 hours (lib/clock): the lineup keeps its own city's time, told on the reader's clock. Null
   *  while it isn't known, and the times wait. */
  cycle: HourCycle | null;
  className?: string;
  style?: CSSProperties;
  id?: string;
}) {
  const rows = slots.filter((r) => r.kind !== "gap");
  const hour = (iso: string) => clock(iso, tz, cycle);
  const zone = zoneOf(tz, now);
  return (
    <div id={id} className={[s.sheet, className].filter(Boolean).join(" ")} style={style} role="group" aria-label={`Tonight's lineup, ${zone} times`}>
      <i className={s.tape} aria-hidden="true" />
      <p className={s.head}>Tonight · {zone}</p>
      <ol className={s.rows}>
        {rows.map((r) => {
          const on = now >= Date.parse(r.start) && now < Date.parse(r.end);
          const done = now >= Date.parse(r.end);
          return (
            <li key={r.start} className={s.row} data-on={on || undefined} data-done={done || undefined} aria-current={on || undefined}>
              <span className={s.time}>{hour(r.start)}</span>
              <span className={s.what}>
                {on && <i className={s.light} aria-hidden="true" />}
                {r.kind === "intermission" ? "Intermission" : <AsWritten>{r.title}</AsWritten>}
              </span>
              <span className={s.where}>{r.channel}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
