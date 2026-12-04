/**
 * Draws a letter sticker on a canvas: the person's initial, built like the Y2K stickers.
 *
 * The build is the same for everyone (an ink outline, depth stepping down and right, a pale die-cut edge,
 * a soft shadow); what varies per look is the face, the colourway and the fill. The letter is sized and
 * centred from its pixels, not its font box: the whole sticker (letter + depth + edge) is drawn off
 * screen, its coverage, centre of mass and furthest pixel are measured, and it is moved until it sits in
 * the middle, nothing comes near the circle's edge, and its weight sits close to every other letter's.
 *
 * Nothing here is stored per person except the finished picture: the picker draws looks live, and the one
 * a person wears is saved once as an image (toBlob) by POST /api/account/avatar/letter. So this file can keep
 * changing without touching anyone's avatar.
 *
 * Coordinates are a 100-unit square throughout, scaled to the canvas.
 */

import { faceFor, type LetterFace } from "./faces";

/** Fill, line, depth, inline cream: the stickers' own pairings. */
export const LETTER_COLOURWAYS: readonly (readonly [string, string, string, string])[] = [
  ["#a31f4f", "#5e0f2c", "#6e1236", "#f6e4cc"],
  ["#5ea3de", "#1f2733", "#2f6aa8", "#f6ecd8"],
  ["#f07a3a", "#2a1d17", "#b8461d", "#fbe3c6"], // skin-exempt: sticker artwork, saved into a picture
  ["#f7aaa6", "#3f86c8", "#e07c80", "#fff3ea"],
  ["#cfe8e0", "#2a8fc0", "#8cc4c2", "#ffffff"],
  ["#f3b62c", "#0f7d46", "#c98a12", "#fff2cf"],
  ["#e8483a", "#2a1d17", "#a92b22", "#fde0d4"],
  ["#c8b6e8", "#6a4aa2", "#9a82cf", "#fbf5ff"],
  ["#2f9a8f", "#1c2b29", "#1d6b63", "#e9f6ee"],
];

export type LetterFill = "flat" | "fade" | "dither" | "speck";
export const LETTER_FILLS: readonly LetterFill[] = ["flat", "fade", "dither", "speck"];

export type LetterLook = { face: string; colourway: number; fill: LetterFill };

const EDGE = "#fbf3e6";
const SHIFT_X = -2.5;
const SHIFT_Y = -3;
const TARGET_COVER = 0.42;
const STRENGTH = 0.6; // how far each letter moves toward the common weight (1 = all the way)
const R_SAFE = 44.5;

/** The build's thicknesses. Saved pictures use the mid set, tuned for the 30 to 64px places avatars live. */
type Build = { lw: number; depth: number; edge: number; inline: boolean };
const BUILD_SAVED: Build = { lw: 7, depth: 4, edge: 18, inline: false };
const BUILD_LARGE: Build = { lw: 5.5, depth: 6, edge: 12.5, inline: true };

type Place = { fs: number; x: number; y: number };

function font(face: LetterFace, fs: number) {
  return `400 ${fs}px ${face.family}`;
}

let measureCanvas: HTMLCanvasElement | null = null;
function measureCtx(): CanvasRenderingContext2D {
  if (!measureCanvas) {
    measureCanvas = document.createElement("canvas");
    measureCanvas.width = measureCanvas.height = 200;
  }
  return measureCanvas.getContext("2d", { willReadFrequently: true })!;
}

