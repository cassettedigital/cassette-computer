/**
 * What a person has chosen about their Home, in the window (the founder, 2026-12-18, card #1822: "IDEALLY a lot of this
 * customization can happen right in the rail - with right clicks and possibly even some drag and drop action"; of the
 * design round's pictures, "Go with your picks": C-home-round). The choices are lib/home's HomePrefs, kept in the cloud
 * (GET/PUT /api/sync/home/prefs, use-home-prefs.ts) and held by the composer, which makes Home with them for every
 * device and holds the locks (lib/home/prefs.ts): Lately first and never hidden, your playlists never hidden, made for
 * you right under them, Radio last, a hidden row not made at all, and none of it touching the library.
 *
 * This file is the window's side: the moves its menus, Edit Home's sheet and the row grip ask for, worked out on the rows
 * as drawn, and the choices they write. The window draws the composer's arrangeRows at once while the cloud makes Home
 * again. A row that `joins` another moves with it. Pure, so its test (home-prefs.test.ts) runs what the window runs.
 */
import { ROW_NAME_BY_ID } from "@/lib/home/names";
import { UNHIDEABLE, arrangeRows } from "@/lib/home/prefs";
import type { HomePrefs, HomeRow } from "@/lib/home/types";

/** Lately's two rows: first, always. */
export const LATELY_IDS = ["resume", "on-repeat"] as const;
/** The row that stays below every row of the person's music. */
export const LAST_ID = "radio";

type Row = Pick<HomeRow, "id" | "joins">;

/** Home's rows as units that move together: a row and the rows that join it, in the cloud's order. */
export function unitsOf<R extends Row>(rows: readonly R[]): R[][] {
  const units: R[][] = [];
  const unitOf = new Map<string, R[]>();
  for (const r of rows) {
    const host = r.joins ? unitOf.get(r.joins) : undefined;
    if (host) {
      host.push(r);
      unitOf.set(r.id, host);
    } else {
      const u = [r];
      units.push(u);
      unitOf.set(r.id, u);
    }
  }
  return units;
}

const lead = (u: readonly Row[]) => u[0].id;
const isLately = (u: readonly Row[]) => (LATELY_IDS as readonly string[]).includes(lead(u));
const isLast = (u: readonly Row[]) => lead(u) === LAST_ID;

/** Can this row be left off Home? (the composer's locks) */
export const canHide = (id: string) => !UNHIDEABLE.includes(id);

/** Home's rows as the person has them, the composer's own arranging: drawn at once while the cloud makes Home again. */
export const arrange = (rows: readonly HomeRow[], prefs: HomePrefs): HomeRow[] => arrangeRows(rows, prefs);

/** Where a row's unit can go from here, among the rows drawn: never above Lately, never below Radio, Lately never. */
export function moves(rows: readonly Row[], id: string): { up: boolean; down: boolean } {
  const units = unitsOf(rows);
  const at = units.findIndex((u) => lead(u) === id);
  if (at < 0 || isLately(units[at]) || isLast(units[at])) return { up: false, down: false };
  const above = units[at - 1];
  const below = units[at + 1];
  return { up: !!above && !isLately(above), down: !!below && !isLast(below) };
}

/** The order after a row moves one place among the rows drawn (`rows`, as arranged); unchanged where it can't. */
export function move(rows: readonly Row[], id: string, by: -1 | 1): string[] {
  const ids = unitsOf(rows).map(lead);
  const can = moves(rows, id);
  if ((by < 0 && !can.up) || (by > 0 && !can.down)) return ids;
  const at = ids.indexOf(id);
  [ids[at], ids[at + by]] = [ids[at + by], ids[at]];
  return ids;
}

/** The order after a row is put just before another (a row's grip dropped between rows); null to put it last of the
 *  rows that can move. Lately and Radio stay where they are. */
export function place(rows: readonly Row[], id: string, before: string | null): string[] {
  const units = unitsOf(rows);
  const ids = units.map(lead);
  const from = units.find((u) => lead(u) === id);
  if (!from || isLately(from) || isLast(from) || id === before) return ids;
  const rest = ids.filter((x) => x !== id);
  const lately = units.filter(isLately).length;
  const last = rest.indexOf(LAST_ID);
  let at = before === null ? (last < 0 ? rest.length : last) : rest.indexOf(before);
  if (at < 0) return ids;
  at = Math.max(lately, last < 0 ? at : Math.min(at, last));
  rest.splice(at, 0, id);
  return rest;
}

/** The records Lately leaves out (the window fills Lately past the cloud's records from its own plays, so it leaves them
 *  out there too). */
export const notInLatelyOf = (prefs: HomePrefs): Set<string> => new Set(prefs.notInLately);

/** The rows "less like this" reaches: the finding rows (the composer's; the rest are the person's own choices or plays). */
export const FINDING_ROWS: readonly string[] = ["deeper-near", "deeper-far", "a-while", "from-your-mixes", "never-played"];

/** The choices with one more thing shown less (it leaves Lately too), most recent last; a second ask for the same is one. */
export function withLess(prefs: HomePrefs, item: { kind: "record" | "artist"; key: string }, at: Date): HomePrefs {
  const less = prefs.less.filter((x) => !(x.kind === item.kind && x.key === item.key));
  return { ...prefs, less: [...less, { ...item, at: at.toISOString() }] };
}

/** The choices without one thing shown less (Undo, and Edit Home's Remove). */
export function withoutLess(prefs: HomePrefs, item: { kind: "record" | "artist"; key: string }): HomePrefs {
  return { ...prefs, less: prefs.less.filter((x) => !(x.kind === item.kind && x.key === item.key)) };
}

/** The choices with a row hidden or shown again (a row Home never hides stays). */
export function withHidden(prefs: HomePrefs, id: string, hide: boolean): HomePrefs {
  if (!canHide(id)) return prefs;
  const hidden = prefs.hidden.filter((x) => x !== id);
  return { ...prefs, hidden: hide ? [...hidden, id] : hidden };
}

/** The choices with a record left out of Lately, or let back in. */
export function withNotInLately(prefs: HomePrefs, key: string, out: boolean): HomePrefs {
  const keys = prefs.notInLately.filter((x) => x !== key);
  return { ...prefs, notInLately: out ? [...keys, key] : keys };
}

/** A row's name as Home shows it: its shout and answer. */
export const rowName = (id: string, row?: Pick<HomeRow, "shout" | "answer">): string => {
  const n = row ?? ROW_NAME_BY_ID[id];
  return n ? [n.shout, n.answer].filter(Boolean).join(" ") : id;
};

/** Home's rows for Edit Home's sheet: the ones the cloud made, in their order, with the hidden ones back where they'd
 *  sit by default (a hidden row isn't made), so each can be shown again. */
export function rowsToList(rows: readonly HomeRow[], prefs: HomePrefs): Array<Pick<HomeRow, "id" | "joins" | "shout" | "answer">> {
  const out: Array<Pick<HomeRow, "id" | "joins" | "shout" | "answer">> = [...arrangeRows(rows, { ...prefs, hidden: [] })];
  const names = ROW_NAME_BY_ID;
  const ids = Object.keys(names);
  for (const id of prefs.hidden) {
    const name = names[id];
    if (out.some((r) => r.id === id) || !name) continue;
    const after = ids.slice(0, ids.indexOf(id)).reverse().find((x) => out.some((r) => r.id === x));
    const at = after ? out.findIndex((r) => r.id === after) + 1 : out.length;
    out.splice(at, 0, { id, ...name });
  }
  return out;
}

