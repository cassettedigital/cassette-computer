/**
 * The Devices map's rules (device-map.tsx draws them): which band a device is in, the words for when it was seen, and
 * where each sits. No React and no styles, so they are tested on their own (device-rings.test.ts).
 *
 * Bands, not lines (the founder, 2026-12-18: "Instead of these being LINES that the devices have to live on, why not have
 * them be bands the devices can live IN. And then those bands can expand and contract as others don't need the space").
 * Around the computer, three bands: seen today, this month, longer ago. Each is as thick as its devices need, and a band
 * with nothing in it shrinks to a sliver so the others can have its room. Inside a band, devices stand along its arcs,
 * around the computer from above it to below it, nearest the computer first; a band that needs more than one arc gets
 * two or more, side by side. Only when the bands fill the map's width does it grow taller (the founder, earlier the same
 * day: "If I have a PILE of things but am limited to the confines of one little rung of possible real estate, then I'm
 * going to be annoyed"), up to about a screen of the window (`room`); what still doesn't fit is a pile in the band's
 * last place.
 *
 * Every device's box (its tile, its name, when it was seen) is kept apart from every other's and from the computer's and
 * the bands' words, so nothing touches at any width.
 */

import type { DeskDevice } from "./types";

/* The map: bands around the computer (the founder, 2026-11-07, of the first rings: "rings around the computer looks
   awesome"). Every device stays on the map; its band says when it was last seen and it draws smaller and quieter the
   further out it sits. Laid out on a 640-wide plan that scales with the column, 360 tall until a crowd needs more. */
export const PLAN = { w: 640, h: 360, x: 96, y: 180 };
/** The most the map grows to, in px, before it's measured where it's drawn: the window's usual screen (820 tall) less a
    little, so scrolled to, the map fills it. */
export const USUAL_ROOM = 700;
/** Each band's word, and where a few in it stand: at the heights the first rings had them (a ring of radius `r` on the
    360 plan, between the angles `span`, one alone at `one`), out on the band's own arc */
export const RINGS = [
  { word: "Today", r: 165, span: [-58, 33], one: 0 },
  { word: "This month", r: 320, span: [-27, 12], one: -14 },
  { word: "Longer", r: 470, span: [-16, 8], one: 4 },
] as const;
const DAY = 86_400_000;
/** At most this many in a band stand spread out the way the first rings had them; past it they pack along the band. */
export const NAMED_ON_A_RING = 3;
/** Each band, said as the list a pile opens (and its alert): seen today, this month, longer ago. */
export const RING_HEADS = ["Seen today", "Seen this month", "Not seen this month"] as const;

export type Ring = 0 | 1 | 2;

/** A pile's place in `selected`: the ring it gathers. */
export const pileKey = (ring: Ring) => `ring:${ring}`;
export const pileOf = (selected: string): Ring | null => (/^ring:[012]$/.test(selected) ? (Number(selected.slice(5)) as Ring) : null);

/** Which ring a device sits on: 0 seen today (or connected), 1 within a month, 2 longer. */
export function ringOf(dev: DeskDevice): Ring {
  if (dev.light !== "offline") return 0;
  const at = dev.seenAt ? Date.parse(dev.seenAt) : NaN;
  if (Number.isNaN(at)) return dev.stale ? 2 : 1;
  return Date.now() - at <= 31 * DAY ? 1 : 2;
}

