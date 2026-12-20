/**
 * What a person has chosen about their Home (types.ts HomePrefs; the founder's choices, 2026-12-18, card #1822), and the
 * locks the composer holds whatever is chosen. Pure: no database, safe on the server and in the browser (prefs.test.ts).
 *
 * The locks (the founder, 2026-12-18):
 *   - Lately (Resume, then On repeat) stays first and can't be hidden;
 *   - your playlists can't be hidden (made for you, under them, can: its switch, or hiding its row);
 *   - Radio stays below every music row;
 *   - hiding never touches the library: every choice here changes only what Home shows;
 *   - the window rail's library keeps one kind showing, however many are hidden (the founder, 2026-12-19).
 */

import { normalizedArtistName } from "@/lib/taste/artist-name";
import { HOME_PREFS, LIBRARY_KINDS, type HomePrefs, type HomeRow, type LibraryKindId } from "./types";

/** Rows no choice can hide: Lately's two and your playlists. */
export const UNHIDEABLE: readonly string[] = ["resume", "on-repeat", "playlists"];
/** Lately's rows, first on every Home, in this order. */
const FIRST: readonly string[] = ["resume", "on-repeat"];
/** Below every music row. */
const LAST = "radio";

/** The most each list holds, so a tampered save can't grow without end. */
const MOST = { order: 64, hidden: 64, pins: 12, less: 500, notInLately: 200 } as const;
/** A row id, a pin's id or a record key: any short text (record keys are made-for-you's album keys). */
const ID_LONGEST = 300;

const text = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= ID_LONGEST;

function ids(v: unknown, most: number, drop: readonly string[] = []): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) if (text(x) && !drop.includes(x) && !out.includes(x) && out.length < most) out.push(x);
  return out;
}

const kinds = (v: unknown, most: number): LibraryKindId[] => ids(v, most).filter((x): x is LibraryKindId => (LIBRARY_KINDS as readonly string[]).includes(x));

/** A pin's row id. */
export const pinId = (p: HomePrefs["pins"][number]) => `pin:${p.kind}:${p.id}`;

/** Choices as stored or sent, made whole and safe: unknown or broken parts read as their defaults, a row that can't be
 *  hidden is never hidden, and the newest word on a record or artist wins. */
export function readHomePrefs(v: unknown): HomePrefs {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const pins: HomePrefs["pins"] = [];
  if (Array.isArray(o.pins)) {
    for (const x of o.pins) {
      const p = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
      if ((p.kind !== "playlist" && p.kind !== "album") || !text(p.id) || pins.length >= MOST.pins) continue;
      if (!pins.some((q) => q.kind === p.kind && q.id === p.id)) pins.push({ kind: p.kind, id: p.id });
    }
  }
  const less = new Map<string, HomePrefs["less"][number]>();
  if (Array.isArray(o.less)) {
    for (const x of o.less) {
      const l = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
      if ((l.kind !== "record" && l.kind !== "artist") || !text(l.key) || typeof l.at !== "string" || Number.isNaN(Date.parse(l.at))) continue;
      const at = new Date(l.at).toISOString();
      const id = `${l.kind}:${l.key}`;
      const had = less.get(id);
      if (!had || had.at < at) less.set(id, { kind: l.kind, key: l.key, at });
    }
  }
  return {
    openTo: o.openTo === "albums" ? "albums" : "home",
    order: ids(o.order, MOST.order),
    hidden: ids(o.hidden, MOST.hidden, UNHIDEABLE),
    pins,
    madeForYou: o.madeForYou !== false,
    // the newest kept when there are too many
    less: [...less.values()].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, MOST.less),
    notInLately: ids(o.notInLately, MOST.notInLately),
    library: (() => {
      const l = o.library && typeof o.library === "object" && !Array.isArray(o.library) ? (o.library as Record<string, unknown>) : {};
      // one kind always shows, so the rail's library is never empty and its right-click always has the way back
      return { order: kinds(l.order, LIBRARY_KINDS.length), hidden: kinds(l.hidden, LIBRARY_KINDS.length - 1) };
    })(),
  };
}

/** Whether a person has chosen anything at all (a person who never opened Edit Home reads exactly as the default). */
export const choseAnything = (p: HomePrefs) => JSON.stringify(p) !== JSON.stringify(HOME_PREFS);

/** Whether a row shows, by the person's choices (a row that can't be hidden always shows). */
export const rowShown = (p: HomePrefs, id: string) => UNHIDEABLE.includes(id) || (!p.hidden.includes(id) && !(id === "made-for-you" && !p.madeForYou));

/** The finding rows' "less like this": whether a record, by its key and artist, is one the person asked for less of. */
export function lessOf(p: HomePrefs): (key: string, artist: string) => boolean {
  if (!p.less.length) return () => false;
  const records = new Set(p.less.filter((l) => l.kind === "record").map((l) => l.key));
  const artists = new Set(p.less.filter((l) => l.kind === "artist").map((l) => normalizedArtistName(l.key)));
  return (key, artist) => records.has(key) || artists.has(normalizedArtistName(artist));
}

/**
 * Home's rows in the person's order, with the locks held: Lately's rows first, Radio last, a row that `joins` another
 * right under it, hidden rows left out (but never one that can't be hidden). The rows the order names take the places
 * they hold by default, in the person's order; a row it doesn't name keeps its default place (so a new row, or a new
 * pin, lands where it would by default). Edit Home sends the whole order, so every row is where the person put it.
 */
export function arrangeRows(rows: readonly HomeRow[], p: HomePrefs): HomeRow[] {
  const shown = rows.filter((r) => rowShown(p, r.id));
  const first = FIRST.flatMap((id) => shown.filter((r) => r.id === id));
  const last = shown.filter((r) => r.id === LAST);
  const joined = shown.filter((r) => r.joins && !FIRST.includes(r.id));
  const middle = shown.filter((r) => !FIRST.includes(r.id) && r.id !== LAST && !joined.includes(r));

  const rank = new Map(p.order.map((id, i) => [id, i]));
  const named = middle.filter((r) => rank.has(r.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  let next = 0;
  const out = middle.map((r) => (rank.has(r.id) ? named[next++] : r));
  for (const j of joined) {
    const at = out.findIndex((r) => r.id === j.joins);
    if (at >= 0) out.splice(at + 1, 0, j);
    else out.push(j);
  }
  return [...first, ...out, ...last];
}
