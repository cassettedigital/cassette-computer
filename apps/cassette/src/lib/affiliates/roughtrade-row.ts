/**
 * What Buy shows of a record's Rough Trade copies (card 1718; the founder's calls, 2026-12-18): one row for Rough
 * Trade, its few words "New" and the formats it has; where it has special copies, a fold holding one row for the
 * ordinary copies and one picture row for each kind of special copy (copies sharing a word and a format merge into one, priced as a span), each with one word (Signed, else Exclusive, else Limited), its
 * format, any anniversary words, and its price. Pure, so it's tested on its own (roughtrade-row.test.ts); the copies
 * come from the daily refresh's table (lib/affiliates/roughtrade-store.ts) through api/album/[slug]/roughtrade, which
 * tags the links on the live web (physical-stores.ts roughTradeTracked).
 */

import { money } from "../store-words";
import type { RtFormat, RtKind } from "./roughtrade-match";

/** One kept copy, as the table holds it. */
export type KeptCopy = {
  id: string;
  format: RtFormat | null;
  kinds: RtKind[];
  note: string | null;
  cents: number;
  url: string;
  picture: string | null;
};

export type RtWord = "Signed" | "Exclusive" | "Limited";

/** One special copy's row. */
export type RtCopyRow = { id: string; word: RtWord; format: RtFormat | null; note: string | null; price: string; href: string; picture: string | null };

/** Rough Trade's row for a record, from its copies in the feed. */
export type RtBuy = {
  /** Where the row goes: the record's page on Rough Trade (every copy shares it), tagged where tags go. */
  href: string;
  /** The formats it has, in Buy's order (CD, vinyl, cassette). */
  formats: RtFormat[];
  /** Its price, or the span of its prices ("$16.99–$54.00"). */
  price: string;
  /** The ordinary copies' row in the fold, last, with the cheapest one's own picture; null when every copy is special. */
  plain: { formats: RtFormat[]; price: string; href: string; picture: string | null } | null;
  /** The special copies, cheapest first; [] for a record with none (then there's no fold). */
  copies: RtCopyRow[];
  /** What the special mark says ("An exclusive vinyl", "Exclusive and signed vinyl"), or null. */
  special: string | null;
  /** The formats the special copies come in: the special mark lights them. */
  specialFormats: RtFormat[];
  earns: boolean;
};

const ORDER: RtFormat[] = ["cd", "vinyl", "cassette"];
const formatsOf = (copies: readonly KeptCopy[]): RtFormat[] => ORDER.filter((f) => copies.some((c) => c.format === f));

const span = (copies: readonly KeptCopy[]): string => {
  const cents = copies.map((c) => c.cents);
  const lo = Math.min(...cents);
  const hi = Math.max(...cents);
  return lo === hi ? money(lo / 100, "USD") : `${money(lo / 100, "USD")}–${money(hi / 100, "USD")}`;
};

/** A special copy's one word: Signed, else Exclusive, else Limited. */
export function wordOf(kinds: readonly RtKind[]): RtWord | null {
  if (kinds.includes("signed")) return "Signed";
  if (kinds.includes("exclusive")) return "Exclusive";
  if (kinds.includes("limited")) return "Limited";
  return null;
}

const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const ONE: Record<RtFormat, string> = { vinyl: "vinyl", cd: "CD", cassette: "cassette" };
const MANY: Record<RtFormat, string> = { vinyl: "vinyls", cd: "CDs", cassette: "cassettes" };

/** What the special mark says: "An exclusive vinyl", "Two exclusive vinyls", "Exclusive and signed vinyl", "A signed
 *  copy" where the format isn't sure. */
export function specialSay(rows: ReadonlyArray<Pick<RtCopyRow, "word" | "format">>): string | null {
  if (!rows.length) return null;
  const words = (["Exclusive", "Signed", "Limited"] as const).filter((w) => rows.some((r) => r.word === w)).map((w) => w.toLowerCase());
  const formats = [...new Set(rows.map((r) => r.format))];
  const format = formats.length === 1 ? formats[0]! : null;
  const n = rows.length;
  if (words.length === 1) {
    const noun = n === 1 ? (format ? ONE[format] : "copy") : format ? MANY[format] : "copies";
    if (n === 1) return `${/^[aeiou]/.test(words[0]!) ? "An" : "A"} ${words[0]} ${noun}`;
    return `${COUNT[n] ?? String(n)} ${words[0]} ${noun}`;
  }
  const said = words.length === 2 ? `${words[0]} and ${words[1]}` : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  // vinyl is said as a mass, so two of them are still "vinyl"; a CD or a cassette counts
  const noun = format === "vinyl" ? "vinyl" : format ? (n === 1 ? ONE[format] : MANY[format]) : n === 1 ? "copy" : "copies";
  return `${said[0]!.toUpperCase()}${said.slice(1)} ${noun}`;
}

/** Rough Trade's row for a record from its kept copies, or null when it has none (Buy keeps the search row then). */
export function roughTradeRow(copies: readonly KeptCopy[], tag: (url: string) => string, earns: boolean): RtBuy | null {
  if (!copies.length) return null;
  const sorted = [...copies].sort((a, z) => a.cents - z.cents || a.id.localeCompare(z.id));
  const plain = sorted.filter((c) => wordOf(c.kinds) === null);
  const special = sorted.filter((c) => wordOf(c.kinds) !== null);
  // copies that share a word and a format are one row with their price span (the founder, 2026-12-18: "Yes, merge
  // them"): the cheapest copy's picture and link, and its anniversary words only where every copy says the same
  const groups = new Map<string, KeptCopy[]>();
  for (const c of special) {
    const key = `${wordOf(c.kinds)}|${c.format ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const rows: RtCopyRow[] = [...groups.values()].map((group) => {
    const first = group[0]!;
    const notes = new Set(group.map((c) => c.note));
    return {
      id: first.id,
      word: wordOf(first.kinds)!,
      format: first.format,
      note: notes.size === 1 ? first.note : null,
      price: span(group),
      href: tag(first.url),
      picture: first.picture ?? group.find((c) => c.picture)?.picture ?? null,
    };
  });
  // the special mark still counts the copies themselves ("Two exclusive vinyls")
  const each = special.map((c) => ({ word: wordOf(c.kinds)!, format: c.format }));
  return {
    href: tag((plain[0] ?? sorted[0]!).url),
    formats: formatsOf(sorted),
    price: span(sorted),
    // the founder, 2026-12-18, picking A: the ordinary copies get Rough Trade's own photo of the standard pressing, in
    // the same place as a special copy's, and sit below them
    plain: plain.length
      ? { formats: formatsOf(plain), price: span(plain), href: tag(plain[0]!.url), picture: plain[0]!.picture ?? plain.find((c) => c.picture)?.picture ?? null }
      : null,
    copies: rows,
    special: specialSay(each),
    specialFormats: formatsOf(special),
    earns,
  };
}
