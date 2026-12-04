// @ts-nocheck
/**
 * The avatar heads' drawing engine: the parts (head shapes, hair, eyes, hats, faces, ears) and the lab that composes
 * them into one SVG and checks the result the way a person would look at it (renders each layer to a mask and
 * measures gaps, crowding, colours that vanish). Built and tuned in a design sitting (2026-11-26/27) as plain browser
 * scripts; kept as they were and run here once, on first use: in the browser (the picker), or on the server with its
 * own canvas (a new account's face, new-face.ts). The checker needs a canvas either way.
 *
 * Every size is in units of the skull's radius, so the parts move with the head. Shapes are circles, rings and
 * straight runs with round corners; no freehand curves.
 */
let engine = null;
/**
 * Where the engine draws to measure: a canvas of a size, and an SVG turned into something a canvas can draw. The
 * browser's own by default; the server passes its own (lib/avatar-heads/new-face.ts, @napi-rs/canvas), so the checker
 * runs the same there. The first caller sets it.
 */
const BROWSER = {
  canvas: (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
  image: async (svg) => { const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode(); return img; },
};
/** What the engine needs to measure: a canvas it can draw on and read back, and an SVG made drawable. */
export type HeadEnv = { canvas: (w: number, h?: number) => any; image: (svg: string) => Promise<any> };
export function headEngine(env: HeadEnv = BROWSER) {
  if (engine) return engine;
  const ENV = env;
  const window = { IDEAS: {} };
// Every part is built from the head's own geometry, so it moves with the knobs.
// Units: the avatar circle is the 100x100 box. u,v are skull units: (x - cx) / r, (y - cy) / r.
// Sizes are in r (the skull's radius), never in fixed units, so a smaller head gets a smaller brim.
// Shapes are circles, rings, domes, straight runs with round corners. No freehand curves.
(function () {
  const f = (n) => +n.toFixed(2);
  const BASE = {
    cx: 47.66, cy: 50.43, r: 25.62,
    noseX: 80.03, noseY: 62.53, tip: 1, noseDrop: 4.12,
    faceX: 74.34, chinY: 86.25, chinR: 3.81,
    neckF: 61.07, neckB: 29.38, napeY: 75.05,
    // the skull circle carries round into the neck (see nape())
    nape: 'arc', napeR: 0.24,
  };

  function geo(o = {}) {
    const k = { ...BASE, ...o };
    const { cx, cy, r } = k;
    const dx = k.noseX - cx, dy = k.noseY - cy, d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx), b = Math.acos(r / d);
    const aT = a - b;
    const T = [cx + r * Math.cos(aT), cy + r * Math.sin(aT)];
    const L = Math.hypot(k.noseX - T[0], k.noseY - T[1]);
    const dir = [(k.noseX - T[0]) / L, (k.noseY - T[1]) / L];
    const n = [dir[1], -dir[0]]; // out of the face
    const baseY = k.noseY + k.noseDrop;
    const P = (u, v) => [cx + u * r, cy + v * r];
    const A = (deg, rad) => [cx + rad * Math.cos(deg * Math.PI / 180), cy + rad * Math.sin(deg * Math.PI / 180)];
    const foreheadX = (y) => T[0] + (y - T[1]) * dir[0] / dir[1];
    const eyeY = cy + 0.06 * r;
    const eye = [foreheadX(eyeY) - 0.5 * r, eyeY];
    const ear = P(-0.04, 0.16);
    const chinX = k.faceX - (k.lean || 0) * r;
    return { ...k, chinX, T, aT: aT * 180 / Math.PI, dir, n, baseY, P, A, foreheadX, eye, ear, L };
  }

  // the back of the head down into the neck. The stock head sweeps a curve; 'arc' is the mid-century way: the skull
  // circle simply carries on round until it meets the neck's back edge, with a small round where they join
  function nape(g) {
    if (g.nape !== 'arc') return ` L${f(g.neckB)} ${f(g.napeY)}` +
      ` C${f(g.neckB - 4.47)} ${f(g.napeY - 3.72)} ${f(g.cx - g.r + 0.01)} ${f(g.napeY - 9.33)} ${f(g.cx - g.r)} ${f(Math.min(g.napeY - 15.57, g.cy + 9.05))}` +
      ` L${f(g.cx - g.r)} ${f(g.cy)} A${g.r} ${g.r} 0 0 1 ${f(g.T[0])} ${f(g.T[1])}${join(g)} Z`;
    const dx = g.neckB - g.cx, yI = g.cy + Math.sqrt(Math.max(0, g.r * g.r - dx * dx)), aI = Math.atan2(yI - g.cy, dx);
    const fr = (g.napeR ?? 0.14) * g.r, a2 = aI + fr / g.r, P2 = [g.cx + g.r * Math.cos(a2), g.cy + g.r * Math.sin(a2)];
    let span = (g.aT * Math.PI / 180 - a2) % (2 * Math.PI); if (span < 0) span += 2 * Math.PI;
    return ` L${f(g.neckB)} ${f(yI + fr)} Q${f(g.neckB)} ${f(yI)} ${f(P2[0])} ${f(P2[1])} A${g.r} ${g.r} 0 ${span > Math.PI ? 1 : 0} 1 ${f(g.T[0])} ${f(g.T[1])}${join(g)} Z`;
  }
  // where the skull's arc stops short of the forehead's corner, a round from there into the forehead line
  const join = (g) => (g.round ? ` Q${f(g.round[0][0])} ${f(g.round[0][1])} ${f(g.round[1][0])} ${f(g.round[1][1])}` : '');
  function headPath(g) {
    const t = g.tip, { dir } = g;
    // the tip rounds over before it turns under: a small nose still gets a whole round end, never a flat cut
    // (2026-11-27: the petite tip read as clipped off)
    const reach = Math.max(1.95 * t, Math.min(1.95, 0.6 * g.noseDrop));
    const tip = t === 0
      ? `L${f(g.noseX - 1)} ${f(g.baseY)}`
      : `C${f(g.noseX + dir[0] * reach)} ${f(g.noseY + dir[1] * reach)} ${f(g.noseX - 0.41 + 0.41 * t)} ${f(g.baseY)} ${f(g.noseX - 2.48 * Math.min(t, 1.4))} ${f(g.baseY)}`;
    const cr = g.chinR;
    // bridge: the nose line dips in partway down (a ski-slope nose), round where it turns; lean: the face below the
    // nose slopes back to a chin that sits behind it; jaw: the underside of the chin rises toward the neck instead of
    // running flat
    const br = g.bridge || 0, jaw = (g.jaw || 0) * g.r, chinX = g.chinX;
    const B = [g.T[0] + (g.noseX - g.T[0]) * 0.62 - g.n[0] * br * g.r, g.T[1] + (g.noseY - g.T[1]) * 0.62 - g.n[1] * br * g.r];
    const turn = (A, P, Q, rr) => {
      const la = Math.hypot(P[0] - A[0], P[1] - A[1]), lb = Math.hypot(Q[0] - P[0], Q[1] - P[1]), k = Math.min(rr, la / 2, lb / 2);
      return ` L${f(P[0] + (A[0] - P[0]) / la * k)} ${f(P[1] + (A[1] - P[1]) / la * k)} Q${f(P[0])} ${f(P[1])} ${f(P[0] + (Q[0] - P[0]) / lb * k)} ${f(P[1] + (Q[1] - P[1]) / lb * k)}`;
    };
    // the chin carries on the way the face comes down to it, then rounds under: a face that slopes back meets its chin
    // without a corner (a corner there read as a mouth cut out of a face with no mouth, 2026-11-27)
    const c0 = [chinX, g.chinY - cr], dl = Math.hypot(chinX - g.faceX, c0[1] - g.baseY) || 1;
    const c1 = [chinX + (chinX - g.faceX) / dl * cr * 0.52, c0[1] + (c0[1] - g.baseY) / dl * cr * 0.52];
    // a dipped bridge leaves the forehead line off the skull's tangent, so the skull rounds into it rather than meeting
    // it at a corner (2026-11-27: a little edge on the forehead)
    let start = g.T, close = g;
    if (br) {
      const lb = Math.hypot(B[0] - g.T[0], B[1] - g.T[1]), k = Math.min(0.16 * g.r, lb / 2), da = k / g.r;
      start = [g.T[0] + (B[0] - g.T[0]) / lb * k, g.T[1] + (B[1] - g.T[1]) / lb * k];
      const aPre = g.aT * Math.PI / 180 - da;
      close = { ...g, T: [g.cx + g.r * Math.cos(aPre), g.cy + g.r * Math.sin(aPre)], aT: aPre * 180 / Math.PI, round: [g.T, start] };
    }
    return `M${f(start[0])} ${f(start[1])}${br ? turn(g.T, B, [g.noseX, g.noseY], 0.16 * g.r) : ''} L${f(g.noseX)} ${f(g.noseY)} ${tip} L${f(g.faceX)} ${f(g.baseY)}` +
      ` L${f(c0[0])} ${f(c0[1])} C${f(c1[0])} ${f(c1[1])} ${f(chinX - cr * 0.52)} ${f(g.chinY)} ${f(chinX - cr)} ${f(g.chinY)}` +
      `${g.throat ? (() => { const fr = g.throat * g.r, yj = g.chinY - jaw, d = Math.hypot(chinX - cr - g.neckF, jaw) || 1, ux = (chinX - cr - g.neckF) / d, uy = jaw / d; return ` L${f(g.neckF + ux * fr)} ${f(yj + uy * fr)} Q${f(g.neckF)} ${f(yj)} ${f(g.neckF)} ${f(yj + fr)}`; })() : ` L${f(g.neckF)} ${f(g.chinY - jaw)}`} L${f(g.neckF)} 106 L${f(g.neckB)} 106` + nape(close);
  }

  // head shapes: the stock profile, and two softer ones. Softness comes from structure, never from features stuck on:
  // a smaller nose, a face that slopes back to a chin set behind it, a rounder chin, a slim neck set back under the skull
  // the neck hangs from the skull circle, narrow and set back, the circle carrying round into it the way the PBS head does
  const SOFT = { noseX: 77.6, noseY: 62, tip: 0.8, noseDrop: 3.4, lean: 0.08, chinR: 7, chinY: 84, neckF: 52.6, neckB: 33, nape: 'arc', napeR: 0.24 };
  // petite is its own face, never a near copy of soft: a ski-slope nose with a small snub tip, a shorter face, a rounder chin
  const SHAPES = {
    classic: {},
    soft: SOFT,
    petite: { ...SOFT, noseX: 75.4, noseY: 60, tip: 0.4, noseDrop: 2.5, bridge: 0.08, lean: 0.16, faceX: 73, chinY: 81, chinR: 9 },
  };

  // ---------- drawing helpers ----------
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  const poly = (pts) => 'M' + pts.map(pt).join(' L') + ' Z';
  function circleD(c, rr) { return `M${f(c[0] - rr)} ${f(c[1])} a${f(rr)} ${f(rr)} 0 1 0 ${f(2 * rr)} 0 a${f(rr)} ${f(rr)} 0 1 0 ${f(-2 * rr)} 0 Z`; }
  // a closed polygon with every corner rounded by rr (starts and ends mid-edge, so all corners round)
  function roundPoly(pts, rr) {
    const m = [(pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2];
    return rounded([m, ...pts, m], rr);
  }
  function rounded(pts, rr) {
    let d = `M${pt(pts[0])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const A = pts[i - 1], P = pts[i], B = pts[i + 1];
      const la = Math.hypot(P[0] - A[0], P[1] - A[1]), lb = Math.hypot(B[0] - P[0], B[1] - P[1]);
      if (!la || !lb) continue;
      const k = Math.min(rr, la / 2, lb / 2);
      const p1 = [P[0] + (A[0] - P[0]) / la * k, P[1] + (A[1] - P[1]) / la * k], p2 = [P[0] + (B[0] - P[0]) / lb * k, P[1] + (B[1] - P[1]) / lb * k];
      d += ` L${pt(p1)} Q${pt(P)} ${pt(p2)}`;
    }
    return d + ` L${pt(pts[pts.length - 1])} Z`;
  }
  // a stadium from a to b, w wide, round both ends
  function capsule(a, b, w) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1] * w / 2, u[0] * w / 2];
    const p1 = [a[0] + n[0], a[1] + n[1]], p2 = [b[0] + n[0], b[1] + n[1]], p3 = [b[0] - n[0], b[1] - n[1]], p4 = [a[0] - n[0], a[1] - n[1]];
    return `M${pt(p1)} L${pt(p2)} A${f(w / 2)} ${f(w / 2)} 0 0 1 ${pt(p3)} L${pt(p4)} A${f(w / 2)} ${f(w / 2)} 0 0 1 ${pt(p1)} Z`;
  }
  // where a circle (centre c, radius R) crosses the line y = y0 + (x - cx) * tilt, and the part above it
  function crossC(g, c, R, y0, t) {
    const b = y0 + (c[0] - g.cx) * t - c[1];
    const A = 1 + t * t, B = 2 * b * t, C = b * b - R * R;
    const D = Math.sqrt(Math.max(0, B * B - 4 * A * C));
    const xl = (-B - D) / (2 * A), xr = (-B + D) / (2 * A);
    return [[c[0] + xl, c[1] + b + t * xl], [c[0] + xr, c[1] + b + t * xr]];
  }
  function domeC(g, c, R, y0, t) {
    const [l, rr] = crossC(g, c, R, y0, t);
    const large = l[1] > c[1] ? 1 : 0;
    return `M${pt(l)} A${f(R)} ${f(R)} 0 ${large} 1 ${pt(rr)} Z`;
  }
  const cross = (g, R, y0, t) => crossC(g, [g.cx, g.cy], R, y0, t);
  const dome = (g, R, y0, t) => domeC(g, [g.cx, g.cy], R, y0, t);
  const line = (a, b, w, color, cap = 'round') => `<path d="M${pt(a)} L${pt(b)}" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="${cap}" fill="none"/>`;
  // everything behind the forehead line pushed out by `off`
  function behind(g, off) {
    const o = [g.T[0] + g.n[0] * off, g.T[1] + g.n[1] * off];
    const up = [o[0] - g.dir[0] * 200, o[1] - g.dir[1] * 200], dn = [o[0] + g.dir[0] * 200, o[1] + g.dir[1] * 200];
    return poly([up, dn, [-300, dn[1]], [-300, up[1]]]);
  }
  // the space in front of the face, from the top of the forehead to the nose base
  function frontOfFace(g, off) {
    const o = [g.T[0] + g.n[0] * off, g.T[1] + g.n[1] * off];
    const k = (g.baseY - o[1]) / g.dir[1];
    const bot = [o[0] + g.dir[0] * k, g.baseY];
    return poly([o, bot, [200, bot[1]], [200, o[1]]]);
  }
  // tangents from a point to a circle: the two touch points
  function tangents(Q, c, rr) {
    const d = Math.hypot(Q[0] - c[0], Q[1] - c[1]), base = Math.atan2(Q[1] - c[1], Q[0] - c[0]), al = Math.acos(Math.min(1, rr / d));
    return [[c[0] + rr * Math.cos(base + al), c[1] + rr * Math.sin(base + al)], [c[0] + rr * Math.cos(base - al), c[1] + rr * Math.sin(base - al)]];
  }

  // ---------- hair ----------
  // Hair is the skull circle grown by `grow`, with a block down the back to `backV`, minus the face.
  // The face side is cut along `line`: a few straight runs (u,v points) joined by round corners,
  // the way the pack draws: forehead to temple, down the sideburn, back over the ear, down behind it.
  // The bottom edge slopes down toward the nape. `more` adds shapes that share the same cuts.
  function cap(g, o) {
    o = { ...o, endU: Math.min(o.line[o.line.length - 1][0], g.eyeLimitU ?? 9) };
    const gr = o.grow * g.r / 25.62, R = g.r + gr, r = g.r;
    const yb = g.cy + o.backV * r, drop = (o.drop ?? 0.14) * r, ybk = yb + drop;
    const slope = (x) => yb + (x - (g.cx + o.endU * r)) * (-drop / (R + o.endU * r));
    const add = [circleD([g.cx, g.cy], R),
      `M${pt([g.cx - R, g.cy])} V${f(ybk)} L${pt([g.cx + 0.6 * r, slope(g.cx + 0.6 * r)])} V${f(g.cy)} Z`];
    let start, out, clip = o.clip || null;
    if (o.fringe) {
      start = [g.T[0] + g.dir[0] * o.fringe * g.L, g.T[1] + g.dir[1] * o.fringe * g.L];
      // a fringe stops short of a big eye: its bottom edge rises to sit clear above it
      if (g.eyeTopV != null) { const y = Math.min(start[1], g.cy + (g.eyeTopV - 0.12) * r); start = [g.foreheadX(y), y]; }
      out = [start[0] + g.n[0] * 400, start[1] + g.n[1] * 400];
      clip = behind(g, gr);
    } else {
      start = g.A(o.front, r);
      out = g.A(o.front, 400);
    }
    // the hairline makes room for the eye: any point level with the eye moves back behind it
    // and the edge coming down from the front steps over the eye first, rather than slanting across it
    const lim = g.eyeLimitU, line = [];
    for (const [i, [u, v]] of o.line.entries()) {
      if (lim == null) { line.push([u, v]); continue; }
      if (u > lim && v > g.eyeTopV && v < 0.6) {
        const prev = o.line[i - 1];
        if ((!prev || prev[0] > lim) && !line.some(([a, b]) => a === lim)) line.push([lim, g.eyeTopV - 0.12]);
        line.push([lim, v]);
      } else line.push(u > lim && v <= g.eyeTopV ? [u, Math.min(v, g.eyeTopV - 0.12)] : [u, v]);
    }
    const pts = [out, start, ...line.map(([u, v]) => g.P(u, v))];
    const last = pts[pts.length - 1];
    pts.push([last[0], 400], [400, 400], [400, -400], [out[0], -400]);
    const below = `M${pt([-100, slope(-100)])} L${pt([200, slope(200)])} V300 H-100 Z`;
    return { add: [...add, ...(o.more || [])], sub: [rounded(pts, (o.round ?? 0.1) * r), below], clip };
  }
  const H = (grow, top, back, tall, tint) => ({ grow, top, back, tall, tint });
  // the classic cut: temple, a real sideburn down past the ear, round behind it
  const CLASSIC = [[0.16, -0.42], [0.1, -0.06], [0.1, 0.3], [-0.06, 0.3], [-0.14, 0.34]];
  const CLEAN = [[0.14, -0.42], [0.06, -0.06], [-0.32, -0.06], [-0.36, 0.34]];
  const CROP = { grow: 2.2, front: -52, line: CLASSIC, backV: 0.34 };
  const BOB = (g, grow, endV) => ({ grow, fringe: 0.1, line: [[0.46, -0.38], [0.12, -0.38], [0.08, endV]], backV: endV, round: 0.2 });
  const HAIR = {
    crop: (g) => H(2.2, [cap(g, CROP)]),
    // a shaved head: the hair colour washed toward the skin, close to the skull
    shaved: (g) => H(0.5, [cap(g, { grow: 0.5, front: -70, line: CLEAN, backV: 0.3 })], null, false, 0.45),
    receding: (g) => H(2.2, [cap(g, { grow: 2.2, front: -105, line: [[-0.04, -0.08], [-0.32, -0.06], [-0.36, 0.34]], backV: 0.34, round: 0.2 })]),
    fringe: (g) => H(2.4, [cap(g, { grow: 2.4, fringe: 0.06, line: [[0.5, -0.44], [0.16, -0.32], [0.1, -0.06], [0.1, 0.3], [-0.06, 0.3], [-0.14, 0.34]], backV: 0.34 })]),
    bob: (g) => H(2.8, [cap(g, BOB(g, 2.8, 0.9))]),
    long: (g) => {
      const R = g.r + 3 * g.r / 25.62, x1 = g.neckB + 0.4 * g.r;
      return H(3, [cap(g, BOB(g, 3, 0.86))],
        [`M${pt([g.cx - R, g.cy])} V${f(g.cy + 1.2 * g.r)} Q${pt([g.cx - R, g.cy + 1.66 * g.r])} ${pt([g.cx - R + 0.16 * g.r, 106])} H${f(x1)} V${f(g.cy)} Z`]);
    },
    // business in front, the long panel behind
    mullet: (g) => {
      const R = g.r + 2.2 * g.r / 25.62, x1 = g.neckB + 0.16 * g.r;
      return H(2.2, [cap(g, CROP)],
        [`M${pt([g.cx - R, g.cy + 0.2 * g.r])} V${f(g.cy + 1.1 * g.r)} Q${pt([g.cx - R, g.cy + 1.5 * g.r])} ${pt([g.cx - R + 0.14 * g.r, 106])} H${f(x1)} V${f(g.cy + 0.2 * g.r)} Z`]);
    },
    curly: (g) => {
      const R = g.r + 2.2 * g.r / 25.62, more = [];
      // the front curl covers the end of the hair where the hairline cuts it, so the cut takes only a sliver off it and
      // never leaves a point or a flag of hair beyond it (2026-11-27)
      for (let a = -182; a <= -62; a += 20) more.push(circleD(g.A(a, R - 0.04 * g.r), 0.2 * g.r));
      for (const v of [0.1, 0.3]) more.push(circleD([g.cx - R + 0.04 * g.r, g.cy + v * g.r], 0.18 * g.r));
      return H(2.2 + 0.2 * g.r, [cap(g, { ...CROP, line: CLEAN, more })], null, true);
    },
    bun: (g) => H(1.8, [cap(g, { ...CROP, grow: 1.8, line: CLEAN, more: [circleD(g.A(-150, g.r * 1.12), g.r * 0.3)] })], null, true),
    // a big circle set back on the skull with a curled edge (a plain circle read as a helmet), cut by the same hairline
    afro: (g) => {
      const c0 = g.P(-0.3, -0.28), Ra = g.r * 1.12, more = [circleD(c0, Ra)];
      for (let a = -214; a <= -2; a += 19) more.push(circleD([c0[0] + Ra * Math.cos(a * Math.PI / 180), c0[1] + Ra * Math.sin(a * Math.PI / 180)], 0.21 * g.r));
      return H(2.2, [cap(g, { ...CROP, line: CLEAN, more, clip: behind(g, 1.5) })], null, true);
    },
    flattop: (g) => {
      const R = g.r + 2.2 * g.r / 25.62, yTop = g.cy - g.r - 0.38 * g.r, x1 = g.A(-40, R)[0];
      return H(2.2, [cap(g, { ...CROP, front: -40, line: CLEAN, more: [roundPoly([[g.cx - R, g.cy - 0.1 * g.r], [g.cx - R, yTop], [x1, yTop], [x1, g.cy - 0.1 * g.r]], 0.08 * g.r)] })], null, true);
    },
    // a fin: tall at the front, tapering back
    mohawk: (g) => {
      const pts = [], a1 = -165, a2 = -48;
      for (let i = 0; i <= 24; i++) { const a = a1 + (a2 - a1) * i / 24, rr = g.r * (1.3 + 0.25 * i / 24); pts.push(g.A(a, rr)); }
      for (let i = 24; i >= 0; i--) pts.push(g.A(a1 + (a2 - a1) * i / 24, g.r - 0.6));
      return H(0, [poly(pts)], null, true);
    },
    spikes: (g) => {
      const R = g.r + 2.2 * g.r / 25.62, more = [];
      for (const a of [-170, -148, -126, -104, -82, -62]) more.push(poly([g.A(a - 9, R - 1), g.A(a, R + 0.34 * g.r), g.A(a + 9, R - 1)]));
      return H(2.2, [cap(g, { ...CROP, line: CLEAN, more })], null, true);
    },
    // a round roll at the front, joined to the crown by a straight run
    quiff: (g) => {
      const R = g.r + 2.2 * g.r / 25.62, c = g.A(-72, R + 0.12 * g.r), rq = 0.42 * g.r, Q = g.A(-130, R);
      const [t1, t2] = tangents(Q, c, rq);
      return H(2.2, [cap(g, { ...CROP, more: [circleD(c, rq), poly([Q, t1, c, t2])], clip: behind(g, 1.5) })], null, true);
    },
    // emo's fringe: a sweep of hair from the crown down across the forehead and the eye, its cut edge sloping back up
    // behind the eye. It is drawn over the eye (its own layer, "fringe"), hiding the eye's top half the way the look does
    swoop: (g) => {
      const r = g.r, R = r + 2.4 * r / 25.62, [ex, ey] = g.eye, aT = g.aT;
      // from the crown, out over the brow, down to a point at the cheek, then the long cut rising back across the eye
      // over the brow it is as thick as it is round the crown, so its edge runs on from the crown's without a step or a
      // slab standing proud of the face (2026-11-27)
      const brow = [g.foreheadX(ey - 0.3 * r) + (R - r), ey - 0.3 * r], tip = [g.foreheadX(ey + 0.3 * r) + 0.03 * r, ey + 0.34 * r];
      const top = [];
      for (let a = -84; a <= aT + 4; a += 8) top.push(g.A(a, R));
      const fringe = roundPoly([...top, brow, tip, [ex - 0.8 * r, ey - 0.36 * r], [g.cx - 0.3 * r, g.cy - 0.5 * r]], 0.05 * r);
      // under the fringe the hairline runs high across the crown and straight down behind it, so no step of it shows
      // below the fringe's edge
      const h = H(2.4, [cap(g, { grow: 2.4, front: -52, line: [[0.14, -0.42], [-0.2, -0.42], [-0.36, 0.34]], backV: 0.34 })]);
      h.front = [fringe];
      return h;
    },
    // goth's teased hair: a big backcombed mass, ragged all round the crown and down the back
    teased: (g) => {
      const R = g.r + 3.2 * g.r / 25.62, more = [];
      let i = 0;
      for (let a = -206; a <= -40; a += 14) {
        const long = i++ % 2 ? 0.26 : 0.44;
        more.push(roundPoly([g.A(a - 9, R - 1), g.A(a + 3, R + long * g.r), g.A(a + 9, R - 1)], 0.03 * g.r));
      }
      return H(3.2, [cap(g, { ...CROP, grow: 3.2, line: CLEAN, more, clip: behind(g, 1.5) })], null, true);
    },
    // a tie at the back of the head and a tail that swings out and tapers (a straight capsule read as a flat tab)
    ponytail: (g) => {
      const R = g.r + 1.8 * g.r / 25.62, top = g.A(-168, R - 0.02 * g.r);
      const r = g.r, tail = roundPoly([[top[0] + 0.1 * r, top[1] - 0.06 * r], [top[0] - 0.34 * r, top[1] + 0.42 * r], [top[0] - 0.2 * r, top[1] + 1.32 * r], [top[0] + 0.12 * r, top[1] + 0.56 * r]], 0.16 * r);
      return H(1.8, [cap(g, { ...CROP, grow: 1.8, line: CLEAN, more: [circleD(top, 0.22 * g.r)] })], [tail], true);
    },
  };

  // ---------- facial hair and mouth ----------
  // traced off the face's own lines: the face plane, the chin corner, the jaw
  function beardShape(g, gb) {
    const r = g.r, top = g.baseY + 0.055 * r, by = g.chinY + gb;
    return roundPoly([
      g.P(-0.06, 0.3), g.P(0.1, 0.3), g.P(0.22, 0.6), [g.faceX - 0.18 * r, top], [g.faceX + gb, top],
      [g.chinX + gb, by - 0.22 * r], [g.chinX + gb - 0.22 * r, by + 0.02 * r], [g.neckF - 0.04 * r, by], g.P(-0.06, 0.52),
    ], 0.14 * r);
  }
  const FACE = {
    beard: (g) => ({ d: beardShape(g, 0.07 * g.r) }),
    stubble: (g) => ({ d: beardShape(g, 0.03 * g.r), tint: 0.5 }),
    goatee: (g) => {
      const r = g.r, gb = 0.07 * r, top = g.baseY + 0.21 * r, x0 = g.faceX - 0.25 * r;
      return { d: roundPoly([[x0, top], [g.faceX + gb, top], [g.chinX + gb, g.chinY + gb], [x0, g.chinY + gb]], 0.12 * r) };
    },
    tache: (g) => {
      const r = g.r, y = g.baseY + 0.01 * r, h = 0.18 * r, xf = g.faceX + 0.07 * r, xb = g.faceX - 0.34 * r;
      return { d: roundPoly([[xf, y], [xf, y + h], [xb + 0.06 * r, y + h], [xb - 0.06 * r, y + h + 0.12 * r], [xb - 0.14 * r, y + h + 0.06 * r], [xb, y]], 0.06 * r) };
    },
  };

  // ---------- mouths ----------
  // a mouth is cut out of the face's edge, so the ground shows through it: the profile line itself opens.
  // Each runs well past the face, so a beard or a moustache is cut with it.
  const MOUTHS = {
    // one open mouth, a round bite out of the edge under the nose: expression lives in the eyes
    sing: (g) => {
      // on the face's own edge at that height: below the nose the face runs back to the chin, further on the soft and
      // petite faces (placed off the nose alone, it bit the air in front of them, 2026-11-27)
      const y = g.baseY + 0.33 * g.r, end = g.chinY - g.chinR, t = Math.min(1, Math.max(0, (y - g.baseY) / Math.max(1, end - g.baseY)));
      return { d: circleD([g.faceX + (g.chinX - g.faceX) * t + 0.02 * g.r, y], 0.17 * g.r) };
    },
  };

  // ---------- ears ----------
  // a D-shaped ear over the hair, with a curl, and things worn on it
  function earParts(g, c) {
    const r = g.r, [x, y] = g.ear, fx = x + 0.1 * r, bx = x - 0.2 * r, top = y - 0.25 * r, bot = y + 0.25 * r;
    const shape = rounded([[fx, y], [fx, top], [bx, top], [bx, bot], [fx, bot], [fx, y]], 0.17 * r);
    const curl = `<path d="M${pt([x + 0.04 * r, y - 0.11 * r])} A${f(0.11 * r)} ${f(0.12 * r)} 0 1 0 ${pt([x + 0.04 * r, y + 0.12 * r])}" fill="none" stroke="${c.skin}" stroke-width="${f(0.07 * r)}" stroke-linecap="round"/>`;
    return { shape, svg: `<path d="${shape}" fill="${c.earTint}"/>` + curl, bot, fx, bx };
  }
  const EARS = {
    ear: (g, c) => ({ svg: earParts(g, c).svg }),
    earbud: (g, c) => {
      const e = earParts(g, c), r = g.r, x = g.ear[0] + 0.02 * r, y = g.ear[1];
      return { svg: e.svg + line([x, y + 0.12 * r], [x - 0.16 * r, 106], 0.09 * r, c.bud, 'butt') + `<path d="${capsule([x, y - 0.08 * r], [x, y + 0.12 * r], 0.24 * r)}" fill="${c.bud}"/>` };
    },
    // a small cross hanging from the lobe
    cross: (g, c) => {
      const e = earParts(g, c), r = g.r, x = g.ear[0] - 0.04 * r, top = e.bot + 0.04 * r;
      return { svg: e.svg + line([x, top], [x, top + 0.4 * r], 0.08 * r, c.silver, 'butt') + line([x - 0.12 * r, top + 0.13 * r], [x + 0.12 * r, top + 0.13 * r], 0.08 * r, c.silver, 'butt') };
    },
    hoop: (g, c) => {
      const e = earParts(g, c), r = g.r;
      return { svg: e.svg + `<circle cx="${f(g.ear[0] - 0.04 * r)}" cy="${f(e.bot + 0.1 * r)}" r="${f(0.15 * r)}" fill="none" stroke="${c.gold}" stroke-width="${f(0.09 * r)}"/>` };
    },
  };

  // ---------- eyes ----------
  // every eye sits on the same spot, sized from the skull and erring big.
  // c.line flips light on dark skin; c.pupil is always dark inside c.white; c.rim rings a white on pale skin.
  // how far back each eye reaches from its centre (in eye sizes), so the hairline can make room for it
  // lashes: three short strokes off any eye, flicking forward. Round eyes take them on the upper front edge;
  // a shut eye hangs them below its curve, a happy eye lifts them above it.
  // lashes: three short strokes on the eye's own top edge, flicking forward. A shut eye hangs them below its curve.
  // Curved eyes (shut, happy, almond) take them along their curve; round ones on their rim, at the radius in LASH_R.
  const LASH_R = { dot: 0.92, goggle: 1.15, ring: 0.96, x: 0.85, heart: 0.8, star: 1.15, spiral: 1.24, reel: 1.56, vinyl: 1.34 };
  function lashes(g, s, eye, c) {
    const w = s * 0.26, len = s * 0.62, [ex, ey] = g.eye;
    const ends = [];
    const curve = { shut: [[-1.2, -0.2], [0, 1.2], [1.2, -0.2]], happy: [[-1.2, 0.35], [0, -1.1], [1.2, 0.35]], almond: [[-1.45, 0], [0, -1.68], [1.45, 0]], liner: [[-1.15, 0], [0, -1.6], [1.15, 0]] }[eye];
    if (curve) {
      const dn = eye === 'shut', [P0, C, P2] = curve.map(([u, v]) => [ex + u * s, ey + v * s]);
      for (const t of [0.34, 0.56, 0.78]) {
        const q = (a, b, d) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * d;
        const p = [q(P0[0], C[0], P2[0]), q(P0[1], C[1], P2[1])], a = (dn ? 70 - (t - 0.56) * 90 : -70 + (t - 0.56) * 90) * Math.PI / 180;
        ends.push([p, [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len]]);
      }
    } else {
      const R = (LASH_R[eye] || 1) * s + w * 0.3;
      for (const deg of [-105, -75, -45]) {
        const a = deg * Math.PI / 180, b = (deg + 12) * Math.PI / 180;
        const p = [ex + Math.cos(a) * R, ey + Math.sin(a) * R];
        ends.push([p, [p[0] + Math.cos(b) * len, p[1] + Math.sin(b) * len]]);
      }
    }
    return ends.map(([a, b]) => line(a, b, w, c.line)).join('');
  }
  const EYE_REACH = { dot: 0.92, almond: 1.5, goggle: 1.22, ring: 0.96, shut: 1.55, happy: 1.55, star: 1.55, x: 1.03, heart: 1.45, spiral: 1.24, reel: 1.55, vinyl: 1.38, liner: 1.55 };
  let uidE = 0;
  const rim = (c, s) => (c.rim ? ` stroke="${c.dark}" stroke-width="${f(s * 0.14)}"` : '');
  const EYES = {
    dot: (g, s, c) => ({ svg: `<circle cx="${f(g.eye[0])}" cy="${f(g.eye[1])}" r="${f(s * 0.92)}" fill="${c.line}"/>` }),
    almond: (g, s, c) => {
      const [x, y] = g.eye, w = s * 1.45, h = s * 1.05, id = 'al' + (uidE++);
      const lensD = `M${f(x - w)} ${f(y)} Q${f(x)} ${f(y - h * 1.6)} ${f(x + w)} ${f(y)} Q${f(x)} ${f(y + h * 1.6)} ${f(x - w)} ${f(y)}Z`;
      return { svg: `<clipPath id="${id}"><path d="${lensD}"/></clipPath><path d="${lensD}" fill="${c.white}"${rim(c, s)} stroke-linejoin="round"/><circle cx="${f(x + w * 0.2)}" cy="${f(y)}" r="${f(h * 0.64)}" fill="${c.pupil}" clip-path="url(#${id})"/>` };
    },
    // a narrow almond under a heavy lid line, and at its outer corner a solid wing flicking out and up from the lid
    // (goth's and emo's liner); the wing is one filled shape, so it never folds back on itself
    liner: (g, s, c) => {
      const [x, y] = g.eye, w = s * 1.15, h = s * 0.95, id = 'ln' + (uidE++);
      const lensD = `M${f(x - w)} ${f(y)} Q${f(x)} ${f(y - h * 1.6)} ${f(x + w)} ${f(y)} Q${f(x)} ${f(y + h * 1.3)} ${f(x - w)} ${f(y)}Z`;
      const lid = `M${f(x + w)} ${f(y)} Q${f(x)} ${f(y - h * 1.6)} ${f(x - w)} ${f(y)}`;
      const wing = roundPoly([[x - w + s * 0.05, y + s * 0.12], [x - s * 1.48, y - s * 0.55], [x - w * 0.5, y - h * 0.6]], s * 0.06);
      return { svg: `<clipPath id="${id}"><path d="${lensD}"/></clipPath><path d="${lensD}" fill="${c.white}"${rim(c, s)} stroke-linejoin="round"/><circle cx="${f(x + w * 0.15)}" cy="${f(y + s * 0.05)}" r="${f(h * 0.62)}" fill="${c.pupil}" clip-path="url(#${id})"/><path d="${lid}" fill="none" stroke="${c.line}" stroke-width="${f(s * 0.26)}" stroke-linecap="round"/><path d="${wing}" fill="${c.line}"/>` };
    },
    goggle: (g, s, c) => ({ svg: `<circle cx="${f(g.eye[0])}" cy="${f(g.eye[1])}" r="${f(s * 1.15)}" fill="${c.white}"${rim(c, s)}/><circle cx="${f(g.eye[0] + s * 0.45)}" cy="${f(g.eye[1])}" r="${f(s * 0.58)}" fill="${c.pupil}"/>` }),
    ring: (g, s, c) => ({ svg: `<circle cx="${f(g.eye[0])}" cy="${f(g.eye[1])}" r="${f(s * 0.78)}" fill="none" stroke="${c.line}" stroke-width="${f(s * 0.36)}"/>` }),
    shut: (g, s, c) => ({ svg: `<path d="M${f(g.eye[0] - s * 1.2)} ${f(g.eye[1] - s * 0.2)} Q${f(g.eye[0])} ${f(g.eye[1] + s * 1.2)} ${f(g.eye[0] + s * 1.2)} ${f(g.eye[1] - s * 0.2)}" fill="none" stroke="${c.line}" stroke-width="${f(s * 0.7)}" stroke-linecap="round"/>` }),
    happy: (g, s, c) => ({ svg: `<path d="M${f(g.eye[0] - s * 1.2)} ${f(g.eye[1] + s * 0.35)} Q${f(g.eye[0])} ${f(g.eye[1] - s * 1.1)} ${f(g.eye[0] + s * 1.2)} ${f(g.eye[1] + s * 0.35)}" fill="none" stroke="${c.line}" stroke-width="${f(s * 0.7)}" stroke-linecap="round"/>` }),
    star: (g, s, c) => {
      const pts = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.8 : s * 1.55; pts.push([g.eye[0] + rr * Math.cos(a), g.eye[1] + rr * Math.sin(a)]); }
      return { svg: `<path d="${roundPoly(pts, s * 0.16)}" fill="${c.pop}"/>` };
    },
    x: (g, s, c) => ({ svg: line([g.eye[0] - s * 0.8, g.eye[1] - s * 0.8], [g.eye[0] + s * 0.8, g.eye[1] + s * 0.8], s * 0.45, c.line) + line([g.eye[0] - s * 0.8, g.eye[1] + s * 0.8], [g.eye[0] + s * 0.8, g.eye[1] - s * 0.8], s * 0.45, c.line) }),
    heart: (g, s, c) => {
      const [x, y] = g.eye, k = s * 1.25;
      return { svg: `<path d="M${f(x)} ${f(y + k)} C${f(x - k * 1.6)} ${f(y - k * 0.1)} ${f(x - k * 0.7)} ${f(y - k * 1.2)} ${f(x)} ${f(y - k * 0.35)} C${f(x + k * 0.7)} ${f(y - k * 1.2)} ${f(x + k * 1.6)} ${f(y - k * 0.1)} ${f(x)} ${f(y + k)}Z" fill="${c.pop}"/>` };
    },
    spiral: (g, s, c) => {
      const [x, y] = g.eye, turns = 2.6, R = s * 0.86, n = 240;
      let d = '';
      for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * 2 * Math.PI, rr = R * t; d += `${i ? ' L' : 'M'}${f(x + rr * Math.cos(a))} ${f(y + rr * Math.sin(a))}`; }
      // the disc takes whichever of light and dark stands off the skin; the spiral takes the other
      const disc = c.flip ? c.dark : c.white, ink = c.flip ? c.white : c.dark;
      return { svg: `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 1.24)}" fill="${disc}"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="${f(s * 0.2)}" stroke-linecap="round" stroke-linejoin="round"/>` };
    },
    // the cassette eye: a big wide white stare with a dark rim, and for a pupil the reel's hub, a small dark wheel of six
    // teeth round a pinhole: a warbly, wired look (a whole reel for an eye read as a hazard sign at avatar size)
    reel: (g, s, c) => {
      const [x, y] = g.eye;
      let teeth = '';
      for (let i = 0; i < 6; i++) { const t = (i * 60 + 15) * Math.PI / 180; teeth += line([x + Math.cos(t) * s * 0.18, y + Math.sin(t) * s * 0.18], [x + Math.cos(t) * s * 0.44, y + Math.sin(t) * s * 0.44], s * 0.17, c.pupil, 'round'); }
      // the dark rim only where dark reads against the skin; on dark skin the white stands out on its own
      const rimmed = c.line === c.dark ? ` stroke="${c.dark}" stroke-width="${f(s * 0.12)}"` : '';
      return { svg: `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 1.48)}" fill="${c.white}"${rimmed}/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.26)}" fill="${c.pupil}"/>` + teeth + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.08)}" fill="${c.white}"/>` };
    },
    // a record: a black disc, one groove, a coloured label
    vinyl: (g, s, c) => {
      const [x, y] = g.eye;
      return { svg: `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 1.34)}" fill="${c.vinyl}"${c.vinylRim ? ` stroke="${c.white}" stroke-width="${f(s * 0.1)}"` : ''}/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.96)}" fill="none" stroke="${c.groove}" stroke-width="${f(s * 0.09)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.5)}" fill="${c.pop}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.09)}" fill="${c.vinyl}"/>` };
    },
  };

  // ---------- worn over the eye ----------
  const WEAR = {
    // a rounded-square frame with glass in it, the eye showing through (a bare ring round a dot read as a target); the arm and
    // the glass sit under the hair, the arm running back to the ear the way it does in life
    glasses: (g, s, c) => {
      const R = s * 1.55, [x, y] = g.eye, lens = roundPoly([[x - R, y - R * 0.86], [x + R, y - R * 0.86], [x + R, y + R * 0.86], [x - R, y + R * 0.86]], R * 0.5);
      return { see: true, under: line([x - R, y - R * 0.3], [g.ear[0] + 0.08 * g.r, y - R * 0.3], s * 0.22, c.frame) + `<path d="${lens}" fill="${c.glass}"/>`, svg: `<path d="${lens}" fill="none" stroke="${c.frame}" stroke-width="${f(s * 0.26)}"/>` };
    },
    shades: (g, s, c) => {
      const y = g.eye[1], x0 = g.eye[0] - s * 1.5, x1 = g.foreheadX(y) + 0.05 * g.r, top = y - s * 0.85, bot = y + s * 0.9;
      const lens = roundPoly([[x0, top], [x1, top], [x1 - s * 0.35, bot], [x0 + s * 0.35, bot]], s * 0.14);
      return { under: line([x0, y - s * 0.3], [g.ear[0] + 0.08 * g.r, y - s * 0.3], s * 0.26, c.lens), svg: `<path d="${lens}" fill="${c.lens}"/>` + (c.lensTop ? line([x0 + s * 0.1, top + s * 0.06], [x1 - s * 0.1, top + s * 0.06], s * 0.12, c.white, 'butt') : '') };
    },
    // a band with a strap to the ear; its front edge runs along the forehead's slope
    visor: (g, s, c) => {
      const y = g.eye[1], h = s * 1.3, top = y - h / 2, bot = y + h / 2, x0 = g.eye[0] - s * 1.7;
      const band = roundPoly([[x0, top], [g.foreheadX(top) + 0.06 * g.r, top], [g.foreheadX(bot) + 0.06 * g.r, bot], [x0, bot]], s * 0.12);
      return { under: line([x0 + 0.5, y], [g.ear[0] + 0.08 * g.r, y], s * 0.34, c.visor, 'butt'), svg: `<path d="${band}" fill="${c.visor}"/>` + line([x0 + s * 0.5, y], [g.foreheadX(y) - s * 0.4, y], s * 0.22, c.white) };
    },
  };

  // ---------- hats ----------
  // each hat names its band (a line across the skull); the checker holds it to covering the skull above it
  // under a hat, hair is pressed flat: the hat is sized to a short cut, whatever grows below it
  const hg = (g) => Math.min(g.hairGrow || 0, 3 * g.r / 25.62);
  // how far out the hair reaches along an angle (degrees) from the head's centre: its height, or the edge of a big cut's
  // volume (an afro's own circle, a curly or teased cut's puffs), so a perched thing sits on the hair you can see
  const hairReach = (g, a) => {
    const r = g.r, base = r + (g.hairGrow || 0), t = (a * Math.PI) / 180;
    if (g.hairName === 'afro') {
      const c0 = g.P(-0.3, -0.28), Ra = 1.27 * r, dx = Math.cos(t), dy = Math.sin(t);
      const ox = g.cx - c0[0], oy = g.cy - c0[1], b = ox * dx + oy * dy, cc = ox * ox + oy * oy - Ra * Ra;
      return Math.max(base, -b + Math.sqrt(Math.max(0, b * b - cc)));
    }
    if (g.hairName === 'curly') return base + 0.16 * r;
    if (g.hairName === 'teased') return base + 0.18 * r;
    return base;
  };
  const HATS = {
    bowler: (g, c) => {
      const r = g.r, y0 = g.cy - 0.34 * r, t = -0.05, cc = [g.cx + 0.04 * r, g.cy - 0.18 * r], R = r + hg(g) + 0.2;
      const [l, rr] = crossC(g, cc, R, y0, t);
      return { band: [y0, t], svg: `<path d="${domeC(g, cc, R, y0, t)}" fill="${c.hat}"/>` + line([l[0] - 0.08 * r, l[1]], [rr[0] + 0.2 * r, rr[1]], 0.17 * r, c.hat) };
    },
    tophat: (g, c) => {
      const r = g.r, y0 = g.cy - 0.42 * r, [l, rr] = cross(g, r + hg(g) + 1.4, y0, 0), top = g.cy - 1.65 * r;
      const x0 = l[0] + 0.08 * r, x1 = rr[0] - 0.08 * r;
      return { band: [y0, 0], svg: `<path d="${poly([[x0, y0], [x0 - 0.04 * r, top], [x1 + 0.04 * r, top], [x1, y0]])}" fill="${c.hat}"/><path d="${poly([[x0, y0 - 0.17 * r], [x1, y0 - 0.17 * r], [x1, y0], [x0, y0]])}" fill="${c.hat2}"/>` + line([l[0] - 0.12 * r, y0], [rr[0] + 0.14 * r, y0], 0.14 * r, c.hat) };
    },
    beanie: (g, c) => {
      const r = g.r, y0 = g.cy - 0.24 * r, R = r + hg(g) + 2 * r / 25.62, h = 0.24 * r, [l, rr] = cross(g, R, y0, 0), [l2, r2] = cross(g, R, y0 - h, 0);
      const x0 = Math.min(l[0], l2[0]) - 0.02 * r, x1 = Math.max(rr[0], r2[0]) + 0.02 * r;
      return { band: [y0, 0], svg: `<path d="${dome(g, R, y0, 0)}" fill="${c.hat}"/><rect x="${f(x0)}" y="${f(y0 - h)}" width="${f(x1 - x0)}" height="${f(h)}" rx="${f(h * 0.3)}" fill="${c.hat2}"/><path d="${circleD(g.A(-96, R + 0.1 * r), 0.17 * r)}" fill="${c.hat2}"/>` };
    },
    // a crown and a stadium bill in the same colour, tucked into the crown, drooping a touch
    cap: (g, c) => {
      const r = g.r, y0 = g.cy - 0.26 * r, t = -0.1, R = r + hg(g) + 1.2 * r / 25.62, [, rr] = cross(g, R, y0, t);
      const a = 4 * Math.PI / 180, root = [rr[0] - 0.2 * r, rr[1] + 0.02 * r], tip = [root[0] + Math.cos(a) * 0.78 * r, root[1] + Math.sin(a) * 0.78 * r];
      return { band: [y0, t], svg: `<path d="${dome(g, R, y0, t)}" fill="${c.hat}"/><path d="${capsule(root, tip, 0.2 * r)}" fill="${c.hat}"/><path d="${circleD(g.A(-92, R), 0.09 * r)}" fill="${c.hat2}"/>` };
    },
    beret: (g, c) => {
      const r = g.r, y0 = g.cy - 0.46 * r, t = 0.12, R = r + hg(g) + 1.1 * r / 25.62;
      const e = g.A(-62, r * 0.98);
      return { band: [y0, t], svg: `<path d="${dome(g, R, y0, t)}" fill="${c.hat}"/><ellipse cx="${f(e[0])}" cy="${f(e[1])}" rx="${f(0.72 * r)}" ry="${f(0.3 * r)}" transform="rotate(24 ${f(e[0])} ${f(e[1])})" fill="${c.hat}"/>` + line(g.A(-100, R + 0.06 * r), g.A(-100, R + 0.2 * r), 0.1 * r, c.hat) };
    },
    // a tapered crown with a V dent, a ribbon, a brim that dips at the front
    fedora: (g, c) => {
      const r = g.r, y0 = g.cy - 0.36 * r, t = -0.04, [l, rr] = cross(g, r + hg(g) + 1.5 * r / 25.62, y0, t), top = g.cy - 1.26 * r;
      const crown = roundPoly([l, [l[0] + 0.12 * r, top], [(l[0] + rr[0]) / 2, top + 0.14 * r], [rr[0] - 0.12 * r, top], rr], 0.06 * r);
      const rib = 0.16 * r, ribbon = poly([[l[0] + 0.02 * r, l[1] - rib], [rr[0] - 0.02 * r, rr[1] - rib], rr, l]);
      return { band: [y0, t], svg: `<path d="${crown}" fill="${c.hat}"/><path d="${ribbon}" fill="${c.hat2}"/>` + line([l[0] - 0.22 * r, l[1]], [rr[0] + 0.28 * r, rr[1] + 0.06 * r], 0.16 * r, c.hat) };
    },
    crown: (g, c) => {
      const r = g.r, y0 = g.cy - 0.62 * r, [l, rr] = cross(g, r + hg(g) * 0.5 + 0.6, y0, 0), h = 0.2 * r, w = rr[0] - l[0];
      const pts = [[l[0], y0 + 1], [l[0], y0 - h]];
      for (let i = 0; i < 3; i++) { pts.push([l[0] + w * (i + 0.5) / 3, y0 - h - 0.3 * r]); pts.push([l[0] + w * (i + 1) / 3, y0 - h]); }
      pts.push([rr[0], y0 + 1]);
      return { band: [y0, 0], perch: true, svg: `<path d="${poly(pts)}" fill="${c.gold}"/>` };
    },
    // a big cup with its pad over the ear, and the band over the head: a narrow arch that rises from the cup, rounds the
    // crown and drops down behind the head, its far side hidden by the skull and hair the way it is in life (drawn
    // across the top it made a T; standing straight up it read as a stick)
    phones: (g, c) => {
      const e = g.ear, r = g.r, Rh = r + hg(g);
      const cupW = 0.62 * r, cupH = 0.86 * r, cx0 = e[0] - cupW / 2 - 0.1 * r, cy0 = e[1] - cupH / 2;
      const W = 0.22 * r, bx = cx0 + cupW / 2, d = 0.8 * r, ax = bx - d / 2;
      // the arch sits down into the hair (the skull falls away faster behind), so no ground is boxed in under it
      const yc = g.cy - Math.sqrt(Math.max(0, Rh * Rh - (ax - g.cx) ** 2)) + d / 2 - W / 2 + 0.08 * r, foot = cy0 + 0.2 * r;
      const band = (to) => `<path d="M${f(bx)} ${f(foot)} V${f(yc)} A${f(d / 2)} ${f(d / 2)} 0 0 0 ${to}" fill="none" stroke="${c.hat}" stroke-width="${f(W)}" stroke-linecap="round"/>`;
      return { accessory: true, back: band(`${f(bx - d)} ${f(yc)} V${f(foot)}`), svg: band(`${f(ax)} ${f(yc - d / 2)}`) +
        `<rect x="${f(cx0)}" y="${f(cy0)}" width="${f(cupW)}" height="${f(cupH)}" rx="${f(0.24 * r)}" fill="${c.hat}"/><rect x="${f(cx0 + 0.16 * r)}" y="${f(cy0 + 0.1 * r)}" width="${f(cupW - 0.2 * r)}" height="${f(cupH - 0.2 * r)}" rx="${f(0.18 * r)}" fill="${c.hat2}"/>` };
    },
    // a dome and a sloping brim with round corners, flaring down on both sides
    bucket: (g, c) => {
      const r = g.r, y0 = g.cy - 0.42 * r, R = r + hg(g) + 1.4 * r / 25.62, [l, rr] = cross(g, R, y0, 0);
      const brim = roundPoly([[l[0] + 0.04 * r, y0 - 0.02 * r], [rr[0] - 0.04 * r, y0 - 0.02 * r], [rr[0] + 0.26 * r, y0 + 0.17 * r], [l[0] - 0.22 * r, y0 + 0.17 * r]], 0.08 * r);
      return { band: [y0, 0], svg: `<path d="${dome(g, R, y0 + 0.02 * r, 0)}" fill="${c.hat}"/><path d="${brim}" fill="${c.hat}"/><path d="${poly([[l[0] + 0.02 * r, y0 - 0.12 * r], [rr[0] - 0.02 * r, y0 - 0.12 * r], [rr[0], y0], [l[0], y0]])}" fill="${c.hat2}"/>` };
    },
    // a bow at the back of the crown: two loops and the knot
    bow: (g, c) => {
      const r = g.r, k = g.A(-126, r + hg(g) + 0.04 * r);
      const loop = (dx1, dy1, dx2, dy2) => roundPoly([k, [k[0] + dx1 * r, k[1] + dy1 * r], [k[0] + dx2 * r, k[1] + dy2 * r]], 0.07 * r);
      return { perch: true, accessory: true, svg: `<path d="${loop(-0.4, -0.24, -0.36, 0.2)}" fill="${c.hat}"/><path d="${loop(0.36, -0.3, 0.4, 0.12)}" fill="${c.hat}"/>` + `<circle cx="${f(k[0])}" cy="${f(k[1])}" r="${f(0.11 * r)}" fill="${c.hat2}"/>` };
    },
    // two cat ears (the founder, 2026-11-28: "more fun and whimsical", bigger, and following the head): each a soft
    // triangle with its inner ear in the second colour, standing out from the head along its curve, the front one leaning
    // forward and the back one back. They stand on the hair's own height, so big hair carries them up rather than
    // swallowing them, their feet sunk a little into it, as a pair worn on a band would be
    cat: (g, c) => {
      const r = g.r, rad = (a) => (a * Math.PI) / 180, reach = (a) => hairReach(g, a);
      const ear = (a, lean, h0, w0) => {
        const dir = rad(a + lean), nx = Math.cos(dir), ny = Math.sin(dir), tx = -ny, ty = nx;
        // on very big hair an ear keeps its tip inside the picture's circle (radius 50 about 50,50): first it sinks into
        // the hair, as a cat's ears sit in its fur, then, only if it must, it comes down in size (never below about half)
        const inside = (f, h) => Math.hypot(f[0] + nx * h - 50, f[1] + ny * h - 50) <= 46;
        let sink = 0.12, k = 1;
        while (sink < 0.4 && !inside(g.A(a, reach(a) - sink * r), h0)) sink += 0.04;
        const foot = g.A(a, reach(a) - sink * r);
        while (k > 0.55 && !inside(foot, h0 * k)) k -= 0.05;
        const h = h0 * k, w = w0 * (0.4 + 0.6 * k);
        const at = (along, across) => [foot[0] + nx * along + tx * across, foot[1] + ny * along + ty * across];
        const outer = roundPoly([at(0, -w / 2), at(h, 0.08 * w), at(0, w / 2)], 0.12 * r);
        const inner = roundPoly([at(0.18 * h, -0.25 * w), at(0.76 * h, 0.08 * w), at(0.18 * h, 0.25 * w)], 0.08 * r);
        return `<path d="${outer}" fill="${c.hat}"/><path d="${inner}" fill="${c.hat2}"/>`;
      };
      return { perch: true, accessory: true, svg: ear(-118, -8, 0.8 * r, 0.62 * r) + ear(-74, 10, 0.84 * r, 0.64 * r) };
    },
    // a halo, a gold ring floating over the crown, tipped a little toward the face (2026-11-28: it takes the antennae's
    // place, so the hats still end on whole lines); over big hair it floats higher, never past the picture's edge
    halo: (g, c) => {
      const r = g.r;
      let p = g.A(-96, hairReach(g, -96) + 0.3 * r);
      const d = Math.hypot(p[0] - 50, p[1] - 50), most = 40;
      if (d > most) p = [50 + ((p[0] - 50) * most) / d, 50 + ((p[1] - 50) * most) / d];
      return { perch: true, accessory: true, svg: `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(0.62 * r)}" ry="${f(0.17 * r)}" transform="rotate(-8 ${f(p[0])} ${f(p[1])})" fill="none" stroke="${c.gold}" stroke-width="${f(0.11 * r)}"/>` };
    },
  };

  // ---------- worn at the neck ----------
  // a choker: a band round the neck just under the jaw, an O-ring hanging at its front
  const NECK = {
    choker: (g, c) => {
      // flush with the neck's edges (wider, it poked out into the ground)
      const r = g.r, y0 = g.chinY + 0.05 * r, h = 0.17 * r, x0 = g.neckB, x1 = g.neckF, rx = g.neckF - 0.24 * r, ry = y0 + h + 0.07 * r;
      return `<path d="${roundPoly([[x0, y0], [x1, y0], [x1, y0 + h], [x0, y0 + h]], 0.04 * r)}" fill="${c.choker}"/><circle cx="${f(rx)}" cy="${f(ry)}" r="${f(0.07 * r)}" fill="none" stroke="${c.silver}" stroke-width="${f(0.045 * r)}"/>`;
    },
  };

  window.PARTS = { SHAPES, lashes, EYE_REACH, BASE, geo, headPath, HAIR, FACE, MOUTHS, EARS, EYES, WEAR, HATS, NECK, behind, frontOfFace, poly, circleD, f };
})();