/** When a device was last seen, in a word or two: now, today, yesterday, 10 days, 7 weeks, 3 months. */
export function seenWords(dev: DeskDevice): string {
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

/** The same, in a list's Last seen: "3 weeks ago", and "now", "today", "yesterday" as they are. */
export const seenAgo = (dev: DeskDevice) => {
  const w = seenWords(dev);
  return /^\d/.test(w) ? `${w} ago` : w;
};

/** A pile's line: its newest to its oldest, in one unit where they share it: "2–9 months", "6 days – 3 weeks". */
export function seenRange(devs: readonly DeskDevice[]): string {
  // "now" is today too: a pile on the near ring is "today", never "now – today"
  const near = seenWords(devs[0]) === "now" ? "today" : seenWords(devs[0]);
  const far = seenWords(devs[devs.length - 1]);
  if (near === far) return near;
  const [nn, nu] = near.split(" ");
  const [fn, fu] = far.split(" ");
  return nu && nu === fu ? `${nn}–${fn} ${nu}` : `${near} – ${far}`;
}

// connected first, then the newest seen (the read sorts by when it was seen; a live one can trail an idle one there)
const LIGHT = { live: 0, idle: 1, offline: 2 } as const;
const nearestFirst = (list: DeskDevice[]) =>
  list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => LIGHT[a.p.light] - LIGHT[b.p.light] || a.i - b.i)
    .map(({ p }) => p);

/* ── where everything sits ── */

/** A device as it draws in each band, in px (desk.module.css): its tile; a name up to `nameW` wide on one line, past it
    on two (`line`, then `line2`); when it was seen (`when`), in the caption's letters (`whenChar` a letter). The near
    band's tile is 46 on a map under 660px. `perChar`: a name's letter, when it isn't measured. */
export const BAND_PX = [
  {
    tile: 52,
    narrowTile: 46,
    nameW: 120,
    line: 21.2,
    line2: 18.9,
    when: 14.9,
    perChar: 7.4,
  },
  {
    tile: 36,
    narrowTile: 36,
    nameW: 108,
    line: 17.7,
    line2: 15.8,
    when: 14.9,
    perChar: 6.2,
  },
  {
    tile: 26,
    narrowTile: 26,
    nameW: 96,
    line: 15.9,
    line2: 14.2,
    when: 14.3,
    perChar: 5.6,
  },
] as const;
export const NARROW_BELOW = 660;
const WHEN_CHAR = 7;
/** px kept clear around every box, so two are always 2 × PAD apart, and off the map's edges */
const PAD = 6;
const EDGE = 6;
/** a band with nothing in it: thin, but there, its word still under it */
const EMPTY_BAND = 44;
/** the computer's box: its tile 62, its name, its counts under it; a device's walk around a band, in degrees */
const HUB = { tile: 62, below: 80, half: 88 };
const STEP = 0.4;
const FROM = -128;
const TO = 128;
/** The band's word (Today, This month, Longer): 11px capitals at its foot */
const WORD = { h: 14, char: 8.2, foot: 10 };

type Box = { l: number; r: number; t: number; b: number };
const hits = (a: Box, b: Box) => a.l < b.r + 2 * PAD && b.l < a.r + 2 * PAD && a.t < b.b + 2 * PAD && b.t < a.b + 2 * PAD;
const at = (box: Box, x: number, y: number): Box => ({
  l: x + box.l,
  r: x + box.r,
  t: y + box.t,
  b: y + box.b,
});

/** How wide a name draws, in px: measured in the window (device-map.tsx), told by its letters in a test */
export type MeasureName = (name: string, ring: Ring) => number;
const byLetters: MeasureName = (name, ring) => name.length * BAND_PX[ring].perChar;

/** A device's box around its point (the tile's middle), and whether its name takes two lines */
export function boxOf(name: string, when: string, ring: Ring, narrow: boolean, measure: MeasureName): Box & { lines: 1 | 2 } {
  const px = BAND_PX[ring];
  const tile = narrow ? px.narrowTile : px.tile;
  const nameW = measure(name, ring) + 8;
  const lines = nameW > px.nameW ? 2 : 1;
  const half = Math.max(tile, Math.min(nameW, px.nameW), when.length * WHEN_CHAR + 8) / 2;
  // tile, its gap, the name's line(s), a gap, when; a pile's tiles fan 13px right of its tile, inside its words' width
  return {
    l: -half,
    r: half,
    t: -tile / 2,
    b: tile / 2 + 8 + px.line + (lines - 1) * px.line2 + 4 + px.when,
    lines,
  };
}

