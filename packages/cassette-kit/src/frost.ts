/**
 * The light frost's numbers (tokens.json wash, card #1879; the founder, 2026-12-19: "B, light frost"): what the ground
 * under words on the wash is, pixel by pixel, and the record's ink that reads on it. One file for the web's wash
 * (Ambient, through the app's useCoverFrost), the check that holds every word on it to the floor (frost.test.ts), and
 * the numbers the phones copy (CoverTint.frostText on the iPhone, CoverTint.frostText on Android).
 *
 * The ground: the wash's light (the cover drawn tiny, its colours lifted by wash.light.saturate, at its strength over the
 * paper) under the frost (the play key's paper glass wash colour, at its body or its foot). The ink: the record's colour
 * moved along its own hue, deeper on the light paper and lighter on the dark, until it reads wash.frost.ink to 1 over
 * every pixel of that ground; the paper's ink when no step of its hue can.
 */
import { SYSTEM } from "./system.generated";

export type Rgb = readonly [number, number, number];
export type Paper = "light" | "dark";

const W = SYSTEM.wash;
/** The paper under the light, where the light is thinner than whole (a paused record's): each paper's base. */
const BASE: Record<Paper, string> = W.frost.base;
/** The paper's own ink, the ink a record with no step of its hue that reads takes. */
export const FROST_PAPER_INK: Record<Paper, string> = W.frost.paperInk;

const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const hexOf = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lum = (c: Rgb) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
/** The contrast of two colours, WCAG's ratio. */
export const ratio = (a: Rgb, b: Rgb) => {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** CSS saturate(s) on one colour (the filter's own matrix), clamped. */
function saturate(c: Rgb, s: number): Rgb {
  const [r, g, b] = c;
  const k = (v: number) => Math.min(255, Math.max(0, v));
  return [
    k((0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b),
    k((0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b),
    k((0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b),
  ];
}

/** A drawn picture's pixels (RGBA, as getImageData gives them) as colours. */
export function lightsOf(data: ArrayLike<number>): Rgb[] {
  const out: Rgb[] = [];
  for (let i = 0; i + 2 < data.length; i += 4) out.push([data[i], data[i + 1], data[i + 2]]);
  return out;
}

/**
 * The ground under words on the frost, one colour per pixel of the light: `at` the frost's body (where the names sit)
 * or its foot (where the small words sit, the player's keys and times); `playing` the light at its full strength, else
 * its paused one over the paper. No light (a cover not read yet, or none): the frost over the paper alone.
 */
export function frostGrounds(
  lights: readonly Rgb[] | null,
  paper: Paper,
  { at = "body", playing = true, lift, sheen = false }: { at?: "body" | "foot"; playing?: boolean; lift?: number; sheen?: boolean } = {},
): Rgb[] {
  const glass = rgbOf(W.frost.wash[paper]);
  const a = W.frost[paper][at];
  const base = rgbOf(BASE[paper]);
  const share = lift ?? frostLift(lights, paper);
  const strength = (playing ? W.light.playing : W.light.paused) * (1 - share);
  const under = lights && lights.length ? lights.map((l) => saturate(l, W.light.saturate).map((v, k) => strength * v + (1 - strength) * base[k]) as unknown as Rgb) : [base];
  const shine = sheen ? W.frost.sheen[paper] : 0;
  return under.map((u) => u.map((v, k) => shine * 255 + (1 - shine) * (a * glass[k] + (1 - a) * v)) as unknown as Rgb);
}

/**
 * Every ground words on the frost can meet, at `at`: playing and paused; at the body, under the glass's sheen at its
 * brightest and clear of it (the sheen's white lifts the dark paper's ground, so it is the worst case there; on the light
 * paper, the clear glass is). The foot is clear of the sheen: it fades out at 52% of its line (--play-glass-sheen-stop),
 * before the foot begins (footFrom, 58%).
 */
function everyGround(lights: readonly Rgb[] | null, paper: Paper, at: "body" | "foot" = "body"): Rgb[] {
  const lift = frostLift(lights, paper);
  const sheens = at === "body" ? [true, false] : [false];
  return [true, false].flatMap((playing) => sheens.flatMap((sheen) => frostGrounds(lights, paper, { at, playing, lift, sheen })));
}

/**
 * On the light paper, the share of the paper laid over a dark light, under the frost (the design director, 2026-12-19:
 * a near-black cover under a 68% frost drew a flat mid-grey card; "a black cover gives a light card with the cover sitting
 * in it"): the least share, in steps of 0.02, that brings the frost's body, playing, to wash.frost.light.ground relative
 * luminance on average. 0 on the dark paper, and for any light already that pale. The web lays it as --frost-paper
 * (frostLiftColour); the phones lay the same share of the paper over their light.
 */
export function frostLift(lights: readonly Rgb[] | null, paper: Paper): number {
  const ground = paper === "light" ? W.frost.light.ground : 0;
  if (!ground || !lights || !lights.length) return 0;
  for (let i = 0; i < 48; i++) {
    const g = frostGrounds(lights, paper, { lift: i / 50 });
    if (g.reduce((n, c) => n + lum(c), 0) / g.length >= ground) return i / 50;
  }
  return 0.96;
}

/** The lift as the colour the web lays between the light and the frost: the light paper's base at that share; none on the dark. */
export function frostLiftColour(share: number): string {
  if (!(share > 0)) return "transparent";
  return `light-dark(${BASE.light.toLowerCase()}${Math.round(share * 255).toString(16).padStart(2, "0")}, transparent)`;
}

/** The lowest contrast `text` reads at over the frost's ground: one state when `opts` names it, else every state (everyGround). */
export function frostContrast(text: string, lights: readonly Rgb[] | null, paper: Paper, opts?: { at?: "body" | "foot"; playing?: boolean; sheen?: boolean }): number {
  const c = rgbOf(text);
  const grounds = opts && (opts.playing !== undefined || opts.sheen !== undefined) ? frostGrounds(lights, paper, opts) : everyGround(lights, paper, opts?.at);
  return Math.min(...grounds.map((g) => ratio(c, g)));
}

function hsl(c: Rgb): [number, number, number] {
  const [r, g, b] = c.map((v) => v / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6 : mx === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6;
  return [h, s, l];
}
function rgb(h: number, s: number, l: number): Rgb {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/**
 * The record's ink on the frost: `accent` (the record's one colour, accentOf's, "#rrggbb", the same start on both papers)
 * moved along its hue a step at a time, deeper on the light paper and lighter on the dark, until it reads wash.frost.ink
 * to 1 over every pixel of the frost's body, playing and paused, under the sheen and clear of it (everyGround: a paused
 * light sinks toward the paper, so a bright light reads differently paused); the paper's ink when none does. `lights` the light's pixels (lightsOf), null before
 * the light is drawn.
 */
export function frostInk(accent: string, lights: readonly Rgb[] | null, paper: Paper): string {
  const grounds = everyGround(lights, paper);
  const [h, s, l0] = hsl(rgbOf(accent));
  for (let i = 0, l = l0; i <= 100; i++) {
    const c = rgb(h, s, l);
    if (grounds.every((g) => ratio(c, g) >= W.frost.ink)) return hexOf(c);
    l = paper === "light" ? Math.max(0, l - 0.01) : Math.min(1, l + 0.01);
  }
  return FROST_PAPER_INK[paper];
}
