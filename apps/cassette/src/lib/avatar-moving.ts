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
 * What a moving picture may be. Bytes: a long GIF is mostly repeated frames, and the picture server reads up to
 * 20 MB. Pixels: Cloudflare Images, which makes its sizes, takes an animation up to 50 million pixels with every
 * frame added up (a 480 pixel square GIF of 200 frames); past that it cannot make one, so the picker says so first.
 */
export const MOVING_LIMITS = { bytes: 10 * MB, pixels: 50_000_000 } as const;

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

/** Why a GIF can't be a moving picture, in the picker's words, or null when it can. */
export function movingRefusal(bytes: number, facts: GifFacts): string | null {
  if (bytes > MOVING_LIMITS.bytes) return `That GIF is over ${MOVING_LIMITS.bytes / MB} MB. Try a shorter one.`;
  if (facts.frames * facts.width * facts.height > MOVING_LIMITS.pixels) return "That GIF is too long. Try a shorter one.";
  return null;
}