/** First guess from the glyph's own box: fit it into 56 x 54 and inside a 70-unit diagonal. */
function boxPlace(ctx: CanvasRenderingContext2D, face: LetterFace, letter: string): Place {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = font(face, 100);
  const m = ctx.measureText(letter);
  ctx.restore();
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const s = Math.min(54 / h, 56 / w, 70 / Math.hypot(w, h));
  const cx = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
  const cy = (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2;
  return { fs: 100 * s, x: 50 - cx * s, y: 50 - cy * s };
}

/** The die-cut silhouette's coverage, centre of mass, outer box centre and furthest pixel. */
function measure(face: LetterFace, letter: string, p: Place, b: Build) {
  const ctx = measureCtx();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 200, 200);
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.translate(SHIFT_X, SHIFT_Y);
  ctx.font = font(face, p.fs);
  ctx.lineJoin = "round";
  ctx.lineWidth = b.edge;
  ctx.fillStyle = ctx.strokeStyle = "#000";
  for (let d = b.depth; d >= 0; d -= 0.5) {
    ctx.strokeText(letter, p.x + d * 0.8, p.y + d);
    ctx.fillText(letter, p.x + d * 0.8, p.y + d);
  }
  const a = ctx.getImageData(0, 0, 200, 200).data;
  let n = 0, sx = 0, sy = 0, x0 = 200, x1 = 0, y0 = 200, y1 = 0, rmax = 0;
  for (let y = 0; y < 200; y++) {
    for (let x = 0; x < 200; x++) {
      if (a[(y * 200 + x) * 4 + 3]! > 127) {
        n++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        const r = Math.hypot(x + 0.5 - 100, y + 0.5 - 100) / 2;
        if (r > rmax) rmax = r;
      }
    }
  }
  if (n === 0) return null;
  return {
    cover: n / 4 / (Math.PI * 2500),
    ox: 0.6 * (sx / n / 2) + 0.4 * ((x0 + x1 + 1) / 4),
    oy: 0.6 * (sy / n / 2) + 0.4 * ((y0 + y1 + 1) / 4),
    rmax,
  };
}

const placeCache = new Map<string, Place>();

function place(face: LetterFace, letter: string, b: Build): Place {
  const key = `${face.id}:${letter}:${b.depth}`;
  const hit = placeCache.get(key);
  if (hit) return hit;
  let p = boxPlace(measureCtx(), face, letter);
  const first = measure(face, letter, p, b);
  if (!first) return p;
  const goal = Math.pow(TARGET_COVER, STRENGTH) * Math.pow(first.cover, 1 - STRENGTH);
  for (let i = 0; i < 5; i++) {
    const m = measure(face, letter, p, b);
    if (!m) break;
    const k = Math.min(Math.sqrt(goal / m.cover), R_SAFE / m.rmax);
    p = { fs: p.fs * k, x: m.ox + (p.x - m.ox) * k, y: m.oy + (p.y - m.oy) * k };
    const c = measure(face, letter, p, b);
    if (!c) break;
    p = { ...p, x: p.x + 50 - c.ox, y: p.y + 50 - c.oy };
  }
  placeCache.set(key, p);
  return p;
}

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lightness(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
}

