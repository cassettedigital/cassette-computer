"use client";

/**
 * The Devices page's map in the Mac and Windows window (Shelves.tsx Devices): the computer in the middle, every other
 * device on a ring for when it was last seen, each one a key that selects it and opens its own menu on a right click
 * (the computer's: Check for new music; a phone's, a drive's or another computer's: Remove device…, device-remove.ts).
 * Kept apart from Shelves.tsx, which reaches the desk's server code, so the state pages can draw it from made-up devices
 * (/proto/states/devices).
 */

import { useMemo, type CSSProperties, type MouseEvent } from "react";
import { Glyph } from "@discovery/cassette-kit";
import d from "./desk.module.css";
import type { DeskDevice, DeskDevices } from "./types";

/* The map: rings around the computer (the founder, 2026-11-07, from round 2: "rings around the computer
   looks awesome"). Every device stays on the map; its ring says when it was last seen (today, this
   month, longer) and it draws smaller and quieter the further out it sits. No lines: distance is the
   whole message. Laid out on a fixed 640 x 360 plan that scales with the column. */
const PLAN = { w: 640, h: 360, x: 96, y: 180 };
const RINGS = [
  { r: 165, word: "Today", span: [-55, 39], one: 0 },
  { r: 320, word: "This month", span: [-25, 14], one: -14 },
  { r: 470, word: "Longer", span: [-16, 8], one: 4 },
] as const;
const DAY = 86_400_000;

/** Which ring a device sits on: 0 seen today (or connected), 1 within a month, 2 longer. */
function ringOf(dev: DeskDevice): 0 | 1 | 2 {
  if (dev.light !== "offline") return 0;
  const at = dev.seenAt ? Date.parse(dev.seenAt) : NaN;
  if (Number.isNaN(at)) return dev.stale ? 2 : 1;
  return Date.now() - at <= 31 * DAY ? 1 : 2;
}

/** When a device was last seen, in a word or two: now, today, yesterday, 10 days, 7 weeks, 3 months. */
function seenWords(dev: DeskDevice): string {
  if (dev.light === "live") return "now";
  const at = dev.seenAt ? Date.parse(dev.seenAt) : NaN;
  if (Number.isNaN(at)) return dev.light === "idle" ? "today" : "away";
  const days = Math.floor((Date.now() - at) / DAY);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days`;
  if (days < 70) return `${Math.round(days / 7)} weeks`;
  return `${Math.round(days / 30)} months`;
}

const onRing = (r: number, deg: number) => ({ x: PLAN.x + r * Math.cos((deg * Math.PI) / 180), y: PLAN.y + r * Math.sin((deg * Math.PI) / 180) });
const pct = (p: { x: number; y: number }): CSSProperties => ({ left: `${(p.x / PLAN.w) * 100}%`, top: `${(p.y / PLAN.h) * 100}%` });

function RingNode({ dev, ring, hub, selected, onSelect, onMenu, line }: { dev: DeskDevice; ring: 0 | 1 | 2 | "hub"; hub?: boolean; selected: boolean; onSelect: () => void; onMenu?: (e: MouseEvent) => void; line: string }) {
  return (
    <button type="button" className={d.ringNode} data-ring={ring} aria-pressed={selected} onClick={onSelect} onContextMenu={onMenu}>
      <span className={d.ringTile}>
        <Glyph name={dev.glyph} size={hub ? 31 : ring === 0 ? 26 : ring === 1 ? 19 : 16} />
        {(hub || ring === 0) && <i className={d.nodeLight} data-light={dev.light} aria-hidden="true" />}
      </span>
      <span className={d.ringName}>{dev.name}</span>
      <span className={d.ringWhen}>{line}</span>
    </button>
  );
}

/** `onHubMenu`: the computer's right-click; `onDeviceMenu`: every other device's (Remove device…). */
export function DeviceMap({
  devices,
  selected,
  onSelect,
  onHubMenu,
  onDeviceMenu,
}: {
  devices: DeskDevices;
  selected: string;
  onSelect: (id: string) => void;
  onHubMenu?: (e: MouseEvent) => void;
  onDeviceMenu?: (e: MouseEvent, dev: DeskDevice) => void;
}) {
  // each ring's devices, newest seen first (the read already sorts them so), spread over the ring's room
  const placed = useMemo(() => {
    const by: DeskDevice[][] = [[], [], []];
    for (const p of devices.phones) by[ringOf(p)].push(p);
    return by.flatMap((list, i) => {
      const { r, span, one } = RINGS[i];
      return list.map((p, k) => {
        const deg = list.length === 1 ? one : span[0] + ((span[1] - span[0]) * k) / (list.length - 1);
        return { p, ring: i as 0 | 1 | 2, pos: onRing(r, deg) };
      });
    });
  }, [devices.phones]);
  return (
    <div className={d.rings}>
      <svg className={d.ringsArt} viewBox={`0 0 ${PLAN.w} ${PLAN.h}`} aria-hidden="true">
        {RINGS.map(({ r }, i) => {
          // as much of the ring as stays inside the plan, top to bottom
          const a = Math.min(70, (Math.asin(Math.min(1, (PLAN.h / 2 - 12) / r)) * 180) / Math.PI);
          const s0 = onRing(r, -a);
          const s1 = onRing(r, a);
          return <path key={r} className={d.ringLine} data-ring={i} d={`M${s0.x} ${s0.y} A${r} ${r} 0 0 1 ${s1.x} ${s1.y}`} />;
        })}
      </svg>
      {RINGS.map(({ r, word }) => {
        const a = Math.min(70, (Math.asin(Math.min(1, (PLAN.h / 2 - 12) / r)) * 180) / Math.PI);
        const end = onRing(r, a);
        return (
          <span key={word} className={d.ringWord} style={pct({ x: end.x + 8, y: end.y - 6 })} aria-hidden="true">
            {word}
          </span>
        );
      })}
      {devices.mac && (
        <span className={d.ringAt} style={pct(PLAN)}>
          <RingNode dev={devices.mac} ring="hub" hub selected={selected === "mac"} onSelect={() => onSelect("mac")} onMenu={onHubMenu} line="serving" />
          <span className={d.ringStat}>
            {devices.albumTotal} albums · {devices.songs.toLocaleString()} songs
          </span>
        </span>
      )}
      {placed.map(({ p, ring, pos }) => (
        <span key={p.id} className={d.ringAt} style={pct(pos)}>
          <RingNode dev={p} ring={ring} selected={selected === p.id} onSelect={() => onSelect(p.id)} onMenu={onDeviceMenu ? (e) => onDeviceMenu(e, p) : undefined} line={seenWords(p)} />
        </span>
      ))}
    </div>
  );
}
