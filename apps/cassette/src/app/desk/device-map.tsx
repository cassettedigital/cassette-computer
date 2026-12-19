"use client";

/**
 * The Devices page's map in the Mac and Windows window (Shelves.tsx Devices): the computer in the middle, every other
 * device in a band for when it was last seen, each one a key that selects it and opens its own menu on a right click
 * (the computer's: Check for new music; a phone's, a drive's or another computer's: Remove device…, device-remove.ts).
 * Kept apart from Shelves.tsx, which reaches the desk's server code, so the state pages can draw it from made-up devices
 * (/proto/states/devices).
 *
 * A crowd takes the room it needs (the founder, 2026-12-18, of six on one ring while testing: "it looked AWFUL"; of
 * piles on a map with room beside them: "limited to the confines of one little rung"; and "why not have them be bands
 * the devices can live IN"): the bands grow and shrink with their devices, then the map grows taller, and only past a
 * screen is the rest of a band a pile (device-rings.ts). A pile opens its band as a list under the map (Shelves.tsx
 * RingList), and its right-click removes them all at once.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Bone, Glyph } from "@discovery/cassette-kit";
import d from "./desk.module.css";
import type { DeskDevice, DeskDevices } from "./types";
import { PLAN, RINGS, USUAL_ROOM, bandPath, layoutRings, pileKey, seenRange, seenWords, type MeasureName, type Ring } from "./device-rings";

const pct = (p: { x: number; y: number }, h: number): CSSProperties => ({ left: `${(p.x / PLAN.w) * 100}%`, top: `${(p.y / h) * 100}%` });
// the width the map is drawn at before it's measured: the window's usual page column
const USUAL_WIDTH = 684;
// each band's name size (desk.module.css .ringName)
const NAME_SIZE = [18, 15, 13.5];
/** How wide a name draws, in the map's own letters, once they've come (else the layout tells by its letters) */
function useNameMeasure(map: { current: HTMLElement | null }): MeasureName | undefined {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    void document.fonts?.ready.then(() => on && setReady(true));
    return () => {
      on = false;
    };
  }, []);
  return useMemo(() => {
    if (!ready || !map.current) return undefined;
    const family = getComputedStyle(map.current).getPropertyValue("--pk-f-display").trim() || "sans-serif";
    const pen = document.createElement("canvas").getContext("2d");
    if (!pen) return undefined;
    const seen = new Map<string, number>();
    return (name: string, ring: Ring) => {
      const key = `${ring}${name}`;
      let w = seen.get(key);
      if (w == null) {
        pen.font = `600 ${NAME_SIZE[ring]}px ${family}`;
        w = pen.measureText(name).width;
        seen.set(key, w);
      }
      return w;
    };
  }, [ready, map]);
}

/** A device on the map. With no device given (the map waiting for the cloud) its picture is a bone of the picture's size
    in its tile, and its name the one the window already has, else a bone. A pile (`pile`) is the rest of a ring: the
    newest of them in front, two tiles fanned behind, `name` how many and `line` how long ago. */
// bones: own slots (waiting, the picture a bone in its tile and the name the window's own or a bone)
function RingNode({ dev, name, ring, hub, pile, lines, selected, onSelect, onMenu, line }: { dev?: DeskDevice; name?: string; ring: Ring | "hub"; hub?: boolean; pile?: boolean; lines?: 1 | 2; selected: boolean; onSelect: () => void; onMenu?: (e: MouseEvent) => void; line: string }) {
  const glyphSize = hub ? 31 : ring === 0 ? 26 : ring === 1 ? 19 : 16;
  return (
    <button type="button" className={d.ringNode} data-ring={ring} data-pile={pile ? "" : undefined} data-lines={lines === 2 ? "2" : undefined} aria-pressed={selected} onClick={onSelect} onContextMenu={onMenu}>
      <span className={d.ringTile}>
        {dev ? <Glyph name={dev.glyph} size={glyphSize} /> : <Bone shape="cover" w={glyphSize} h={glyphSize} />}
        {dev && !pile && (hub || ring === 0) && <i className={d.nodeLight} data-light={dev.light} aria-hidden="true" />}
      </span>
      <span className={d.ringName}>{pile ? name : (dev?.name ?? name ?? <Bone shape="text" w="6em" />)}</span>
      <span className={d.ringWhen}>{line}</span>
    </button>
  );
}

/** `onHubMenu`: the computer's right-click; `onDeviceMenu`: every other device's (Remove device…); `onPileMenu`: a
    pile's, with its ring's every device (Remove all…). */