/** Dots that grow from nothing near the top to heavy at the bottom. */
function halftone(ctx: CanvasRenderingContext2D, colour: string, maxR: number, step: number, start: number, alpha: number) {
  ctx.fillStyle = colour;
  ctx.globalAlpha = alpha;
  for (let y = -10, row = 0; y < 110; y += step, row++) {
    for (let x = (row % 2 ? step / 2 : 0) - 10; x < 110; x += step) {
      const t = Math.min(1, Math.max(0, (y - start) / (100 - start)));
      const r = t * maxR;
      if (r > 0.25) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Draw `letter` in `look` onto `canvas` (square, any pixel size), transparent around the sticker.
 * `large` turns on the detail that only reads big (the cream inline, deeper depth); saved pictures leave it off.
 */
export function drawLetter(canvas: HTMLCanvasElement, letter: string, look: LetterLook, large = false) {
  const face = faceFor(look.face, letter);
  const b = large ? BUILD_LARGE : BUILD_SAVED;
  const [fi, li, de, inl] = LETTER_COLOURWAYS[look.colourway % LETTER_COLOURWAYS.length]!;
  const p2 = LETTER_COLOURWAYS[(look.colourway + 3) % LETTER_COLOURWAYS.length]![0];
  const p = place(face, letter, b);
  const px = canvas.width;
  const S = px / 100;

  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, px, px);
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.translate(SHIFT_X, SHIFT_Y);
  ctx.font = font(face, p.fs);
  ctx.lineJoin = "round";

  const at = (dx: number, dy: number, paint: (x: number, y: number) => void) => paint(p.x + dx, p.y + dy);
  const solid = (colour: string, width: number) => (x: number, y: number) => {
    ctx.fillStyle = ctx.strokeStyle = colour;
    if (width > 0) {
      ctx.lineWidth = width;
      ctx.strokeText(letter, x, y);
    }
    ctx.fillText(letter, x, y);
  };

  // shadow, then the die-cut edge, the ink line and the depth, back to front
  ctx.globalAlpha = 0.18;
  at(b.depth * 0.8 + 1.5, b.depth + 2, solid("#000", b.edge));
  ctx.globalAlpha = 1;
  for (let d = b.depth; d >= 0; d -= 0.5) at(d * 0.8, d, solid(EDGE, b.edge));
  for (let d = b.depth; d >= 0; d -= 0.5) at(d * 0.8, d, solid(li, b.lw));
  for (let d = b.depth; d > 0; d -= 0.5) at(d * 0.8, d, solid(de, 0));

  // the face of the letter, with its fill, drawn off screen and cut to the letter's shape
  const face2 = document.createElement("canvas");
  face2.width = face2.height = px;
  const f = face2.getContext("2d")!;
  f.setTransform(S, 0, 0, S, 0, 0);
  f.translate(SHIFT_X, SHIFT_Y);
  if (look.fill === "fade") {
    const g = f.createLinearGradient(0, 20, 0, 80);
    g.addColorStop(0, fi);
    g.addColorStop(1, p2);
    f.fillStyle = g;
  } else {
    f.fillStyle = fi;
  }
  f.fillRect(-10, -10, 120, 120);
  if (look.fill === "dither") {
    if (lightness(fi) > 0.62) halftone(f, li, 3.2, 6, 15, 0.8);
    else halftone(f, inl, 3.2, 6, 15, 1);
  } else if (look.fill === "speck") {
    const r = seeded(letter.charCodeAt(0) * 13 + look.colourway);
    const colours = [li, inl, p2];
    for (let i = 0; i < 46; i++) {
      f.fillStyle = colours[i % 3]!;
      f.beginPath();
      f.arc(r() * 100, r() * 100, 1.1 + r() * 1.5, 0, Math.PI * 2);
      f.fill();
    }
  }
  if (b.inline) {
    f.lineJoin = "round";
    f.font = font(face, p.fs);
    f.strokeStyle = inl;
    f.lineWidth = 7.4;
    f.strokeText(letter, p.x, p.y);
    f.strokeStyle = look.fill === "flat" ? fi : "rgba(0,0,0,0)";
    f.lineWidth = 5;
    if (look.fill === "flat") f.strokeText(letter, p.x, p.y);
  }
  f.globalCompositeOperation = "destination-in";
  f.font = font(face, p.fs);
  f.fillStyle = "#000";
  f.fillText(letter, p.x, p.y);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(face2, 0, 0);
}

/** The person's initial, A to Z, or null when their name and email start with something else. */
export function initialOf(name: string | null | undefined, email: string | null | undefined): string | null {
  for (const s of [name, email]) {
    const c = s?.trim().charAt(0).toUpperCase();
    if (c && c >= "A" && c <= "Z") return c;
  }
  return null;
}

/** The finished picture a person keeps: 512px, transparent around the sticker. WebP where the browser
 *  can make one (Chrome, Firefox), PNG elsewhere (Safari). */
export async function letterPicture(letter: string, look: LetterLook): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  drawLetter(c, letter, look);
  const webp = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/webp", 0.92));
  if (webp && webp.type === "image/webp") return webp;
  const png = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
  if (!png) throw new Error("Couldn't draw that letter.");
  return png;
}