/** A band, as drawn: from `inner` to `outer` around the computer, in plan units across (up and down they stretch with
    the plan's height: ry = r × h / 360). `arcs`: the radius of each arc its devices stand on. */
export type Band = {
  ring: Ring;
  inner: number;
  outer: number;
  arcs: number[];
  word: { x: number; y: number };
};
export type Placed = {
  pos: { x: number; y: number };
  ring: Ring;
  lines: 1 | 2;
} & ({ p: DeskDevice } | { pile: DeskDevice[]; all: DeskDevice[] });

/** A band's outline in plan units: its outer ellipse, then its inner one (drawn even-odd, the ring between them) */
export function bandPath(band: Band, h: number) {
  const k = h / PLAN.h;
  const ellipse = (r: number) => `M${PLAN.x - r} ${h / 2}a${r} ${r * k} 0 1 0 ${2 * r} 0a${r} ${r * k} 0 1 0 ${-2 * r} 0Z`;
  return ellipse(band.outer) + (band.inner > 0 ? ellipse(band.inner) : "");
}

type Try = {
  h: number;
  bands: Band[];
  placed: Placed[];
  over: number;
  overBy: number[];
};

/** Every device's place on a map drawn `width` px wide that may grow to `room` px tall, the bands, and how tall the
    plan grows. `hub`: the computer's name and counts, to keep their box clear. */
