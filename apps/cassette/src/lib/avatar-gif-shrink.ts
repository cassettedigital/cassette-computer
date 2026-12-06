/**
 * Shrinking a GIF someone picked as their moving account picture until it fits what can be stored (lib/avatar-moving.ts):
 * the founder, 2026-12-04, "even if it compressed them slightly to do so efficiently". Until then a GIF over the
 * limits was turned away with a line of grey text, which read as the picker doing nothing at all.
 *
 * In the browser, in the picker, before anything is uploaded: every frame is played through as a browser would (each
 * frame drawn over the last, cleared or put back as the GIF says), drawn at the size a featured picture needs, and
 * written out again in the GIF's own colours. A long GIF keeps every second (third...) frame, each held as long as the
 * frames it stands for, so it runs at the same speed. Transparent stays transparent. Plain code, no canvas, so it
 * runs the same in a test.
 *
 * Only for a GIF over a limit: one that fits goes up exactly as it came. Loaded only when one is picked (the picker
 * imports it on demand), so no page pays for it otherwise.
 */

import { decompressFrame, parseGIF, type ParsedGif } from "gifuct-js";
import * as gifencModule from "gifenc";
import { MOVING_LIMITS, firstShrink, nextShrink, type GifFacts, type ShrinkStep } from "./avatar-moving";

// the site's bundle reads gifenc's own modules and gets its functions by name; Node (the tests) reads its plain
// build, where they all sit under `default`
const { GIFEncoder, quantize } = ("GIFEncoder" in gifencModule ? gifencModule : (gifencModule as unknown as { default: typeof gifencModule }).default);

type GifFrame = Extract<ParsedGif["frames"][number], { image: unknown }>;

/** The GIF made to fit, or null when no smaller size would (or the browser can't draw it). */
export async function shrinkGif(bytes: Uint8Array, facts: GifFacts): Promise<Blob | null> {
  const parsed = parseGIF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const frames = parsed.frames.filter((f): f is GifFrame => "image" in f);
  if (frames.length === 0) return null;
  let step: ShrinkStep | null = firstShrink({ ...facts, frames: frames.length });
  for (let tries = 0; step && tries < 6; tries++) {
    const made = await encode(parsed, frames, step);
    if (made instanceof Blob) return made;
    if (made === null) return null;
    step = nextShrink({ ...facts, frames: frames.length }, step, made);
  }
  return null;
}

/** One try: the GIF at `step`, or about how many bytes it would have come to when that is over the limit. */
async function encode(parsed: ParsedGif, frames: GifFrame[], step: ShrinkStep): Promise<Blob | number | null> {
  const W = parsed.lsd.width;
  const H = parsed.lsd.height;
  const s = step.side / Math.max(W, H);
  const w = Math.max(1, Math.round(W * s));
  const h = Math.max(1, Math.round(H * s));

  // the picture as a browser would show it after each frame
  const shown = new Uint8ClampedArray(W * H * 4);
  let saved: Uint8ClampedArray | null = null;
  let prev: { disposal: number; top: number; left: number; width: number; height: number } | null = null;
  const delays = frames.map((f) => (f.gce?.delay || 10) * 10);
  const kept = Math.ceil(frames.length / step.every);
  const { palette, see } = coloursOf(parsed, frames);
  const match = matcher(palette, see);
  const gif = GIFEncoder();
  let written = 0;
  let rested = performance.now();

  for (let i = 0; i < frames.length; i++) {
    const frame = decompressFrame(frames[i]!, parsed.gct, true);
    if (!frame) continue;
    // what the last frame asked for once it had been shown: cleared to nothing, or the picture before it put back
    if (prev?.disposal === 2) clearRect(shown, W, H, prev);
    else if (prev?.disposal === 3 && saved) shown.set(saved);
    if (frame.disposalType === 3) saved = shown.slice();
    drawPatch(shown, W, H, frame.patch, frame.dims);
    prev = { disposal: frame.disposalType ?? 0, ...frame.dims };

    if (i % step.every !== 0) continue;
    const index = match(scaleDown(shown, W, H, w, h));
    const delay = delays.slice(i, i + step.every).reduce((a, b) => a + b, 0);
    // every frame is the whole picture, so each clears the last away (else the last shows through a see-through one);
    // the colours go once, with the first
    gif.writeFrame(index, w, h, { ...(written === 0 ? { palette } : {}), delay, transparent: see >= 0, transparentIndex: Math.max(see, 0), dispose: 2 });
    written++;

    // over already, or a fifth of the way in and plainly heading over: stop, and say about how big all of it would be
    const so = gif.bytesView().length;
    const all = Math.round((so / written) * kept);
    if (so > MOVING_LIMITS.bytes || (written >= 12 && written >= kept / 5 && all > MOVING_LIMITS.bytes * 1.1)) return all;
    // let the page draw (the picker says what it is doing) every so often
    if (performance.now() - rested > 60) {
      await breathe();
      rested = performance.now();
    }
  }
  gif.finish();
  const out = gif.bytes();
  if (out.length > MOVING_LIMITS.bytes) return out.length;
  return new Blob([out as BlobPart], { type: "image/gif" });
}

/**
 * A moment for the page to draw. A message to itself rather than a timer: a tab in the background holds every timer
 * for a second, which made a 160 frame GIF take minutes (2026-12-04); messages aren't held.
 */
