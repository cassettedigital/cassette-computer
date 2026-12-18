/**
 * Which of Rough Trade's copies are ours, and what each one is: the matching and the reading of Rough Trade's US feed on
 * CJ (adId 15389541, read 2026-12-18; the trail is in the rough-trade-feed notes, sections 3 to 5), pure, so it's tested
 * on entries written by hand (roughtrade-match.test.ts). The daily refresh that asks CJ and keeps the answer is
 * lib/affiliates/roughtrade-feed.ts; what Buy shows from a record's copies is lib/affiliates/roughtrade-row.ts.
 *
 * What the feed carries, and what we trust of it:
 *   - brand is the artist, title the record's name (sometimes with edition words after it: "(20th Anniversary
 *     Edition)", "- Record Store Day Black Friday 2026", "(Photobooth Series 005)"). Every copy of a record shares its
 *     title, text and link; they differ in barcode, price, labels and picture.
 *   - Special copies are marked by Rough Trade's own labels, almost never by words: customLabel1 "RT Exclusive",
 *     customLabel4 "Signed", "Record Store Day 2026", "RSD Black Friday 2026", "Photbooth Series" (sic).
 *   - The format comes only from Google's category, and it's wrong on some CDs (filed as vinyl, under $20), so a copy
 *     filed as vinyl says vinyl only from $20 up; under that it carries no format mark.
 *   - About 99% carry a barcode, but MusicBrainz knows few of them and none of the exclusives, so the name carries the
 *     match and a barcode only settles it where two of our records share a name.
 *
 * The founder's calls (card 1718, 2026-12-18): in stock only; the words are Signed, Limited only where it's true (Record
 * Store Day, or the copy's own title says limited or numbered), Exclusive for Rough Trade's own (Photobooth Series
 * included, its name dropped), and anniversary words kept ("15th anniversary"). A copy shows on a record only when its
 * artist and name are one of our records alone: when two of ours share the name (Weezer's self-titled records), nothing
 * shows unless a barcode decides.
 *
 * "Limited" reads the copy's own title, never the description: the description is the record's write-up, shared by
 * every copy, and it says "limited" on 292 ordinary in-stock copies (read 2026-12-18), which would make the word untrue.
 */

import { norm } from "../store-words";

/** An item as CJ's product search returns it for Rough Trade (its Shopping fields; the ones we read). */
export type RtEntry = {
  id?: string | null;
  title?: string | null;
  brand?: string | null;
  link?: string | null;
  imageLink?: string | null;
  availability?: string | null;
  gtin?: string | null;
  price?: { amount?: number | string | null; currency?: string | null } | null;
  salePrice?: { amount?: number | string | null; currency?: string | null } | null;
  googleProductCategory?: { name?: string | null } | null;
  customLabel1?: string | null;
  customLabel4?: string | null;
};

export type RtFormat = "vinyl" | "cd" | "cassette";
export type RtKind = "exclusive" | "signed" | "limited";

/** One in-stock copy, read: what we keep of it. */
export type RtCopy = {
  /** Rough Trade's own id for the copy ("R6491-7831"). */
  id: string;
  artist: string;
  /** The feed's own title, as written. */
  title: string;
  format: RtFormat | null;
  kinds: RtKind[];
  /** Anniversary words from the title ("15th anniversary"), or null. */
  note: string | null;
  /** The price a person pays now, in US cents (the sale price where it's lower). */
  cents: number;
  /** The record's page on roughtrade.com (every copy of a record shares it). */
  url: string;
  /** The copy's own picture on Rough Trade's Shopify CDN, or null. */
  picture: string | null;
  gtin: string | null;
};

const MUSIC = "Media > Music & Sound Recordings";
const ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,39}$/;
const PAGE = /^https:\/\/www\.roughtrade\.com\//;
/** The one host a copy's picture may come from (the image exception for store copies, CASSETTE_IMAGES.md). */
export const RT_PICTURE = /^https:\/\/cdn\.shopify\.com\//;
/** Under this a copy filed as vinyl may well be a CD (528 "vinyl" items under $20, 2026-12-18): no format mark. */
const VINYL_FROM_CENTS = 2000;

