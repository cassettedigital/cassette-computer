"use client";

/**
 * A record's colour, one path for every page (F3): read off its cover in the browser, then brightened
 * once to read as an accent on the dark paper (accentOf: OK Computer is #79b4d8 wherever it shows), plus
 * one text-safe version of it, lifted until it reads at 4.5:1 on the paper (inkOf), for anything set in
 * the record's colour. A page sets the two as --accent-c and --accent-ink. On a page whose paper follows
 * the device (light or dark), accentVars writes both in a version for each paper: the light card stock
 * takes the same hue deepened, since a colour brightened for the dark reads washed out on cream.
 *
 * Covers are read at the image ladder's smallest size, which the edge lets any page read the pixels of
 * (docs/reference/CASSETTE_IMAGES.md), and cached per cover. A grey cover (saturation under 0.12), an unreadable one or none has no colour to give, so it
 * paints in the paper's ink, NO_COLOUR, and so does every record before its colour is read: its first paint is ink, then
 * its colour (the founder's D12 A, 2026-11-22: "Ink; brass for quotes"). Brass is only for other people's quoted words.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { IMAGE_RUNGS } from "@discovery/cassette-kit/images";
import { SYSTEM } from "@discovery/cassette-kit/scales";
import { mediaUrl } from "@/lib/image-url";
import { ladderSrc } from "@/lib/images/picture";

/** The paper's own light, for other people's quoted words only (D12); never a record's colour. */
export const BRASS = "#c9a25a";
/**
 * A record with no colour of its own, and every record before its colour is read: the paper's ink (D12). A CSS value,
 * the taste pages' --record-ink (generated from tokens.json: each paper's ink, chosen by the paper it sits on), so it
 * holds on whichever paper a part is drawn; the current text colour where a page has no taste roles.
 */
export const NO_COLOUR = "var(--record-ink, currentColor)";
/** Cassette's flat stock, the lighter of the two dark stocks, for contrast checks. */
const OWN = "#1c1914";
/** The light card stock, the darker of the two light stocks, for contrast checks on the light paper. */
const CREAM = "#f3eadb";
/** What coverColor resolves to when it cannot read a cover: counts as no colour. */
export const READ_FAILED = "#b53f27";

const cache = new Map<string, Promise<string>>();

/** A cover at the ladder's size that holds `w` pixels (the original when the ladder cannot serve it). */
export const coverAt = (url: string, w = 120) => ladderSrc(url, IMAGE_RUNGS.find((r) => r >= w) ?? 1200) ?? mediaUrl(url);

/**
 * One usable colour out of a cover, pushed toward a poster palette: vivid enough to read as a stripe,
 * dark enough to hold up on cream. READ_FAILED for no cover or any error.
 */