/** The map. Waiting for the cloud (`devices` null: Devices' loading screen), its rings and the computer in the middle are
    drawn, the computer by the name the window already has (`hub`), its counts a bone; every other device comes with the
    answer. */
// bones: own slots (waiting, the computer's counts a bone in their line)
export function DeviceMap({
  devices,
  hub,
  selected,
  onSelect,
  onHubMenu,
  onDeviceMenu,
  onPileMenu,
}: {
  devices: DeskDevices | null;
  hub?: string | null;
  selected: string;
  onSelect: (id: string) => void;
  onHubMenu?: (e: MouseEvent) => void;
  onDeviceMenu?: (e: MouseEvent, dev: DeskDevice) => void;
  onPileMenu?: (e: MouseEvent, ring: Ring, devs: DeskDevice[]) => void;
}) {
  // its width and the window's height, read where it's drawn: a crowd's room is in px (a device's height, about a screen
  // of the window), the plan's in its own units
  const map = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: USUAL_WIDTH, room: USUAL_ROOM });
  useLayoutEffect(() => {
    const el = map.current;
    if (!el) return;
    const read = () => {
      const width = Math.round(el.getBoundingClientRect().width) || USUAL_WIDTH;
      const room = Math.max(320, window.innerHeight - 120);
      setSize((was) => (was.width === width && was.room === room ? was : { width, room }));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    window.addEventListener("resize", read);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", read);
    };
  }, []);
  const measure = useNameMeasure(map);
  const stat = devices ? `${devices.albumTotal} albums · ${devices.songs.toLocaleString()} songs` : "";
  const hubName = devices?.mac?.name ?? hub ?? "";
  // the map never gets shorter while it's looked at: a device removed, or the cloud's answer over the Mac's copy,
  // leaves the bands their room rather than pulling everything under the map up. A new window size starts afresh.
  const tallest = useRef({ size, h: 0 });
  if (tallest.current.size !== size) tallest.current = { size, h: 0 };
  const atLeast = tallest.current.h;
  const { h, bands, placed } = useMemo(
    () => layoutRings(devices?.phones ?? [], size.width, size.room, { measure, hub: { name: hubName, stat }, atLeast }),
    [devices?.phones, size, measure, hubName, stat, atLeast],
  );
  tallest.current.h = Math.max(tallest.current.h, h);
  return (
    <div ref={map} className={d.rings} style={{ "--plan-h": h } as CSSProperties}>
      <svg className={d.ringsArt} viewBox={`0 0 ${PLAN.w} ${h}`} aria-hidden="true">
        {/* the farthest first, so each nearer band lies over the one around it */}
        {[...bands].reverse().map((band) => (
          <path key={band.ring} className={d.band} data-ring={band.ring} d={bandPath(band, h)} fillRule="evenodd" />
        ))}
      </svg>
      {bands.map((band) => (
        <span key={band.ring} className={d.ringWord} style={pct(band.word, h)} aria-hidden="true">
          {RINGS[band.ring].word}
        </span>
      ))}
      {(devices ? devices.mac : true) && (
        <span className={d.ringAt} style={pct({ x: PLAN.x, y: h / 2 }, h)}>
          <RingNode dev={devices?.mac ?? undefined} name={hub ?? undefined} ring="hub" hub selected={selected === "mac"} onSelect={() => onSelect("mac")} onMenu={onHubMenu} line="serving" />
          <span className={d.ringStat}>{devices ? `${devices.albumTotal} albums · ${devices.songs.toLocaleString()} songs` : <Bone shape="text" w="9em" />}</span>
        </span>
      )}
      {placed.map((at) =>
        "p" in at ? (
          <span key={at.p.id} className={d.ringAt} style={pct(at.pos, h)}>
            <RingNode dev={at.p} ring={at.ring} lines={at.lines} selected={selected === at.p.id} onSelect={() => onSelect(at.p.id)} onMenu={onDeviceMenu ? (e) => onDeviceMenu(e, at.p) : undefined} line={seenWords(at.p)} />
          </span>
        ) : (
          <span key={pileKey(at.ring)} className={d.ringAt} style={pct(at.pos, h)}>
            {/* pressed while its list is open, or one of its own is */}
            <RingNode
              dev={at.pile[0]}
              pile
              name={`${at.pile.length} more`}
              line={seenRange(at.pile)}
              ring={at.ring}
              selected={selected === pileKey(at.ring) || at.pile.some((p) => p.id === selected)}
              onSelect={() => onSelect(pileKey(at.ring))}
              onMenu={onPileMenu ? (e) => onPileMenu(e, at.ring, at.all) : undefined}
            />
          </span>
        ),
      )}
    </div>
  );
}
