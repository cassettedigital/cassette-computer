/**
 * The kit's one arrival (round skeletons 2; the founder, 2026-12-09: "if a new song does come in, we do an animation to
 * slide the row to the side"): what is new comes in from the start side, `by` pixels, over the move token on the move
 * curve (--motion-move, --curve-move: motion, never a fade, the founder, 2026-11-17), and what it replaces leaves to the
 * other side on the same move (depart), so a change pushes the old along rather than cutting it. A shelf's new first
 * tiles are it (ShelfSection: the row moves along as many places as came in), and so is the dial's On now card when its
 * song changes. Nothing travels for reduced motion: the tokens are 0ms there, and the change happens in place. Each
 * returns its animations, so a caller can wait for them to finish ([] when nothing moves).
 */

/** The move curve as a function of time, read from its cubic-bezier (the kit's --curve-move). */
function curve(css: string): (x: number) => number {
  const n = /cubic-bezier\(([^)]+)\)/.exec(css)?.[1].split(",").map(Number);
  if (!n || n.length !== 4 || n.some(Number.isNaN)) return (x) => x;
  const [x1, y1, x2, y2] = n;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = X(t) - x;
      const d = dX(t);
      if (Math.abs(e) < 1e-6 || !d) break;
      t -= e / d;
    }
    return Y(Math.min(1, Math.max(0, t)));
  };
}

function timing(first: Element): { ms: number; easing: string } | null {
  if (typeof first.animate !== "function") return null;
  const cs = getComputedStyle(first);
  const ms = parseFloat(cs.getPropertyValue("--motion-move")) || 0;
  if (ms <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  return { ms, easing: cs.getPropertyValue("--curve-move").trim() || "ease-out" };
}

/** What's new comes in from the start side, `by` pixels, to its place. With `behind` (a left edge on the page), each
 *  comes out from behind it: nothing of it shows left of that edge as it moves (a shelf's tiles coming in from behind
 *  the one that filled a card catching up), its clip moving with it on the same curve. */
export function arrive(els: Element[], by: number, behind?: number): Animation[] {
  const t = els[0] ? timing(els[0]) : null;
  if (!t) return [];
  if (behind === undefined) return els.map((el) => el.animate([{ translate: `${-by}px 0` }, { translate: "0 0" }], { duration: t.ms, easing: t.easing }));
  const ease = curve(t.easing);
  const steps = 24;
  return els.map((el) => {
    const left = el.getBoundingClientRect().left;
    const frames = Array.from({ length: steps + 1 }, (_, k) => {
      const away = by * (1 - ease(k / steps));
      return { offset: k / steps, translate: `${-away}px 0`, clipPath: `inset(0 0 0 ${Math.max(0, behind - (left - away))}px)` };
    });
    return el.animate(frames, { duration: t.ms, easing: "linear" });
  });
}

/** What's replaced leaves toward the end side, `by` pixels, on the same move (it stays out until its caller drops it). */
export function depart(els: Element[], by: number): Animation[] {
  const t = els[0] ? timing(els[0]) : null;
  if (!t) return [];
  return els.map((el) => el.animate([{ translate: "0 0" }, { translate: `${by}px 0` }], { duration: t.ms, easing: t.easing, fill: "forwards" }));
}

/**
 * How a shelf's row moves when its tiles change (ShelfSection's `arrives`, round skeletons 2): the places the new tiles
 * at its front move it, and whether the first of them fills a card catching up (`promised`) where it stood, the rest
 * then coming in from behind it; -1 when a card catching up goes and the song behind it closes up into its place. Nothing moves unless the shelf asked for arrivals (Just played), on its first drawing
 * or its switch from waiting to its tiles, or when its version or page turned (`turn`): a turn comes in as a cascade,
 * never a slide (the founder, 2026-11-18; the navigator's hostile read of round 2: Discover's shelves slid as they turned).
 */
export function arrivals(
  was: { keys: string[]; promised: boolean; turn: unknown } | null,
  now: { keys: string[]; turn: unknown },
  opted: boolean,
): { places: number; filled: boolean } {
  if (!opted || !was || was.keys.length === 0 || was.turn !== now.turn) return { places: 0, filled: false };
  // a card catching up that ends on the song already behind it (the station still on the song last seen): nothing came,
  // the card goes, and the song glides into its place, the row closing up one place on the same move (never a snap)
  if (was.promised && !now.keys.includes(was.keys[0]) && now.keys[0] !== undefined && now.keys[0] === was.keys[1]) return { places: -1, filled: false };
  let came = 0;
  while (came < now.keys.length && !was.keys.includes(now.keys[came])) came++;
  const filled = was.promised && came > 0 && !now.keys.includes(was.keys[0]);
  return { places: Math.max(0, came - (filled ? 1 : 0)), filled };
}