/** Words that mark a part of a title as the edition's, not the record's. */
const EDITION = /anniversary|\bedition\b|\bdeluxe\b|remaster|\bexpanded\b|\breissue\b|photo?booth|record store day|\brsd\b|black friday|\b\d+\s+years?\b/i;
const RSD = /record store day|\brsd\b/i;
const LIMITED = /\blimited\b|\bnumbered\b/i;
const PHOTOBOOTH = /photo?booth/i;
const NUMBER_WORDS = /^(ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundredth|tenth|twentieth|thirtieth|fortieth|fiftieth|sixtieth|seventieth|eightieth|ninetieth)$/i;

/** A record's name without its edition's words, from the end: "Happy Hollow (20th Anniversary Deluxe Edition) - Record
 *  Store Day Black Friday 2026" is "Happy Hollow"; "Station To Station (50th Anniversary)" is "Station To Station";
 *  "Ghosts (100 Days of Morning) (Photobooth Series 021)" keeps "(100 Days of Morning)". */
export function withoutEdition(title: string): string {
  let t = title.trim();
  for (let i = 0; i < 4; i++) {
    const paren = /\s*[([]([^()[\]]*)[)\]]\s*$/.exec(t);
    if (paren && EDITION.test(paren[1]!)) {
      t = t.slice(0, paren.index).trim();
      continue;
    }
    // a hyphen, an en dash or an em dash (\u2014, as a feed may write one) before the edition's words
    const tail = /\s+[-\u2013\u2014:]\s+([^-\u2013\u2014:]*)$|:\s*([^:]*)$/.exec(t);
    const words = tail ? (tail[1] ?? tail[2] ?? "") : "";
    if (tail && words && EDITION.test(words) && tail.index > 0) {
      t = t.slice(0, tail.index).trim();
      continue;
    }
    break;
  }
  return t;
}

/** How a record is matched: its artist and its name without edition words, folded. */
export function rtKey(artist: string, title: string): string | null {
  const a = norm(artist);
  const t = norm(withoutEdition(title.replace(/\s+CD$/, "")));
  return a && t ? `${a}|${t}` : null;
}

/** The anniversary words a title carries, as the copy's note ("15th anniversary", "10 year anniversary"), or null. */
export function anniversaryNote(title: string): string | null {
  const m = /\b(\d{1,3}(?:st|nd|rd|th)|\d{1,3}\s*-?\s*years?|[a-z]+(?:\s+years?)?)\s+anniversary\b/i.exec(title);
  if (!m) return null;
  const said = m[1]!.replace(/\s*-\s*/, " ").replace(/\s+/g, " ").toLowerCase();
  const first = said.split(" ")[0]!;
  if (!/^\d/.test(first) && !NUMBER_WORDS.test(first)) return null;
  return `${said.replace(/years$/, "year")} anniversary`;
}

const cents = (p: RtEntry["price"]): number | null => {
  const n = Number(p?.amount);
  return Number.isFinite(n) && n > 0 && (p?.currency ?? "USD").toUpperCase() === "USD" ? Math.round(n * 100) : null;
};

/** The copy's format: the category, trusted for CDs and cassettes; vinyl only where the price agrees (from $20); a
 *  title ending in "CD" is a CD whatever its category. */
export function rtFormat(category: string, title: string, priceCents: number): RtFormat | null {
  if (/\sCD$/.test(title.trim())) return "cd";
  if (/Music CDs$/i.test(category)) return "cd";
  if (/Cassette/i.test(category)) return "cassette";
  if (/Records & LPs$/i.test(category)) return priceCents >= VINYL_FROM_CENTS ? "vinyl" : null;
  return null;
}

/** What makes a copy special, by Rough Trade's labels and its own title; [] for an ordinary copy. */
export function rtKinds(e: Pick<RtEntry, "customLabel1" | "customLabel4" | "title">): RtKind[] {
  const l1 = (e.customLabel1 ?? "").trim();
  const l4 = (e.customLabel4 ?? "").trim();
  const title = e.title ?? "";
  const out: RtKind[] = [];
  if (/^RT Exclusive$/i.test(l1) || PHOTOBOOTH.test(l4) || PHOTOBOOTH.test(title)) out.push("exclusive");
  if (/^Signed$/i.test(l4)) out.push("signed");
  if (RSD.test(l4) || RSD.test(title) || LIMITED.test(title)) out.push("limited");
  return out;
}