export function coverColor(url: string | null | undefined): Promise<string> {
  if (!url) return Promise.resolve(READ_FAILED);
  let p = cache.get(url);
  if (!p) {
    p = extract(url).catch(() => READ_FAILED);
    cache.set(url, p);
  }
  return p;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const hexToHsl = (hex: string) => rgbToHsl(...hexToRgb(hex));
const isHex = (hex: string | null | undefined): hex is string => !!hex && /^#[0-9a-f]{6}$/i.test(hex);

/** HSL saturation of a "#rrggbb" colour, 0..1. */
export function saturation(hex: string): number {
  if (!isHex(hex)) return 0;
  return hexToHsl(hex)[1];
}

/** The same hue, lifted to read as an accent on a near-black page. */
export function brighten(hex: string, l = 0.66): string {
  const [h, s, l0] = hexToHsl(hex);
  return hslToHex(h, s < 0.1 ? s : Math.max(s, 0.5), Math.max(l0, l));
}

/** The same hue, deepened to sit behind cream text. */
export function deepen(hex: string, l = 0.2): string {
  const [h, s] = hexToHsl(hex);
  return hslToHex(h, Math.min(1, s * 0.8 + 0.05), l);
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The record's accent: the cover's colour brightened for the dark paper; the paper's ink when it has none (D12). */
export function accentOf(hex: string | null | undefined): string {
  if (!isHex(hex) || hex.toLowerCase() === READ_FAILED || saturation(hex) < 0.12) return NO_COLOUR;
  return brighten(hex);
}

/** The accent made safe for type: lifted until it reads at 4.5:1 or better on the lighter of the two dark stocks. No
 *  colour stays the paper's ink, which reads on either paper. */
export function inkOf(accent: string): string {
  if (!isHex(accent)) return NO_COLOUR;
  const [h, s, l0] = hexToHsl(accent);
  let l = l0;
  let out = accent;
  for (let i = 0; i < 60 && contrast(out, OWN) < 4.5; i++) {
    l = Math.min(1, l + 0.015);
    out = hslToHex(h, s, l);
  }
  return out;
}

/** The accent on the light card stock: the same hue, deepened until it reads at `min` on it (3:1 for a
 *  stripe or a bar, 4.5:1 for type). */
function onCream(accent: string, min: number): string {
  const [h, s, l0] = hexToHsl(accent);
  let l = l0;
  let out = accent;
  for (let i = 0; i < 60 && contrast(out, CREAM) < min; i++) {
    l = Math.max(0, l - 0.015);
    out = hslToHex(h, s, l);
  }
  return out;
}


/**
 * The room behind a record (the kit's wash, tokens.json: the iPhone Now Playing's CoverTintMath.room): the cover's colour
 * at one steady strength, its hue with enough saturation to read as that colour, at a middle lightness both papers'
 * glass sits over. A grey cover takes the warm neutral room; an unreadable one, the neutral's. `base` is coverColor's.
 */
export function roomOf(base: string | null | undefined): string {
  const R = SYSTEM.wash.room;
  // a cover that can't be read stands in with the warm neutral (the iPhone's CoverTint.neutral), so its room is the same
  const from = !isHex(base) || base.toLowerCase() === READ_FAILED ? R.neutral : base;
  const [h, s] = hexToHsl(from);
  if (s < R.greyBelow) return hslToHex(R.greyHue, R.greySaturation, R.lightness);
  return hslToHex(h, Math.min(Math.max(s, R.saturationMin), R.saturationMax), R.lightness);
}

/** A record's colour (an accentOf result) as a page sets it, --accent-c and --accent-ink, each in a
 *  version for both papers (light-dark(), read where a part uses it). */
export function accentVars(accent: string): CSSProperties {
  if (!isHex(accent)) return { "--accent-c": NO_COLOUR, "--accent-ink": NO_COLOUR } as CSSProperties;
  const a = accent;
  return {
    "--accent-c": `light-dark(${onCream(a, 3)}, ${a})`,
    "--accent-ink": `light-dark(${onCream(a, 4.5)}, ${inkOf(a)})`,
  } as CSSProperties;
}

/** A cover the canvas may read: across origins, which the ladder allows (a same-origin drawn cover needs nothing). */
async function readable(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}

async function extract(url: string): Promise<string> {
  // the smallest size, else the original should the ladder not answer; a host that allows neither
  // has no colour to give (the paper's ink)
  const small = coverAt(url, 120);
  const img = await readable(small).catch((e) => (small === mediaUrl(url) ? Promise.reject(e) : readable(mediaUrl(url))));

  const size = 24;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return READ_FAILED;
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  // The strongest hue family wins, weighted toward saturated mid-tones.
  const bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  const all = { w: 0, r: 0, g: 0, b: 0 };
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    all.w += 1;
    all.r += r;
    all.g += g;
    all.b += b;
    const [h, s, l] = rgbToHsl(r, g, b);
    if (s < 0.2 || l < 0.1 || l > 0.9) continue;
    const w = s * (1 - Math.abs(l - 0.5));
    const bin = bins[Math.floor(h * 12) % 12];
    bin.w += w;
    bin.r += r * w;
    bin.g += g * w;
    bin.b += b * w;
  }
  const best = bins.reduce((a, c) => (c.w > a.w ? c : a));
  const src = best.w > 8 ? best : all;
  const [h, s0, l0] = rgbToHsl(src.r / src.w, src.g / src.w, src.b / src.w);
  const s = s0 > 0.12 ? Math.max(s0, 0.55) : s0 * 0.5;
  const l = Math.min(0.55, Math.max(0.28, l0));
  return hslToHex(h, s, l);
}

const tinies = new Map<string, Promise<string | null>>();

/**
 * The wash's light (the kit's wash.light: the iPhone Now Playing's AmbientBackdropCache.tiny): the cover drawn at 32px on
 * its long side and blurred by 8px at that size with its edges held (CIGaussianBlur over clampedToExtent there; three box
 * passes here, a Gaussian to the eye), as a picture the light stretches past its host. Drawn once per cover; null when
 * the cover can't be read, and the wash is then its room and glass alone, as the phone's is.
 */
export function coverTiny(url: string | null | undefined): Promise<string | null> {
  if (!url) return Promise.resolve(null);
  let p = tinies.get(url);
  if (!p) {
    p = makeTiny(url).catch(() => null);
    tinies.set(url, p);
  }
  return p;
}

async function makeTiny(url: string): Promise<string | null> {
  const L = SYSTEM.wash.light;
  const small = coverAt(url, 120);
  const img = await readable(small).catch((e) => (small === mediaUrl(url) ? Promise.reject(e) : readable(mediaUrl(url))));
  const long = Math.max(img.naturalWidth, img.naturalHeight) || 1;
  const w = Math.max(1, Math.round((L.downsample * img.naturalWidth) / long));
  const h = Math.max(1, Math.round((L.downsample * img.naturalHeight) / long));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  // three box passes of radius `blur` each way: a Gaussian of about that radius, every read past an edge held at the edge
  const r = Math.round(L.blur);
  const px = frame.data;
  const tmp = new Float32Array(px.length);
  const pass = (from: ArrayLike<number>, to: Float32Array | Uint8ClampedArray, across: boolean) => {
    const n = across ? w : h;
    const lines = across ? h : w;
    for (let line = 0; line < lines; line++) {
      for (let c = 0; c < 4; c++) {
        const at = (i: number) => {
          const k = Math.min(n - 1, Math.max(0, i));
          return ((across ? line * w + k : k * w + line) * 4) + c;
        };
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += from[at(i)];
        for (let i = 0; i < n; i++) {
          to[at(i)] = sum / (2 * r + 1);
          sum += from[at(i + r + 1)] - from[at(i - r)];
        }
      }
    }
  };
  for (let k = 0; k < 3; k++) {
    pass(px, tmp, true);
    pass(tmp, px, false);
  }
  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL("image/png");
}

/** A cover's light for the wash (coverTiny): null until it's made, or when it can't be. */
export function useCoverTiny(src: string | null | undefined): string | null {
  const [tiny, setTiny] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void coverTiny(src).then((t) => {
      if (live) setTiny(t);
    });
    return () => {
      live = false;
    };
  }, [src]);
  return tiny;
}

