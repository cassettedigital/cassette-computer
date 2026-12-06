/**
 * A moving account picture: a GIF someone uploaded as their picture.
 *
 * It is stored as two files side by side in the uploads bucket, the GIF as it came and its first frame as a JPEG:
 * `avatars/<user>/<id>.gif` and `avatars/<user>/<id>.still.jpg`. The account wears the still (users.image), so every
 * surface that draws a person's picture shows it exactly as it shows any photo, the phones, the hub and the menus
 * included. Only a featured spot (a writer's page, a piece's byline, the picker's own preview) asks for the moving
 * one, found by this naming rule. The founder, 2026-12-04: "only where it's featured ... Not in a row of comments."
 *
 * The picture server (services/media-edge, makeMoving) keeps it moving at every size, as an animated WebP, and
 * someone who has asked their device for less motion gets the still (the kit's <Picture still>).
 *
 * No database or server imports: the picker, the parts that draw a face and the presign route all use it.
 */

const STILL = ".still.jpg";
const MB = 1024 * 1024;

/**
 * What a moving picture may be once it is stored. Bytes: a long GIF is mostly repeated frames, and the picture server
 * reads up to 20 MB. Pixels: Cloudflare Images, which makes its sizes, takes an animation up to 50 million pixels with
 * every frame added up (a 480 pixel square GIF of 200 frames); past that it cannot make one.
 *
 * A GIF over either is made to fit in the picker before it goes up (avatar-gif-shrink.ts), never turned away (the
 * founder, 2026-12-04: "even if it compressed them slightly"): `side` is the longest side it is shrunk to, the size
 * a featured picture is drawn at on the sharpest screen (the 176 pixel preview, twice over, takes the 480 size).
 * `readable` is the most the picker will read to do it; past that it says so.
 */
export const MOVING_LIMITS = { bytes: 10 * MB, pixels: 50_000_000, side: 480, readable: 80 * MB } as const;

/** The two keys one moving picture is stored under. */
export function movingKeys(userId: string, id: string): { moving: string; still: string } {
  return { moving: `avatars/${userId}/${id}.gif`, still: `avatars/${userId}/${id}${STILL}` };
}

/** The moving picture beside a worn still, or null when the account wears anything else. */
export function movingOf(stored: string | null | undefined): string | null {
  const m = /^(.+\/avatars\/[^/?#]+\/[^/?#]+)\.still\.jpg$/.exec(stored?.trim() ?? "");
  return m ? `${m[1]}.gif` : null;
}

export type GifFacts = { frames: number; width: number; height: number };

/**
 * A GIF's frame count and size, read from its blocks without decoding a pixel (the same walk as the picture
 * server's gifFrames): a colour table's length is in the flags before it, every other block is a run of sub-blocks.
 * Null when it is not a GIF.
 */
export function gifFacts(b: Uint8Array): GifFacts | null {
  if (b.length < 13 || b[0] !== 0x47 || b[1] !== 0x49 || b[2] !== 0x46) return null;
  const table = (flags: number) => ((flags & 0x80) !== 0 ? 3 * (1 << ((flags & 0x07) + 1)) : 0);
  const skipSubBlocks = (i: number) => {
    while (i < b.length && b[i] !== 0) i += b[i] + 1;
    return i + 1;
  };
  let i = 13 + table(b[10]);
  let frames = 0;
  while (i < b.length) {
    if (b[i] === 0x2c) {
      frames++;
      i = skipSubBlocks(i + 10 + table(b[i + 9]) + 1);
    } else if (b[i] === 0x21) {
      i = skipSubBlocks(i + 2);
    } else {
      break;
    }
  }
  return { frames, width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
}

/** A GIF that fits goes up as it came; one over a limit is shrunk first. */
export function fitsAsIs(bytes: number, facts: GifFacts): boolean {
  return bytes <= MOVING_LIMITS.bytes && facts.frames * facts.width * facts.height <= MOVING_LIMITS.pixels;
}

/** How a GIF is shrunk: drawn with its longest side at `side`, keeping every `every`th frame. */
export type ShrinkStep = { side: number; every: number };

/**
 * The first try at shrinking a GIF: as large as a featured picture is drawn (never larger than it came), and as many
 * frames as keep it under nine tenths of the pixel limit, so the picture server can always make it move.
 */
export function firstShrink(facts: GifFacts): ShrinkStep {
  const side = Math.min(MOVING_LIMITS.side, Math.max(facts.width, facts.height));
  return { side, every: framesEvery(facts, side) };
}

/**
 * The next try, after one came out at `bytes`: smaller by as much as the bytes were over (a GIF's bytes go with its
 * pixels, so the side goes with their square root), with a tenth to spare; below 160 pixels it keeps half the frames
 * instead. Null when there is nothing left to try.
 */
export function nextShrink(facts: GifFacts, tried: ShrinkStep, bytes: number): ShrinkStep | null {
  const side = Math.floor(tried.side * Math.sqrt((0.9 * MOVING_LIMITS.bytes) / bytes));
  if (side >= 160 && side < tried.side) return { side, every: Math.max(tried.every, framesEvery(facts, side)) };
  if (tried.every * 2 >= facts.frames) return null;
  return { side: Math.max(120, Math.min(side, tried.side)), every: tried.every * 2 };
}

/** Every how-many-th frame to keep so a GIF drawn at `side` stays under nine tenths of the pixel limit. */
function framesEvery(facts: GifFacts, side: number): number {
  const s = side / Math.max(facts.width, facts.height, 1);
  const each = Math.max(1, Math.round(facts.width * s)) * Math.max(1, Math.round(facts.height * s));
  return Math.max(1, Math.ceil((facts.frames * each) / (0.9 * MOVING_LIMITS.pixels)));
}