/** One feed item as a copy we keep, or null: in stock, music, priced in dollars, on Rough Trade's own pages. */
export function rtCopy(e: RtEntry): RtCopy | null {
  if ((e.availability ?? "").trim().toLowerCase() !== "in stock") return null;
  const category = (e.googleProductCategory?.name ?? "").trim();
  if (!category.startsWith(MUSIC)) return null;
  const id = (e.id ?? "").trim();
  const title = (e.title ?? "").trim();
  const artist = (e.brand ?? "").trim();
  const url = (e.link ?? "").trim();
  if (!ID.test(id) || !title || !artist || !PAGE.test(url)) return null;
  const sale = cents(e.salePrice);
  const full = cents(e.price);
  const now = sale !== null && (full === null || sale <= full) ? sale : full;
  if (now === null) return null;
  const pic = (e.imageLink ?? "").trim();
  const gtin = (e.gtin ?? "").replace(/\D/g, "");
  return {
    id,
    artist,
    title,
    format: rtFormat(category, title, now),
    kinds: rtKinds(e),
    note: anniversaryNote(title),
    cents: now,
    url,
    picture: RT_PICTURE.test(pic) ? pic : null,
    gtin: gtin.length >= 11 && gtin.length <= 14 ? gtin : null,
  };
}

/** One of our records, as the matcher needs it. */
export type OurRecord = { id: number; artist: string; title: string };

/** A barcode in one shape: the 12-digit UPC where it is one (a 13-digit EAN starting 0, an 11-digit UPC missing its 0). */
export function barcodeOf(code: string): string {
  const d = code.replace(/\D/g, "");
  if (d.length === 13 && d.startsWith("0")) return d.slice(1);
  if (d.length === 11) return `0${d}`;
  return d;
}

/** Our records each name names more than once: where a barcode has to decide. */
export function sharedNames(records: readonly OurRecord[]): Map<string, number[]> {
  const by = new Map<string, number[]>();
  for (const r of records) {
    const k = rtKey(r.artist, r.title);
    if (!k) continue;
    const ids = by.get(k) ?? [];
    if (!ids.includes(r.id)) ids.push(r.id);
    by.set(k, ids);
  }
  return by;
}

/**
 * Each copy on the one record of ours it is, by artist and name; where two of ours share the name, by a barcode one
 * of them carries (`barcodes`, a record's MusicBrainz barcodes), else nowhere. A copy whose name is none of ours is
 * matched by barcode alone when exactly one record carries it.
 */
export function matchCopies(
  copies: readonly RtCopy[],
  records: readonly OurRecord[],
  barcodes: ReadonlyMap<number, readonly string[]> = new Map(),
): Array<{ albumId: number; copy: RtCopy }> {
  const byName = sharedNames(records);
  const byCode = new Map<string, number[]>();
  for (const [albumId, codes] of barcodes) {
    for (const c of codes) {
      const k = barcodeOf(c);
      const ids = byCode.get(k) ?? [];
      if (!ids.includes(albumId)) ids.push(albumId);
      byCode.set(k, ids);
    }
  }
  const out: Array<{ albumId: number; copy: RtCopy }> = [];
  for (const copy of copies) {
    const key = rtKey(copy.artist, copy.title);
    const named = key ? (byName.get(key) ?? []) : [];
    const coded = copy.gtin ? (byCode.get(barcodeOf(copy.gtin)) ?? []) : [];
    let albumId: number | null = null;
    if (named.length === 1) albumId = named[0]!;
    else if (named.length > 1) {
      const both = named.filter((id) => coded.includes(id));
      if (both.length === 1) albumId = both[0]!;
    } else if (coded.length === 1) albumId = coded[0]!;
    if (albumId !== null) out.push({ albumId, copy });
  }
  return out;
}