export function layoutRings(
  phones: readonly DeskDevice[],
  width: number,
  room = USUAL_ROOM,
  { measure = byLetters, hub = { name: "", stat: "" }, atLeast = 0 }: { measure?: MeasureName; hub?: { name: string; stat: string }; atLeast?: number } = {},
): { h: number; bands: Band[]; placed: Placed[] } {
  const by: DeskDevice[][] = [[], [], []];
  for (const p of phones) by[ringOf(p)].push(p);
  const lists = by.map(nearestFirst);
  const s = width / PLAN.w;
  const narrow = width < NARROW_BELOW;
  const maxH = Math.max(PLAN.h, Math.floor(room / s));
  const boxes = lists.map((list, i) => list.map((p) => boxOf(p.name, seenWords(p), i as Ring, narrow, measure)));
  const hubHalf = Math.max(HUB.half, (Math.max(hub.name.length * 8, hub.stat.length * WHEN_CHAR) + 8) / 2);
  const pitchOf = (i: number) => Math.max(BAND_PX[i].tile, ...boxes[i].map((b) => b.r - b.l)) + 2 * PAD;
  // across the map, from the computer's box to its right edge (px)
  const roomAcross = width - EDGE - PLAN.x * s - (hubHalf + PAD);
  // at a height, the bands and everyone's places for so many arcs to each band
  const tryAt = (h: number): ((cols: number[]) => Try) => {
    const H = h * s;
    const k = h / PLAN.h;
    const cx = PLAN.x * s;
    const cy = H / 2;
    const map: Box = {
      l: EDGE - PAD,
      r: width - EDGE + PAD,
      t: EDGE - PAD,
      b: H - EDGE + PAD,
    };
    const inside = (b: Box) => b.l >= map.l + PAD && b.r <= map.r - PAD && b.t >= map.t + PAD && b.b <= map.b - PAD;
    // the bands, out from the computer's box to the map's right edge, each as thick as it needs (px, across)
    const start = hubHalf + PAD;
    const reach = width - EDGE - cx;
    const pitch = boxes.map((list, i) => Math.max(BAND_PX[i].tile, ...list.map((b) => b.r - b.l)) + 2 * PAD);
    return (cols: number[]): Try => {
      const taken: Box[] = [
        {
          l: cx - hubHalf,
          r: cx + hubHalf,
          t: cy - HUB.tile / 2,
          b: cy + HUB.tile / 2 + HUB.below,
        },
      ];
      let t = cols.map((c, i) => (c ? c * pitch[i] : EMPTY_BAND));
      const total = t.reduce((a, b) => a + b, 0);
      // room left over goes to every band alike; still too thick, every band gives way alike
      t = total <= reach - start ? t.map((x) => x + (reach - start - total) / 3) : t.map((x) => (x * (reach - start)) / total);
      let r0 = start;
      const bands: Band[] = t.map((x, i) => {
        const inner = r0;
        r0 += x;
        const c = Math.max(1, cols[i]);
        const arcs = Array.from({ length: c }, (_, j) => inner + (x * (j + 0.5)) / c);
        // its word at its foot: where its middle meets the map's foot, or under its lowest point
        const mid = inner + x / 2;
        const footY = H - WORD.foot;
        const sin = (footY - cy) / (mid * k);
        const word = Math.abs(sin) <= 1 ? { x: cx + mid * Math.sqrt(1 - sin * sin), y: footY } : { x: cx, y: Math.min(footY, cy + mid * k + WORD.h) };
        const half = (RINGS[i].word.length * WORD.char) / 2;
        taken.push({
          l: word.x - half,
          r: word.x + half,
          t: word.y - WORD.h,
          b: word.y,
        });
        return {
          ring: i as Ring,
          inner: inner / s,
          outer: (inner + x) / s,
          arcs: arcs.map((a) => a / s),
          word: { x: word.x / s, y: word.y / s },
        };
      });
      // each band in turn, nearest the computer first; in a band, its first arc first, from above the computer round
      // to below it; a band of a few stands spread the way the first rings had them
      const placed: Placed[] = [];
      let over = 0;
      const overBy = [0, 0, 0];
      bands.forEach((band, i) => {
        const list = lists[i];
        if (!list.length) return;
        const ring = i as Ring;
        const point = (r: number, th: number) => ({
          x: cx + r * Math.cos((th * Math.PI) / 180),
          y: cy + r * k * Math.sin((th * Math.PI) / 180),
        });
        const mine: { n: number; x: number; y: number }[] = [];
        const fits = (n: number, q: { x: number; y: number }) => {
          const box = at(boxes[i][n], q.x, q.y);
          return inside(box) && !taken.some((m) => hits(m, box));
        };
        const keep = (n: number, q: { x: number; y: number }) => {
          taken.push(at(boxes[i][n], q.x, q.y));
          mine.push({ n, ...q });
        };
        // a few stand spread the way the first rings had them: at those heights, top to bottom, out on this band's arc;
        // drawn in toward the middle until they're inside the map and clear of everything
        const spread = () => {
          if (list.length > NAMED_ON_A_RING || band.arcs.length > 1) return false;
          const r = band.arcs[0] * s;
          const { span, one, r: was } = RINGS[i];
          const heightAt = (deg: number) => cy + was * s * k * Math.sin((deg * Math.PI) / 180);
          const onArc = (y: number) => ({ x: cx + r * Math.sqrt(Math.max(0, 1 - ((y - cy) / (r * k)) ** 2)), y });
          for (let f = 1; f >= 0.4; f -= 0.1) {
            const from = one + (span[0] - one) * f;
            const to = one + (span[1] - one) * f;
            const top = heightAt(from);
            const qs =
              list.length === 1 ? [onArc(heightAt(one))] : list.map((_, n) => onArc(top + ((heightAt(to) - top) * n) / (list.length - 1)));
            const clear = qs.every((q, n) => fits(n, q) && !qs.some((o, m) => m < n && hits(at(boxes[i][m], o.x, o.y), at(boxes[i][n], q.x, q.y))));
            if (clear) {
              qs.forEach((q, n) => keep(n, q));
              return true;
            }
          }
          return false;
        };
        if (!spread()) {
          let n = 0;
          for (const arc of band.arcs) {
            const r = arc * s;
            // a dry walk to see how far round this arc's share goes, then the same share centred on the arc's room
            const walk = (from: number, dry: boolean) => {
              const got: {
                n: number;
                th: number;
                q: { x: number; y: number };
              }[] = [];
              const seen: Box[] = [];
              let m = n;
              let last = from;
              for (let th = from; th <= TO; th += STEP) {
                const q = point(r, th);
                if (m < list.length) {
                  const box = at(boxes[i][m], q.x, q.y);
                  if (inside(box) && !taken.some((b) => hits(b, box)) && !seen.some((b) => hits(b, box))) {
                    seen.push(box);
                    got.push({ n: m++, th, q });
                  }
                } else if (dry) {
                  // past the last device: how much further round the arc stays open for it
                  const box = at(boxes[i][list.length - 1], q.x, q.y);
                  if (inside(box) && !taken.some((b) => hits(b, box)) && !seen.some((b) => hits(b, box))) last = th;
                }
              }
              return { got, last };
            };
            const dry = walk(FROM, true);
            if (!dry.got.length) continue;
            const all = n + dry.got.length >= list.length;
            const slack = all ? (dry.last - dry.got[dry.got.length - 1].th) / 2 : 0;
            const wet = slack > STEP ? walk(dry.got[0].th + slack, false) : dry;
            const use = wet.got.length === dry.got.length ? wet.got : dry.got;
            for (const g of use) keep(g.n, g.q);
            n += use.length;
            if (n >= list.length) break;
          }
        }
        // in order down the band: what it couldn't hold is a pile in its last place
        mine.sort((a, b) => a.n - b.n);
        const left = list.length - mine.length;
        over += left;
        overBy[i] = left;
        mine.forEach((m, j) => {
          const pos = { x: m.x / s, y: m.y / s };
          const lines = boxes[i][m.n].lines;
          if (left > 0 && j === mine.length - 1)
            placed.push({
              pile: list.slice(m.n),
              all: list,
              ring,
              pos,
              lines: 1,
            });
          else placed.push({ p: list[m.n], ring, pos, lines });
        });
      });
      return { h, bands, placed, over, overBy };
    };
  };
  // at a height: one arc to a band with anything in it; a band that can't hold its devices takes another arc across the
  // map, nearest band first, while the bands still fit the width; only then is it the height's turn
  const fitAt = (h: number): Try => {
    const pack = tryAt(h);
    const cols: number[] = lists.map((list) => (list.length ? 1 : 0));
    let got = pack(cols);
    const widthOf = (c: number[]) => c.reduce((a, n, i) => a + (n ? n * pitchOf(i) : EMPTY_BAND), 0);
    // take a change of arcs only when it names more
    const tryCols = (next: number[]) => {
      if (widthOf(next) > roomAcross) return false;
      const there = pack(next);
      if (there.over >= got.over) return false;
      next.forEach((c, j) => (cols[j] = c));
      got = there;
      return true;
    };
    for (let tries = 0; got.over > 0 && tries < 16; tries++) {
      const short = [0, 1, 2].filter((i) => got.overBy[i] > 0);
      // another arc to a band that can't hold its own, nearest band first
      if (short.some((i) => tryCols(cols.map((c, j) => (j === i ? c + 1 : c))))) continue;
      // else one from a band with room to spare, lent to one that's short
      const lent = short.some((i) => [0, 1, 2].some((j) => j !== i && cols[j] > 1 && tryCols(cols.map((c, m) => (m === i ? c + 1 : m === j ? c - 1 : c)))));
      if (!lent) break;
    }
    return got;
  };
  // the map's own height if that holds everyone, else the least that does, else the most it grows to, with piles
  // never shorter than `atLeast` (the map holds its height while it's looked at: a device removed doesn't pull the page up)
  const least = Math.min(maxH, Math.max(PLAN.h, Math.round(atLeast)));
  let best = fitAt(least);
  if (best.over > 0) {
    const top = fitAt(maxH);
    if (top.over > 0) best = top;
    else {
      let lo = least;
      let hi = maxH;
      best = top;
      while (hi - lo > 8) {
        const mid = Math.round((lo + hi) / 2);
        const got = fitAt(mid);
        if (got.over > 0) lo = mid;
        else ((hi = mid), (best = got));
      }
    }
  }
  return { h: best.h, bands: best.bands, placed: best.placed };
}