// Compose an avatar from parts, then check it the way a person would look at it: render every layer, measure.
(function () {
  const { EYE_REACH, BASE, geo, headPath, HAIR, FACE, MOUTHS, EARS, EYES, WEAR, HATS, NECK, behind, frontOfFace, poly, f } = window.PARTS;
  let uid = 0;
  const items = (list, fill) => (list || []).map((it) => {
    if (typeof it === 'string') return `<path d="${it}" fill="${fill}"/>`;
    const id = 'k' + uid++;
    if (it.add) {
      const clip = it.clip ? `<clipPath id="${id}c"><path d="${it.clip}"/></clipPath>` : '';
      return `${clip}<mask id="${id}" maskUnits="userSpaceOnUse" x="-50" y="-50" width="200" height="200"><rect x="-50" y="-50" width="200" height="200" fill="#000"/>` +
        it.add.map((d) => `<path d="${d}" fill="#fff"/>`).join('') + it.sub.map((d) => `<path d="${d}" fill="#000"/>`).join('') +
        `</mask><rect x="-50" y="-50" width="200" height="200" fill="${fill}" mask="url(#${id})"${it.clip ? ` clip-path="url(#${id}c)"` : ''}/>`;
    }
    return `<clipPath id="${id}"><path d="${it.clip}"/></clipPath><path d="${it.d}" fill="${fill}" clip-path="url(#${id})"/>`;
  }).join('');
  const DARK = '#1d1418', WHITE = '#fffaf0';
  const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + hex2(a).map((v, i) => Math.round(v + (hex2(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  // every ink is chosen against the skin it sits on, so nothing goes blank on any skin
  function inks(s) {
    const sk = s.skin, hair = s.hairC || sk, gr = s.ground || '#808080';
    const best = (list, min) => list.find((c) => c && dE(c, sk) >= min) || list.filter(Boolean).sort((p, q) => dE(q, sk) - dE(p, sk))[0];
    // the colour that stands off both the skin and the hair it crosses
    const score = (c) => Math.min(dE(c, sk), dE(c, hair) * 1.2, dE(c, gr) * 1.1);
    const both = (list) => list.find((c) => c && score(c) >= 26) || list.filter(Boolean).sort((p, q) => score(q) - score(p))[0];
    const towards = dE(DARK, sk) > dE(WHITE, sk) ? DARK : WHITE;
    let earTint = sk; for (let t = 0.2; t <= 0.8 && dE(earTint, sk) < 24; t += 0.05) earTint = mix(sk, towards, t);
    const pop = best([s.eyeC && s.eyeC.pop, '#e8503a', '#f2b84b', '#00b3a4', '#ec008c', '#4b8cff', WHITE], 30);
    const darkSkin = dE(DARK, sk) < 30;
    const lens = best([DARK, '#e8503a', '#00b3a4', '#4b8cff'], 30);
    return {
      skin: sk, dark: DARK, white: WHITE, pupil: DARK,
      line: dE(DARK, sk) >= 36 ? DARK : WHITE,
      rim: dE(WHITE, sk) < 26, flip: dE(WHITE, sk) < dE(DARK, sk),
      // glasses sit on the skin (and the rim can cross the background), their arms under the hair, so they are chosen against
      // the skin and background and stay put when the hair changes
      pop, frame: [DARK, WHITE, '#e8503a', '#00b3a4', '#f2b84b'].find((c) => dE(c, sk) >= 30 && dE(c, gr) >= 24) || best([DARK, WHITE], 30),
      lens, lensTop: dE(lens, sk) < 30,
      vinyl: '#141012', groove: '#5a5157', vinylRim: dE('#141012', sk) < 25,
      bud: both([WHITE, DARK, '#e8503a']), earTint, glass: mix(sk, WHITE, 0.6),
      // the choker reads against the neck; its ring and a cross earring are silver wherever silver reads
      choker: dE(DARK, sk) >= 30 ? DARK : WHITE, silver: best(['#cfd2d8', WHITE, DARK], 30),
      mouth: dE(DARK, sk) >= 30 ? DARK : '#e8503a',
      // the visor band meets the sideburn, so it changes only if your hair would swallow it
      visor: both([pop, '#00b3a4', '#4b8cff', '#f2b84b', '#e8503a', WHITE]),
      gold: both([(s.hatC && s.hatC.gold) || '#f2b84b', '#f2b84b', '#f6f0e4', '#e8503a', '#00b3a4']),
    };
  }
  function compose(s) {
    const g = geo(s.k);
    const head = headPath(g);
    const ink = inks(s);
    const L = { back: '', head: `<path d="${head}" fill="${s.skin}"/>`, idea: '', neck: '', arm: '', hair: '', face: '', ear: '', eye: '', fringe: '', wear: '', hat: '' };
    const meta = { g, head, ink };
    if (s.idea) {
      const I = window.IDEAS[s.idea], sc = g.r / BASE.r;
      L.idea = `<g transform="translate(${f(g.cx)} ${f(g.cy)}) scale(${f(sc)}) translate(${-BASE.cx} ${-BASE.cy})">` +
        I.shapes.map((p) => `<path d="${p.d}" fill="${p.fill || s.skin}"/>`).join('') + '</g>';
    }
    // the hair gives the eye clear skin behind and above it. Above, the room is always the tallest eye's, lashes
    // included, so trying eyes or lashes never lifts a fringe (the founder, 2026-11-27: "The lashes still sometimes
    // make the hair move out of the way"). Behind, eyes come in two sizes, so the hair holds still as you try eyes of
    // about the same size. Glasses on or off, the room is the same, so putting on shades never moves the hair
    if (s.eye) {
      const size = (EYE_REACH[s.eye] || 1.2) <= 1.25 ? 1.25 : 1.55, sr = s.eyeS * g.r;
      g.eyeLimitU = (g.eye[0] - size * sr - g.cx) / g.r - 0.18;
      g.eyeTopV = (g.eye[1] - 1.7 * sr - g.cy) / g.r - 0.06;
    }
    // under a brimmed hat, hair that grows up (an afro, a mohawk, a bun) is pressed down to its short cousin
    const brim = s.hat && !['crown', 'phones', 'cat', 'halo'].includes(s.hat);
    const PRESSED = { afro: 'curly', mohawk: 'crop', spikes: 'crop', quiff: 'crop', bun: 'crop', flattop: 'crop', teased: 'crop' };
    const hairName = s.hair && (brim && PRESSED[s.hair]) || s.hair;
    if (s.hair) {
      const h = HAIR[hairName](g);
      g.hairGrow = h.grow * g.r / 25.62; g.hairName = hairName; meta.tall = h.tall;
      const fill = h.tint ? mix(s.hairC, s.skin, h.tint) : s.hairC;
      L.back = items(h.back, fill);
      L.hair = items(h.top, fill);
      // a fringe worn over the eye goes in its own layer, above the eye
      if (h.front) { L.fringe = items(h.front, fill); meta.fringe = true; }
      // under a brimmed hat, hair shows only well behind the eye, the way it does in life
      const perched = s.hat && ['crown', 'phones', 'cat', 'halo'].includes(s.hat);
      if (s.hat && !perched && !['bob', 'long'].includes(hairName)) { const id = 'k' + uid++; L.hair = `<clipPath id="${id}"><rect x="-10" y="-10" width="${f(g.cx - 0.2 * g.r + 10)}" height="130"/></clipPath><g clip-path="url(#${id})">${L.hair}</g>`; }
    }
    if (s.face) {
      const fh = FACE[s.face](g);
      L.face = `<path d="${fh.d}" fill="${fh.tint ? mix(s.hairC, s.skin, fh.tint) : s.hairC}"/>`;
    }
    // the mouth is a hole in the face and anything grown on it, so the ground shows through
    if (s.mouth) {
      const m = MOUTHS[s.mouth](g);
      meta.mouth = m.d;
      // each layer carries its own mask, so a layer measured on its own is cut the same way
      const cut = (inner) => { const id = 'k' + uid++; return `<mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140"><rect x="-20" y="-20" width="140" height="140" fill="#fff"/><path d="${m.d}" fill="#000"/></mask><g mask="url(#${id})">${inner}</g>`; };
      for (const k of ['head', 'idea', 'face']) if (L[k]) L[k] = cut(L[k]);
    }
    if (s.ear) L.ear = EARS[s.ear](g, ink).svg;
    if (s.neck) L.neck = NECK[s.neck](g, ink);
    // shades and a visor hide the eye; glasses show it through the frame
    const w = s.wear && WEAR[s.wear](g, s.eyeS * g.r, ink);
    if (w) { L.wear = w.svg; L.arm = w.under || ''; meta.see = !!w.see; }
    if (s.eye && (!w || w.see)) L.eye = EYES[s.eye](g, s.eyeS * g.r, ink).svg;
    if (s.eye && s.lashes && (!w || w.see)) L.eye += window.PARTS.lashes(g, s.eyeS * g.r, s.eye, ink);
    // a hat no longer drawn (antennae, retired 2026-11-28) is left off; horns became cat ears
    const hatKey = s.hat === 'horns' ? 'cat' : s.hat;
    if (hatKey && HATS[hatKey]) {
      const h = HATS[hatKey](g, { ...s.hatC, gold: ink.gold, horn: s.hatC.hat });
      L.hat = h.svg; meta.band = h.band; meta.perch = h.perch; meta.accessory = h.accessory;
      // what a hat has behind the head (the far side of the headphones' band) goes under the skull and the hair
      if (h.back) L.back += h.back;
      // a brimmed hat presses the hair down: whatever grew above its band is under the hat now, and only what is below it shows
      if (h.band && !h.perch && s.hair) {
        const [y0, t] = h.band, id = 'k' + uid++, x0 = -20, x1 = 120;
        const below = `<clipPath id="${id}"><path d="M${x0} ${f(y0 + (x0 - g.cx) * t - 0.5)} L${x1} ${f(y0 + (x1 - g.cx) * t - 0.5)} V130 H${x0} Z"/></clipPath>`;
        if (L.hair) L.hair = below + `<g clip-path="url(#${id})">${L.hair}</g>`;
        if (L.back) { const id2 = 'k' + uid++; L.back = below.replace(id, id2) + `<g clip-path="url(#${id2})">${L.back}</g>`; }
      }
    }
    return { L, meta };
  }
  const ORDER = ['back', 'head', 'idea', 'neck', 'arm', 'hair', 'face', 'ear', 'eye', 'fringe', 'wear', 'hat'];
  const svgOf = (inner, ground) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">${ground ? `<rect width="100" height="100" fill="${ground}"/>` : ''}${inner}</svg>`;
  // each layer named in its own group, so a picture on screen can move one part as it changes (a hat dropping on, an
  // eye blinking open); the drawing is the same with or without them
  function full(c, ground) { return svgOf(ORDER.map((k) => (c.L[k] ? `<g data-part="${k}">${c.L[k]}</g>` : '')).join(''), ground); }

  // ---------- measuring ----------
  const N = 200, PX = N / 100;
  const cv = ENV.canvas(N);
  const cx2 = cv.getContext('2d', { willReadFrequently: true });
  async function mask(svg) {
    const img = await ENV.image(svg);
    cx2.clearRect(0, 0, N, N); cx2.drawImage(img, 0, 0, N, N);
    const d = cx2.getImageData(0, 0, N, N).data, m = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    return m;
  }
  const count = (m) => { let n = 0; for (let i = 0; i < m.length; i++) n += m[i]; return n; };
  const and = (a, b) => a.map((v, i) => v & b[i]);
  const not = (a) => a.map((v) => 1 - v);
  const or = (...ms) => !ms.length ? new Uint8Array(N * N) : ms[0].map((_, i) => ms.reduce((o, m) => o | m[i], 0));
  const inDisc = new Uint8Array(N * N).map((_, i) => { const x = i % N + 0.5, y = Math.floor(i / N) + 0.5; return (x - 100) ** 2 + (y - 100) ** 2 <= 100 * 100 ? 1 : 0; });
  function components(m, min) {
    const seen = new Uint8Array(N * N); let small = 0;
    for (let i = 0; i < N * N; i++) {
      if (!m[i] || seen[i]) continue;
      let size = 0; const st = [i]; seen[i] = 1;
      while (st.length) {
        const j = st.pop(); size++;
        const x = j % N, y = (j / N) | 0;
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const k = ny * N + nx;
          if (m[k] && !seen[k]) { seen[k] = 1; st.push(k); }
        }
      }
      if (size < min && size >= 10) small += size;
    }
    return small;
  }
  function holes(union) {
    const reach = new Uint8Array(N * N), st = [];
    for (let i = 0; i < N; i++) for (const j of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (!union[j] && !reach[j]) { reach[j] = 1; st.push(j); }
    while (st.length) {
      const j = st.pop(), x = j % N, y = (j / N) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const k = ny * N + nx;
        if (!union[k] && !reach[k]) { reach[k] = 1; st.push(k); }
      }
    }
    let n = 0; for (let i = 0; i < N * N; i++) if (!union[i] && !reach[i] && inDisc[i]) n++;
    return n;
  }
  function lab(hex) {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
    const X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
    const F = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * F(Y) - 16, 500 * (F(X) - F(Y)), 200 * (F(Y) - F(Z))];
  }
  const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const ideaBase = {};

  // Everything the checker looks at, drawn as one picture: each layer and each shape it measures in its own tile,
  // stacked. Turning a drawing into pixels is the slow part (Safari most of all), so a face is turned once, not once
  // per layer (2026-11-27: the faces took seconds each to appear). Each tile is clipped to its own square, so a neck
  // running past its bottom never shows at the top of the next (the server's canvas doesn't clip an inner viewport). Gives each tile's pixels.
  async function sheet(tiles) {
    const T = tiles.length;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ${100 * T}" width="${N}" height="${N * T}">` +
      tiles.map((t, i) => `<g transform="translate(0 ${i * 100})"><clipPath id="tile${i}"><rect width="100" height="100"/></clipPath><g clip-path="url(#tile${i})">${t}</g></g>`).join('') + '</svg>';
    const img = await ENV.image(svg);
    const cnv = ENV.canvas(N, N * T), x = cnv.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, N, N * T);
    const d = x.getImageData(0, 0, N, N * T).data;
    return tiles.map((_, i) => d.subarray(i * N * N * 4, (i + 1) * N * N * 4));
  }
  const alpha = (rgba) => { const m = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) m[i] = rgba[i * 4 + 3] > 110 ? 1 : 0; return m; };

  async function audit(s) {
    const c = compose(s), g = c.meta.g, fails = [];
    // the tiles: every layer, the space in front of the face, the mouth's three shapes, and the whole face in colour
    const tiles = [], tileAt = {};
    const tile = (key, inner) => { tileAt[key] = tiles.length; tiles.push(inner); };
    for (const k of ORDER) if (c.L[k]) tile(k, c.L[k]);
    if (s.hair) tile('front', `<path d="${frontOfFace(g, 2.6)}"/>`);
    const box = `<rect x="${f(g.faceX - 0.3 * g.r)}" y="${f(g.baseY + 0.55 * g.r)}" width="40" height="${f(g.chinY - g.baseY - 0.55 * g.r)}"/>`;
    if (c.meta.mouth) {
      tile('cut', `<clipPath id="mc"><path d="${c.meta.head}"/></clipPath><path d="${c.meta.mouth}" clip-path="url(#mc)"/>`);
      tile('whole', `<clipPath id="cb">${box}</clipPath><path d="${c.meta.head}" clip-path="url(#cb)"/>`);
      tile('box', box);
    }
    tile('full', `<rect width="100" height="100" fill="${s.ground}"/>` + ORDER.map((k) => c.L[k]).join(''));
    const px = await sheet(tiles);
    const M = {};
    for (const k of ORDER) M[k] = c.L[k] ? alpha(px[tileAt[k]]) : new Uint8Array(N * N);
    // what lies above a layer, and what of it shows, worked out once each
    const aboveOf = {}, visOf = {};
    const above = (k) => (aboveOf[k] ??= or(...ORDER.slice(ORDER.indexOf(k) + 1).map((j) => M[j])));
    const vis = (k) => (visOf[k] ??= and(M[k], not(above(k))));
    const area = Math.PI * 100 * 100;
    const union = or(...ORDER.map((k) => M[k]));

    // 1. no gaps: ground showing through somewhere it is boxed in (hair off the skull, a hat floating)
    const h = holes(union);
    if (h > 6) fails.push(`gap ${h}px`);
    // 2. no slivers: crumbs of hair, hat, or skull peeking between them
    for (const k of ['head', 'hair', 'hat', 'face', 'back']) {
      const v = and(vis(k), inDisc);
      if (!count(v)) continue;
      const sm = components(v, 18);
      if (sm > 0) fails.push(`${k} crumbs ${sm}px`);
    }
    // 3. the head fits the circle
    let tight = 0;
    for (let i = 0; i < N * N; i++) { if (!M.head[i]) continue; const x = i % N + 0.5, y = ((i / N) | 0) + 0.5; if (y < 78 * PX && (x - 100) ** 2 + (y - 100) ** 2 > (37 * PX) ** 2) tight++; }
    if (tight > 4) fails.push(`head past the edge ${tight}px`);
    // 4. hair stays off the face
    if (s.hair) {
      const front = alpha(px[tileAt.front]);
      const over = count(and(vis('hair'), front));
      if (over > 8) fails.push(`hair over the face ${over}px`);
      const hb = or(M.hair, M.back).map((v, i) => (i / N < 78 * PX ? v : 0));
      const out = count(and(hb, not(inDisc))) / Math.max(1, count(hb));
      if (out > 0.03) fails.push(`hair cut by the circle ${(out * 100).toFixed(0)}%`);
    }
    // 5. a hat covers the skull above its band, and the hair under it
    if (s.hat && c.meta.band && !c.meta.perch) {
      const [y0, t] = c.meta.band;
      let bare = 0, poke = 0;
      for (let i = 0; i < N * N; i++) {
        const x = (i % N + 0.5) / PX, y = (((i / N) | 0) + 0.5) / PX;
        if (y > y0 + (x - g.cx) * t - 1.2 || M.hat[i]) continue;
        if (M.head[i]) bare++;
        else if (M.hair[i] || M.back[i]) poke++;
      }
      if (bare > 3) fails.push(`skull showing above the hat ${bare}px`);
      if (poke > 10) fails.push(`hair poking through the hat ${poke}px`);
    }
    if (s.hat) {
      const out = count(and(M.hat, not(inDisc))) / Math.max(1, count(M.hat));
      if (out > 0.06) fails.push(`hat cut by the circle ${(out * 100).toFixed(0)}%`);
      if (s.idea) { const hid = count(and(M.idea, M.hat)) / Math.max(1, count(M.idea)); if (hid > 0.15) fails.push(`hat hides the idea ${(hid * 100).toFixed(0)}%`); }
    }
    // 6. eyes: big, on the face, seen, and clear of hair (unless shades or a visor sit over them)
    const opaque = s.wear && !c.meta.see;
    // a fringe worn over the eye hides it on purpose, the way shades do
    const veiled = c.meta.fringe;
    if (s.eye && !opaque && !veiled) {
      const ve = count(vis('eye'));
      if (ve / area < 0.0085) fails.push(`eye too small or hidden ${(ve / area * 100).toFixed(2)}%`);
      const spill = count(and(M.eye, not(M.head))) / Math.max(1, count(M.eye));
      if (spill > 0.02) fails.push(`eye off the face ${(spill * 100).toFixed(0)}%`);
      const covered = count(and(M.eye, above('eye'))) / Math.max(1, count(M.eye)) + count(and(M.eye, M.hair)) / Math.max(1, count(M.eye));
      if (covered > 0.08) fails.push(`eye covered ${(covered * 100).toFixed(0)}%`);
      // hair keeps 15% of the skull's radius from the eye: closer, a dark band beside it reads as shades
      if (s.hair || s.face) {
        const ring = new Uint8Array(N * N), R = Math.round(0.15 * g.r * PX), R2 = R * R;
        for (let i = 0; i < N * N; i++) { if (!M.eye[i]) continue; const x = i % N, y = (i / N) | 0; for (let dy = -R; dy <= R; dy++) { const yy = y + dy; if (yy < 0 || yy >= N) continue; for (let dx = -R; dx <= R; dx++) { const xx = x + dx; if (xx >= 0 && xx < N && dx * dx + dy * dy <= R2) ring[yy * N + xx] = 1; } } }
        const near = count(and(and(ring, not(M.eye)), or(vis('hair'), vis('face'))));
        if (near > 6) fails.push(`hair crowds the eye ${near}px`);
      }
    }
    // a mouth must open a notch big enough to read at picker size, and leave the chin a real chin
    if (c.meta.mouth) {
      const cut = alpha(px[tileAt.cut]);
      const open = count(cut) / area;
      if (open < 0.0025) fails.push(`mouth too small ${(open * 100).toFixed(2)}%`);
      const whole = count(alpha(px[tileAt.whole]));
      if (count(and(M.head, alpha(px[tileAt.box]))) < 0.6 * whole) fails.push('mouth eats the chin');
    }
    if (opaque && s.eye) { const peek = count(vis('eye')) / Math.max(1, count(M.eye)); if (peek > 0.05) fails.push(`eye peeks round the ${s.wear} ${(peek * 100).toFixed(0)}%`); }
    if (s.wear) {
      const spill = count(and(M.wear, not(M.head))) / Math.max(1, count(M.wear));
      if (spill > 0.4) fails.push(`glasses off the face ${(spill * 100).toFixed(0)}%`);
      if (count(and(M.wear, M.hat)) / Math.max(1, count(M.wear)) > 0.3) fails.push('hat over the glasses');
    }
    // an ear must show
    if (s.ear) { const v = count(vis('ear')) / Math.max(1, count(M.ear)); if (v < 0.6) fails.push(`ear hidden ${(100 - v * 100).toFixed(0)}%`); }
    // a perched hat needs a skull to sit on, not tall hair
    // a crown or cat ears sit down into tall hair the way they would in life; their colour is still held to the hair by the pair check
    // 7. a stock idea still sits inside the head it is on
    if (s.idea) {
      if (ideaBase[s.idea] == null) {
        const b = compose({ ...s, k: {}, hair: null, hat: null, face: null, eye: null });
        const mi = await mask(svgOf(b.L.idea)), mh = await mask(svgOf(b.L.head));
        ideaBase[s.idea] = count(and(mi, not(mh)));
      }
      const spill = count(and(M.idea, not(M.head)));
      if (spill > ideaBase[s.idea] + 14) fails.push(`idea off the head ${spill - ideaBase[s.idea]}px`);
      if (s.hair) { const hid = count(and(M.idea, M.hair)) / Math.max(1, count(M.idea)); if (hid > 0.15) fails.push(`hair hides the idea ${(hid * 100).toFixed(0)}%`); }
    }
    // 8. colours: every pair of colours that actually touch must be told apart (skin pairs need more)
    {
      const svg = full(c, s.ground);
      const pal = [...new Set((svg.match(/#[0-9a-fA-F]{6}\b/g) || []).map((x) => x.toLowerCase()))];
      const rgb = pal.map(hex2);
      const d = px[tileAt.full], cls = new Int16Array(N * N);
      for (let i = 0; i < N * N; i++) {
        // a pixel counts only when it is plainly one colour: close to it, and clearly closer than to any other
        let bi = -1, bd = 1e9, b2 = 1e9;
        for (let k = 0; k < rgb.length; k++) { const e = Math.abs(d[i * 4] - rgb[k][0]) + Math.abs(d[i * 4 + 1] - rgb[k][1]) + Math.abs(d[i * 4 + 2] - rgb[k][2]); if (e < bd) { b2 = bd; bd = e; bi = k; } else if (e < b2) b2 = e; }
        cls[i] = inDisc[i] && bd < 10 && b2 - bd > 10 ? bi : -1;
      }
      const touch = new Map();
      const where = new Map();
      const note = (a, b, x, y) => { if (a < 0 || b < 0 || a === b) return; const key = a < b ? a + ',' + b : b + ',' + a; touch.set(key, (touch.get(key) || 0) + 1); if (!where.has(key)) where.set(key, [x / PX, y / PX]); };
      // a touch counts only between solid runs: two pixels of one colour meeting two pixels of another,
      // with at most one blended pixel between, so a soft edge never passes for a colour of its own
      const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : cls[y * N + x]);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const a = at(x, y); if (a < 0) continue;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (at(x - dx, y - dy) !== a) continue;
          let st = 1, b = at(x + dx, y + dy);
          if (b < 0) { st = 2; b = at(x + 2 * dx, y + 2 * dy); }
          if (b < 0 || b === a || at(x + (st + 1) * dx, y + (st + 1) * dy) !== b) continue;
          note(a, b, x, y);
        }
      }
      const skin = s.skin.toLowerCase();
      // no part may be drawn in the ground's or the skin's own colour: touching, it would simply vanish
      const gi = pal.indexOf(s.ground.toLowerCase()), si = pal.indexOf(skin);
      for (const k of ['hair', 'back', 'face', 'ear', 'wear', 'hat', 'neck', 'fringe']) {
        const v = vis(k); let n = 0, inG = 0, inS = 0;
        for (let i = 0; i < N * N; i++) if (v[i] && cls[i] >= 0) { n++; if (cls[i] === gi) inG++; if (cls[i] === si) inS++; }
        if (n > 40 && inG / n > 0.15) fails.push(`${k} lost in the ground`);
        if (n > 40 && k !== 'ear' && inS / n > 0.15) fails.push(`${k} lost in the skin`);
      }
      // a fringe over an eye with a white lens becomes its lid: the hair may meet the eye's dark lines there
      const lensEye = c.meta.fringe && ['liner', 'almond', 'goggle', 'reel', 'spiral'].includes(s.eye);
      const hairInk = (s.hairC || '').toLowerCase(), eyeInks = new Set([DARK, c.meta.ink.line, c.meta.ink.pupil].map((x) => x.toLowerCase()));
      for (const [key, n] of touch) {
        if (n < 16) continue;
        const [a, b] = key.split(',').map(Number), ca = pal[a], cb = pal[b];
        if (lensEye && ((ca === hairInk && eyeInks.has(cb)) || (cb === hairInk && eyeInks.has(ca)))) continue;
        const min = ca === skin || cb === skin ? 20 : 16;
        const de = dE(ca, cb);
        if (de < min) fails.push(`${ca} against ${cb} too close (${de.toFixed(0)})${s.debug ? ' at ' + where.get(key).map((v) => v.toFixed(1)).join(',') : ''}`);
      }
    }
    if (s.idea) {
      // the idea's own inks must stand off the skin it now sits on, and something of it must show
      const inks = [...new Set(window.IDEAS[s.idea].shapes.map((p) => p.fill).filter(Boolean))];
      const seen = inks.filter((c) => dE(c, s.skin) >= 18);
      if (!seen.length) fails.push('idea lost in the skin');
      else {
        const inkMask = await mask(svgOf(c.L.idea.replace(/<path d="[^"]*" fill="([^"]*)"\/>/g, (m, fill) => (seen.includes(fill) ? m : ''))));
        if (count(inkMask) / area < 0.004) fails.push('idea too faint to see');
      }
    }
    
    return { fails, svg: full(c, s.ground) };
  }

  window.LAB = { compose, full, audit, dE, mix };
})();

  engine = { PARTS: window.PARTS, LAB: window.LAB };
  return engine;
}