function breathe(): Promise<void> {
  return new Promise((done) => {
    const line = new MessageChannel();
    line.port1.onmessage = () => {
      line.port1.close();
      done();
    };
    line.port2.postMessage(null);
  });
}

function clearRect(px: Uint8ClampedArray, W: number, H: number, r: { top: number; left: number; width: number; height: number }) {
  for (let y = Math.max(0, r.top); y < Math.min(H, r.top + r.height); y++) {
    px.fill(0, (y * W + Math.max(0, r.left)) * 4, (y * W + Math.min(W, r.left + r.width)) * 4);
  }
}

/** A frame's pixels over the picture so far; where the frame is see-through, what was there shows. */
function drawPatch(px: Uint8ClampedArray, W: number, H: number, patch: Uint8ClampedArray, d: { top: number; left: number; width: number; height: number }) {
  for (let y = 0; y < d.height; y++) {
    const py = d.top + y;
    if (py < 0 || py >= H) continue;
    for (let x = 0; x < d.width; x++) {
      const qx = d.left + x;
      if (qx < 0 || qx >= W) continue;
      const from = (y * d.width + x) * 4;
      if (patch[from + 3] === 0) continue;
      const to = (py * W + qx) * 4;
      px[to] = patch[from]!;
      px[to + 1] = patch[from + 1]!;
      px[to + 2] = patch[from + 2]!;
      px[to + 3] = 255;
    }
  }
}

/**
 * The picture at w by h (never larger), each new pixel the average of the ones it covers, see-through ones counted as
 * see-through. In plain code rather than a canvas: reading a canvas back every frame went through the graphics card
 * and took about a second a frame (2026-12-04), where this takes a few milliseconds.
 */
function scaleDown(px: Uint8ClampedArray, W: number, H: number, w: number, h: number): Uint8ClampedArray {
  if (w === W && h === H) return px.slice();
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * H) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * H) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * W) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * W) / w));
      let r = 0, g = 0, b = 0, seen = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0, at = (sy * W + x0) * 4; sx < x1; sx++, at += 4) {
          if (px[at + 3] === 0) continue;
          r += px[at]!;
          g += px[at + 1]!;
          b += px[at + 2]!;
          seen++;
        }
      }
      const to = (y * w + x) * 4;
      const all = (y1 - y0) * (x1 - x0);
      if (seen) {
        out[to] = r / seen;
        out[to + 1] = g / seen;
        out[to + 2] = b / seen;
      }
      out[to + 3] = (255 * seen) / all;
    }
  }
  return out;
}

/**
 * One set of colours for the whole GIF: its own (a GIF carries at most 256 a set, and most have one set for every
 * frame), or, when its frames bring sets of their own, the 255 that best stand for all of them; and a see-through one
 * after them when any frame has see-through parts. Working out new colours for every frame instead took about a tenth
 * of a second a frame (2026-12-04).
 */
function coloursOf(parsed: ParsedGif, frames: GifFrame[]): { palette: number[][]; see: number } {
  const all = new Map<number, number[]>();
  const add = (table: number[][] | undefined) => table?.forEach(([r = 0, g = 0, b = 0]) => all.set((r << 16) | (g << 8) | b, [r, g, b]));
  if (parsed.lsd.gct.exists) add(parsed.gct);
  for (const f of frames) if (f.image.descriptor.lct.exists) add((f.image as { lct?: number[][] }).lct);
  let palette = [...all.values()];
  if (palette.length > 255) {
    const rgba = new Uint8Array(palette.length * 4);
    palette.forEach(([r, g, b], i) => rgba.set([r!, g!, b!, 255], i * 4));
    palette = quantize(rgba, 255, { format: "rgb565" }).map((c) => c.slice(0, 3));
  }
  if (palette.length === 0) palette = [[0, 0, 0]];
  const clear = frames.some((f) => f.gce?.extras?.transparentColorGiven);
  return { palette, see: clear ? palette.push([0, 0, 0]) - 1 : -1 };
}

/**
 * Each pixel to its nearest colour, remembered across frames (by its colour to five or six bits a channel), so a
 * colour is matched once for the whole GIF. Mostly see-through pixels go to the see-through colour.
 */
function matcher(palette: number[][], see: number): (rgba: Uint8ClampedArray) => Uint8Array {
  const known = new Int16Array(1 << 16).fill(-1);
  const colours = see >= 0 ? see : palette.length;
  const nearest = (r: number, g: number, b: number) => {
    let best = 0;
    let far = Infinity;
    for (let c = 0; c < colours; c++) {
      const p = palette[c]!;
      const d = (p[0]! - r) ** 2 + (p[1]! - g) ** 2 + (p[2]! - b) ** 2;
      if (d < far) {
        far = d;
        best = c;
      }
    }
    return best;
  };
  return (rgba) => {
    const out = new Uint8Array(rgba.length >> 2);
    for (let i = 0, p = 0; p < out.length; i += 4, p++) {
      if (see >= 0 && rgba[i + 3]! < 128) {
        out[p] = see;
        continue;
      }
      const key = ((rgba[i]! >> 3) << 11) | ((rgba[i + 1]! >> 2) << 5) | (rgba[i + 2]! >> 3);
      let c = known[key]!;
      if (c < 0) known[key] = c = nearest(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
      out[p] = c;
    }
    return out;
  };
}