/** One cover's accent (the album page). The paper's ink until the read lands (D12: first paint is ink). */
export function useCoverAccent(src: string | null | undefined): string {
  const [accent, setAccent] = useState(NO_COLOUR);
  useEffect(() => {
    if (!src) {
      setAccent(NO_COLOUR);
      return;
    }
    let live = true;
    void coverColor(src).then((c) => {
      if (!live) return;
      setAccent(accentOf(c));
    });
    return () => {
      live = false;
    };
  }, [src]);
  return accent;
}

/**
 * A record's wash and accent from one read of its cover: the room behind it (roomOf) and its accent (accentOf). The room
 * starts as the unread cover's (the warm neutral) and takes the record's colour once it's read.
 */
export function useCoverWash(src: string | null | undefined): { room: string; accent: string } {
  const [read, setRead] = useState<{ room: string; accent: string }>(() => ({ room: roomOf(null), accent: NO_COLOUR }));
  useEffect(() => {
    if (!src) {
      setRead({ room: roomOf(null), accent: NO_COLOUR });
      return;
    }
    let live = true;
    void coverColor(src).then((c) => {
      if (live) setRead({ room: roomOf(c), accent: accentOf(c) });
    });
    return () => {
      live = false;
    };
  }, [src]);
  return read;
}

/**
 * Many covers' accents, keyed (the artist page), read only for the `keys` asked for: the lead record at
 * once, then each record as a person points at it or opens it. Reading a colour costs one small resized
 * copy of the cover, so a long list never reads them all. Each is accentOf(c), the same colour the
 * record's own page shows: NO_COLOUR (the paper's ink) for grey or unreadable covers.
 */
export function useCoverColours(items: Array<{ key: string; src: string | null | undefined }>, keys: Array<string | null | undefined>): Record<string, string> {
  const [colours, setColours] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const want = useCallback((key: string | null | undefined) => {
    if (!key || asked.current.has(key)) return;
    const item = itemsRef.current.find((i) => i.key === key);
    if (!item) return;
    asked.current.add(key);
    if (!item.src) {
      setColours((m) => ({ ...m, [key]: NO_COLOUR }));
      return;
    }
    void coverColor(item.src).then((c) => setColours((m) => ({ ...m, [key]: accentOf(c) })));
  }, []);

  const list = keys.filter(Boolean).join("|");
  useEffect(() => {
    list.split("|").forEach((k) => want(k));
  }, [list, want]);

  return colours;
}
