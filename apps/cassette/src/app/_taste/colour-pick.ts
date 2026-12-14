/**
 * How a record's colour is read off its cover (F3), one routine wherever it runs: the browser (colour.ts, from a canvas)
 * and the server that builds the record's page (colour-server.ts, from Skia's canvas, so the page carries its colour from
 * its first frame, board card 1451). The cover at the image ladder's smallest size, drawn into 24 by 24, then the
 * strongest hue family, weighted toward saturated mid-tones, pushed toward a poster palette: vivid enough to read as a
 * stripe, dark enough to hold up on cream. No directive: the server imports it too.
 */

import { IMAGE_RUNGS } from "@discovery/cassette-kit/images";
import { mediaUrl } from "@/lib/image-url";
import { ladderSrc } from "@/lib/images/picture";

/** The square the cover is drawn into before it is read. */
export const READ_SIZE = 24;

/** A cover at the ladder's size that holds `w` pixels (the original when the ladder cannot serve it). */
export const coverAt = (url: string, w = 120) => ladderSrc(url, IMAGE_RUNGS.find((r) => r >= w) ?? 1200) ?? mediaUrl(url);

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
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

export function hslToHex(h: number, s: number, l: number): string {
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

/** The colour in a cover's pixels (RGBA, READ_SIZE by READ_SIZE, as a canvas's getImageData gives them). */
export function pickColour(data: ArrayLike<number>): string {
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
