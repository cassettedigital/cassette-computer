"use client";

/**
 * The one Buy button, a split button (the founder, 2026-11-16, dropdown-sketches): its main half says your
 * store and goes straight there ("Buy on Barnes & Noble", with the price when the store gave us one; just
 * "Buy" in a row of buttons short of room, ActionRow); its chevron opens every store. On the website's rows Buy is a
 * menu at every width (card 1566, the founder, 2026-12-17: "ALWAYS have buy showcase the dropdown menu"): the main half
 * goes and the menu's half says Buy (`alone`), so a press always opens every store, your store first; the windows and
 * panes keep the split. Your store is the one you picked last (kept in this browser, on every record),
 * else our pick (buy.ts). Picking a store in the menu goes there and makes it your button from then on.
 *
 * The menu is built to hold many stores without overwhelming: chips for All, Digital and Physical (a store
 * that sells both shows under each; by what the store sells, never a guess about this record; the one picked last is
 * kept in this browser beside the store, so someone who buys records on vinyl finds Physical picked on the next record:
 * the founder, 2026-12-17, "if I'm an album buyer ... I'd probably want that to be a sticky experience"), stores with
 * a price first (cheapest first), a line, then the rest A to Z, an order that never reshuffles. No row is
 * lit at rest, yours included (the founder, 2026-12-18: "Drop the Bandcamp highlight"). Cassette Direct, your own stores (your Stores page, card 1739) and the ones you go to most come first,
 * quietly (the founder, 2026-12-17: "it should move to the top of the menu, when available. But we shouldn't make a big
 * show of it"). The list fits what the chips leave, easing between sizes, and scrolls past eight. Its head line
 * ("Every store", or the record a song's cover sells) carries a Tip that says once what's true of every row: each store
 * sets its own price and stock, and on a station's page that part of the spend goes to the station (the founder,
 * 2026-11-25: a footnote "should be a tooltip"). Only a commission stays in sight, at the foot, beside the links that
 * earn it, one line with its own "?". Drawn and keyed by the shared
 * menu; this file holds the stores and the memory.
 *
 * Every store's second line is its few words ("New", "Used", "Download") in the store name's mono, then its formats as
 * the kit's marks (vinyl, the CD as a jewel case, cassette), each naming itself when pointed at, and the head's "?" lists
 * what every mark means, for a phone (card 1718; the founder, 2026-12-18: "Every line"). Rough Trade's own copies come
 * from its feed (/api/album/[slug]/roughtrade, asked for with Books-A-Million's): its row goes to the record's own page
 * there, and a record with special copies (exclusive, signed, limited) makes it a fold, open unless this person closed
 * it (kept in this browser for every record, lib/buy/fold.ts), holding the ordinary copies' row and one row a special
 * copy with the copy's own picture (the one named exception to the image ladder, CASSETTE_IMAGES.md). Open, it sits
 * right after the stores the person uses most; closed, in its usual place; settled as Buy opens, never while it's open.
 *
 * Apple's download is asked for when a person points at Buy or opens it (/api/album/[slug]/apple), never
 * while the page renders (or at once, when Apple is the person's store), and joins the stores when Apple has
 * this record. Cassette Direct starts the artist's own checkout (/api/creator/checkout, then Stripe); signed
 * out, its row is the way to sign in.
 *
 * Buy never takes over an app's window (Q5). In the desktop app every row opens in the person's browser,
 * Cassette Direct as the record's page on the website, where the checkout runs signed in. The iPhone's
 * web view needs nothing from here: it hands every other site (a store, Stripe) to Safari itself.
 *
 * Two optional parts for where a record is looked over rather than opened (growth plan 2026-11-25: "buy anything as
 * it plays or as you look over it", floating "on top of the album on hover"). `face` "cover" is this same key's
 * cover form, "Buy" and the chevron on the glass every key over a cover is made of (or a partner page's own fill,
 * `look`), at the foot of the cover (CoverActions.tsx). It opens this same menu, the same stores, order, memory and
 * foot, hung off the page itself so a shelf or the next cover can't cut it off; on the dark glass a glass key opens,
 * or on a partner page's `paper`. `name` heads it with the record it sells, where the cover shows a song from it.
 * `station` names the station whose air led here: the head's Tip says part of what's spent goes to it, and, when it takes
 * support, the last row thanks it for the find (its own support page, a new tab). Without them the button and the
 * menu are as above.
 *
 * `song` says the menu sells one song first (a song row's Buy, the player rail's; the founder 2026-11-27: Buy on a
 * cover buys the record, Buy on a song buys the song, "default to digital and buying the single, but also make it easy to
 * buy the whole album from a pane like this"). Under the song's name come its own rows (lib/song-buy.ts): Apple's
 * download of the song alone, asked for when a person points at Buy (/api/song/[id]/apple) and standing in for its
 * search row once Apple has it, then Bandcamp. A line, then the record's name and the record's own stores, in the
 * album page's order, Apple's whole-record download among them; where the page holds only the song (the rail) they're
 * asked for with Apple's (/api/album/[slug]/stores). The menu leads with the single, never the person's store for
 * records, and has no Digital and Physical chips; picking one of the record's stores still makes it their store.
 *
 * This is the only Buy (the founder, 2026-12-04: "one consistent experience no matter where it pops up"): a page that
 * sells a record draws this, with a store list from lib/buy/lists.ts, never a menu or a store link of its own
 * (scripts/ci/guardrails.mjs buy holds that at every commit). So everything a Buy does comes with it wherever it goes:
 * the same stores and tags, the same memory, and every click counted (lib/buy/click.ts), in any form, with nothing the
 * page that draws it has to remember.
 */

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { inPanelFrame, type Surface } from "@/lib/app-surface";
import { tell } from "@/lib/ask";
import { openOutside } from "@/lib/open-outside";
import { PUBLIC_SITE_URL } from "@/lib/urls";
import { swapAmazonHost } from "@/lib/affiliates/amazon-client";
import { songRows } from "@/lib/song-buy";
import { countBuyClick, type BuyVia } from "@/lib/buy/click";
import { leadStore, shownStores, splitYours, type BuyPrefs } from "@/lib/buy/prefs";
import { noteVisit, oftenCookieValue, oftenStores, readVisits, type Visits } from "@/lib/buy/visits";
import { useBuyPrefs } from "@/lib/buy/prefs-client";
import { storeOffered, storeRow, COMMISSIONS_HELP } from "@/lib/buy/stores";
import { StoreCopyPicture } from "./StoreCopyPicture";
import { FOLD_KEY, foldOpen, placeRoughTrade, readFold, type FoldKept } from "@/lib/buy/fold";
import type { RtBuy } from "@/lib/affiliates/roughtrade-row";
import { BUY_STORE_COOKIE } from "./buy";
import type { BuyOption } from "./types";
import b from "./buy.module.css";
import { AsWritten, Say, Glyph, ICON, KeyStates, Marked, MarksLegend, Menu, MenuFold, MenuHead, MenuLine, MenuLink, Tip, TIP_MAX, splitMainClass, type Mark } from "@discovery/cassette-kit";
import { missed } from "@/lib/fetch-missed";

/** What each store sells, by the store (not by this record): the chips narrow by it. */
const SELLS: Record<BuyOption["key"], ReadonlyArray<"digital" | "physical">> = {
  direct: ["digital"],
  apple: ["digital"],
  bandcamp: ["digital", "physical"],
  qobuz: ["digital"],
  bn: ["physical"],
  roughtrade: ["physical"],
  bam: ["physical"],
  amazon: ["physical"],
  ebay: ["physical"],
};
type Chip = "all" | "digital" | "physical";
const CHIPS: Array<{ id: Chip; label: string }> = [
  { id: "all", label: "All" },
  { id: "digital", label: "Digital" },
  { id: "physical", label: "Physical" },
];

/** A price's amount, for the order (cheapest first): a span's lowest ("$13.99–$29.98"); an unreadable one sorts last
 *  among the priced. */
const amount = (price: string) => {
  const n = Number(/\d[\d,]*(\.\d+)?/.exec(price)?.[0].replace(/,/g, "") ?? NaN);
  return Number.isFinite(n) ? n : Number.MAX_VALUE;
};

/** The list eases from its old height to its new one when the chips change what it holds, or Rough Trade's fold opens or
 *  closes (buy.module.css .list, on the kit's move): `before` notes
 *  the height a moment before the change, and the new height is measured once the rows have changed. */
function useFit(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const was = from.current;
    from.current = null;
    el.style.height = "";
    const to = el.offsetHeight;
    if (was && to && was !== to && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.height = `${was}px`;
      void el.offsetHeight;
      el.style.height = `${to}px`;
    }
    if (el.scrollHeight > el.clientHeight + 4) el.dataset.more = "";
    else delete el.dataset.more;
  }, [dep]);
  const before = () => {
    from.current = ref.current?.offsetHeight ?? null;
  };
  return { ref, before };
}

/** The store clicked last, as Buy kept it before visits were counted: read once, as a first visit. */
/** What the foot's "?" says of commissions: one sentence, the fact and that the price is the same (the /about page's). */
const COMMISSION = "A store may pay Cassette a small share of what you spend; your price stays the same.";

const KEY = "taste:buy-store";
/** How many of the stores you go to most lead the menu after your own list. */
const OFTEN_LEAD = 3;
/** The chip picked last, beside the store: in this browser only. It changes nothing until the menu opens, so no page
 *  drawn per request needs it (the store has a cookie for that) and it is read once the page is up. */
const CHIP_KEY = "taste:buy-chip";

function readChip(): Chip | null {
  try {
    const c = window.localStorage.getItem(CHIP_KEY);
    return c === "all" || c === "digital" || c === "physical" ? c : null;
  } catch {
    return null;
  }
}
function keepChip(chip: Chip) {
  try {
    window.localStorage.setItem(CHIP_KEY, chip);
  } catch {
    // private window or blocked storage: the menu just won't remember
  }
}

/** Each store a person opens from a record's Buy, counted with old visits fading (lib/buy/visits.ts): the stores they
 *  go to most lead after their own list. In this browser; a cookie carries the order to pages drawn per request. */
const VISITS_KEY = "taste:buy-visits";

function readKeptVisits(): Visits {
  try {
    const kept = window.localStorage.getItem(VISITS_KEY);
    if (kept) return readVisits(JSON.parse(kept));
    // the store clicked last, kept before visits were counted: it starts as one visit
    const old = window.localStorage.getItem(KEY);
    return old ? noteVisit({}, old, Date.now()) : {};
  } catch {
    return {};
  }
}
function keepCookie(often: string[]) {
  try {
    document.cookie = `${BUY_STORE_COOKIE}=${encodeURIComponent(oftenCookieValue(often))}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // blocked: the page just draws our pick first
  }
}
/** One more visit to a store; the stores you go to most, after it. */
function keepVisit(key: string): string[] {
  const visits = noteVisit(readKeptVisits(), key, Date.now());
  try {
    window.localStorage.setItem(VISITS_KEY, JSON.stringify(visits));
  } catch {
    // private window or blocked storage: the menu just won't remember
  }
  const often = oftenStores(visits, Date.now());
  keepCookie(often);
  return often;
}

type Stores = { options: BuyOption[]; pick: string | null; apple: boolean };
/** The record a song is on, under the song's rows: its stores, or (left out) asked for once Buy is warmed. */
type SongRecord = { slug: string; title: string; buy?: Stores | null };

/** A song's record's stores: as given, or asked for once (the rail holds only the song); null when it has none. */
function useRecordStores(record: SongRecord | null | undefined) {
  const [got, setGot] = useState<Stores | null | undefined>(undefined);
  const asked = useRef(false);
  const ask = () => {
    if (!record || record.buy !== undefined || asked.current) return;
    asked.current = true;
    fetch(`/api/album/${encodeURIComponent(record.slug)}/stores`)
      .then((r) => (r.ok ? r.json() : missed(r, null)))
      .then((d: { record: { buy: Stores } | null } | null) => setGot(d?.record?.buy ?? null))
      .catch(() => setGot(null));
  };
  const buy = !record ? null : record.buy !== undefined ? record.buy : (got ?? null);
  return { buy: buy && (buy.options.length > 0 || buy.apple) ? buy : null, ask };
}

/** Apple's row, once asked for at `at`: undefined until then, null when Apple doesn't have the record (or the song). */
function useApple(at: string | null, what: string) {
  const [apple, setApple] = useState<BuyOption | null | undefined>(undefined);
  const asked = useRef(false);
  const ask = () => {
    if (!at || asked.current) return;
    asked.current = true;
    fetch(at)
      .then((r) => (r.ok ? r.json() : missed(r, null)))
      .then((d: { apple: { price: string; url: string } | null } | null) => {
        const hit = d?.apple;
        setApple(
          hit
            ? { ...storeRow("apple"), what, price: hit.price, href: hit.url, external: true, sponsored: false }
            : null,
        );
      })
      .catch(() => setApple(null));
  };
  return { apple, ask };
}

/** Amazon's storefront for where you are, or for the country you picked on your Stores page (lib/buy/prefs.ts): asked
 *  for once Buy is warmed, never while the page renders. Null until then, and wherever there's no Amazon row. */
function useAmazonHost(has: boolean, country: string | null) {
  const [host, setHost] = useState<{ host: string; tag: string | null } | null>(null);
  const asked = useRef<string | null>(null);
  const ask = () => {
    const want = country ?? "here";
    if (!has || asked.current === want) return;
    asked.current = want;
    fetch(country ? `/api/geo?choose=${encodeURIComponent(country)}` : "/api/geo")
      .then((r) => (r.ok ? r.json() : missed(r, null)))
      .then((d: { host?: string; tag?: string | null } | null) => setHost(d?.host ? { host: d.host, tag: d.tag ?? null } : null))
      .catch(() => setHost(null));
  };
  // asked before your settings arrived (they're read once the page is up): ask again for the country you picked
  useEffect(() => {
    if (asked.current && asked.current !== (country ?? "here")) ask();
  }, [country]); // eslint-disable-line react-hooks/exhaustive-deps
  return { host, ask };
}

/** A store list as your settings show it: hidden stores gone, Amazon at your storefront once known. */
function asYouSet(list: BuyOption[], prefs: BuyPrefs | null, amazon: { host: string; tag: string | null } | null): BuyOption[] {
  const shown = shownStores(list, prefs);
  return amazon ? shown.map((o) => (o.key === "amazon" ? { ...o, href: swapAmazonHost(o.href, amazon.host, amazon.tag) } : o)) : shown;
}

/** Books-A-Million's row, once asked for at `at` (api/album/[slug]/bam): undefined until then, null when its own
 *  catalogue doesn't sell the record new. It never shows as a blind search (the founder, 2026-12-17: "listed on albums
 *  we know they have"). */
function useBam(at: string | null) {
  const [bam, setBam] = useState<BuyOption | null | undefined>(undefined);
  const asked = useRef(false);
  const ask = () => {
    if (!at || asked.current) return;
    asked.current = true;
    fetch(at)
      .then((r) => (r.ok ? r.json() : missed(r, null)))
      .then((d: { bam: { what: string; formats?: BuyOption["formats"]; price: string; url: string; earns: boolean } | null } | null) => {
        const hit = d?.bam;
        setBam(
          hit
            ? { ...storeRow("bam"), what: hit.what, formats: hit.formats, price: hit.price, href: hit.url, external: true, sponsored: true, earns: hit.earns }
            : null,
        );
      })
      .catch(() => setBam(null));
  };
  return { bam, ask };
}

/** A record sells new where Barnes & Noble is offered (buy.ts): there, Books-A-Million is asked whether it has it. */
const sellsNew = (options: readonly BuyOption[] | undefined) => storeOffered("bam") && Boolean(options?.some((o) => o.key === "bn"));

/** Rough Trade's copies of the record, once asked for at `at` (api/album/[slug]/roughtrade, from its feed, card 1718):
 *  undefined until then, null when the feed has none (its search row stays). */
function useRoughTrade(at: string | null) {
  const [rt, setRt] = useState<RtBuy | null | undefined>(undefined);
  const asked = useRef(false);
  const ask = () => {
    if (!at || asked.current) return;
    asked.current = true;
    fetch(at)
      .then((r) => (r.ok ? r.json() : missed(r, null)))
      .then((d: { roughtrade: RtBuy | null } | null) => setRt(d?.roughtrade ?? null))
      .catch(() => setRt(null));
  };
  return { rt, ask };
}
/** A record with a Rough Trade row (buy.ts: one a shop shelves) asks Rough Trade's feed for its copies. */
const hasRoughTrade = (options: readonly BuyOption[] | undefined) => Boolean(options?.some((o) => o.key === "roughtrade"));
/** Rough Trade's row as its feed has it: its own page, its formats and prices, in place of its search. */
const withRoughTrade = (list: BuyOption[], rt: RtBuy | null | undefined): BuyOption[] =>
  rt ? list.map((o) => (o.key === "roughtrade" ? { ...o, what: "New", formats: rt.formats, price: rt.price, href: rt.href, earns: rt.earns } : o)) : list;

/** The marks a store's line wears (the kit's Marks; card 1718): its formats, each naming itself. */
const SAY: Record<NonNullable<BuyOption["formats"]>[number], string> = { cd: "CD", vinyl: "Vinyl", cassette: "Cassette" };
const formatMarks = (formats: BuyOption["formats"]): Mark[] => (formats ?? []).map((f) => ({ name: f, say: SAY[f] }));
/** Rough Trade's marks with special copies: its formats, and the special mark leading the formats those copies are. */
const roughTradeMarks = (rt: RtBuy): Mark[] => [
  ...formatMarks(rt.formats),
  ...(rt.special ? [{ name: "special" as const, say: rt.special, with: rt.specialFormats }] : []),
];
/** What each mark means, under the head's "?": a phone has no pointer for a mark to name itself. */
const LEGEND: Mark[] = [
  { name: "vinyl", say: "Vinyl" },
  { name: "cd", say: "CD" },
  { name: "cassette", say: "Cassette" },
  { name: "special", say: "Exclusive, signed or limited" },
];

/** Whether this browser closed Rough Trade's fold (lib/buy/fold.ts), read once the page is up. */
function readKeptFold(): FoldKept {
  try {
    return readFold(window.localStorage.getItem(FOLD_KEY));
  } catch {
    return null;
  }
}
function keepFold(v: "open" | "closed") {
  try {
    window.localStorage.setItem(FOLD_KEY, v);
  } catch {
    // private window or blocked storage: the fold just won't remember
  }
}

async function checkout(productId: string): Promise<void> {
  try {
    const res = await fetch("/api/creator/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId }),
    });
    const data = (await res.json().catch(() => null)) as { checkoutUrl?: string; error?: string } | null;
    if (res.ok && data?.checkoutUrl) {
      // Stripe's page never runs in a frame: from the account window's side panel it takes the whole window
      (inPanelFrame() && window.top ? window.top : window).location.href = data.checkoutUrl;
      return;
    }
    await tell(data?.error ?? "Couldn't start the checkout. Try again.");
  } catch {
    await tell("Couldn't reach the checkout. Try again.");
  }
}

export function BuyMenu({
  slug,
  options: known,
  pick,
  apple: askApple,
  signedIn,
  surface = "web",
  face = "split",
  station = null,
  look = "glass",
  paper,
  name,
  song,
  early = false,
  tip: ownTip,
  held = false,
  away = false,
  open,
  onOpenChange,
}: {
  slug: string;
  options: BuyOption[];
  pick: string | null;
  apple: boolean;
  signedIn: boolean;
  surface?: Surface;
  /** "split": the Buy button. "cover": its cover form, at the foot of a cover (CoverActions.tsx). */
  face?: "split" | "cover";
  /** The station whose air led here: its name, and its own support page to thank it for the find. */
  station?: { name: string; thanks: string | null } | null;
  /** the cover face: Cassette's glass, a partner page's own fill, or a song row's quiet line */
  look?: "glass" | "fill" | "line";
  /** the cover face with a partner's fill: its page's paper, for the menu to open on (left out, the device's) */
  paper?: "light" | "dark";
  /** the cover face: the record the stores sell, said at the menu's head, where the cover shows a song from it */
  name?: string;
  /** the menu sells one song first: its catalog id, for Apple's download of it (null for a song we can't name), and the
      record it's on, whose stores follow */
  song?: { id: number | null; record?: SongRecord | null };
  /** the key is in sight for good (the player's rail, a pitch's cover): its stores and prices are asked for a moment
      after it appears, so the menu is whole when it opens */
  early?: boolean;
  /** the head's "?", in the page's own words: a partner's page says it as its own feature (at most TIP_MAX) */
  tip?: string;
  /** `face` "cover": the menu alone, open where it sits, without its key (a pitch shows it beside its key); its stores
      and prices are asked for once it's in place */
  held?: boolean;
  /** `face` "cover": the key alone, its stores `held` elsewhere on the page, held together by `open` (the kit Menu) */
  away?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const outside = surface === "desk";
  // the stores you go to most, most first (lib/buy/visits.ts)
  const [often, setOften] = useState<string[]>([]);
  const [chip, setChip] = useState<Chip>("all");
  const appleAt = !askApple ? null : song ? (song.id ? `/api/song/${song.id}/apple` : null) : `/api/album/${encodeURIComponent(slug)}/apple`;
  const own = useApple(appleAt, song ? "This song" : "Download");
  const apple = own.apple;
  const bamAt = !song && sellsNew(known) ? `/api/album/${encodeURIComponent(slug)}/bam` : null;
  const ownBam = useBam(bamAt);
  const rtAt = !song && hasRoughTrade(known) ? `/api/album/${encodeURIComponent(slug)}/roughtrade` : null;
  const ownRt = useRoughTrade(rtAt);
  // a song's menu: its record's stores, and Apple's download of the whole record, below the song's own rows
  const rec = useRecordStores(song?.record);
  const recApple = useApple(song?.record && rec.buy?.apple ? `/api/album/${encodeURIComponent(song.record.slug)}/apple` : null, "Download");
  const recBam = useBam(song?.record && sellsNew(rec.buy?.options) ? `/api/album/${encodeURIComponent(song.record.slug)}/bam` : null);
  const recRt = useRoughTrade(song?.record && hasRoughTrade(rec.buy?.options) ? `/api/album/${encodeURIComponent(song.record.slug)}/roughtrade` : null);
  const [warm, setWarm] = useState(false);
  const prefs = useBuyPrefs(signedIn);
  const amazonHost = useAmazonHost([...known, ...(song?.record?.buy?.options ?? [])].some((o) => o.key === "amazon") || !!song?.record, prefs?.country ?? null);
  const ask = () => {
    amazonHost.ask();
    own.ask();
    ownBam.ask();
    ownRt.ask();
    rec.ask();
    recApple.ask();
    recBam.ask();
    recRt.ask();
    setWarm(true);
  };
  useEffect(() => {
    if (!early) return;
    const t = setTimeout(ask, 800);
    return () => clearTimeout(t);
  }, [early]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (held) ask();
  }, [held]); // eslint-disable-line react-hooks/exhaustive-deps
  // the record's stores came after the warm (the rail asks for them then): Apple's whole record is asked for now
  useEffect(() => {
    if (warm && rec.buy?.apple) recApple.ask();
    if (warm && rec.buy) recBam.ask();
    if (warm && rec.buy) recRt.ask();
  }, [warm, rec.buy]); // eslint-disable-line react-hooks/exhaustive-deps
  const recordRows = asYouSet(withRoughTrade(rec.buy ? [...rec.buy.options, ...(recApple.apple ? [recApple.apple] : []), ...(recBam.bam ? [recBam.bam] : [])] : [], recRt.rt), prefs, amazonHost.host);
  // Apple's own answer stands in for its search row, where the stores had one (a song's); Rough Trade's feed for its
  // search, where the feed has the record
  const mineRows = withRoughTrade([...(apple ? [...known.filter((o) => o.key !== "apple"), apple] : known), ...(ownBam.bam ? [ownBam.bam] : [])], ownRt.rt);
  const options = asYouSet(song ? songRows(mineRows, recordRows) : mineRows, prefs, amazonHost.host);

  // Rough Trade's fold (lib/buy/fold.ts): open whenever the record has special copies, unless this person closed it,
  // kept in this browser for every record and read once the page is up
  const [fold, setFold] = useState<FoldKept>(null);
  useEffect(() => setFold(readKeptFold()), []);
  const fit = useFit(`${chip} ${fold}`);
  const toggleFold = () => {
    fit.before();
    const next = foldOpen(true, fold) ? "closed" : "open";
    setFold(next);
    keepFold(next);
  };
  const ownSpecial = Boolean(ownRt.rt?.copies.length);
  const recSpecial = Boolean(recRt.rt?.copies.length);
  // where Rough Trade sits is settled as Buy opens, never while it's open, so no row moves under the pointer; a menu
  // held open (a pitch) settles it when the copies arrive
  const [lift, setLift] = useState<{ own: boolean; rec: boolean } | null>(null);
  const liftNow = () => ({ own: foldOpen(ownSpecial, fold), rec: foldOpen(recSpecial, fold) });
  useEffect(() => {
    if (held && (ownRt.rt !== undefined || recRt.rt !== undefined)) setLift(liftNow());
  }, [held, ownRt.rt, recRt.rt]); // eslint-disable-line react-hooks/exhaustive-deps
  const [openHere, setOpenHere] = useState(false);
  const isOpen = open ?? openHere;
  const changeOpen = (o: boolean) => {
    if (o && !isOpen) setLift(liftNow());
    if (open !== undefined) onOpenChange?.(o);
    else setOpenHere(o);
  };
  const lifted = lift ?? liftNow();

  useEffect(() => {
    // the chip picked last, on a record's menu (a song's has none)
    const c = song ? null : readChip();
    if (c) setChip(c);
    const u = oftenStores(readKeptVisits(), Date.now());
    if (u.length > 0) {
      setOften(u);
      // the order as it stands today (old visits fade): the next page drawn per request draws it from the start
      keepCookie(u);
    }
    // Apple as your store: its row (and so the button's link) is asked for at once; never a song row's, of which a
    // page has dozens (each asks when it's pointed at)
    if ((u[0] === "apple" || u[0] === "bam" || u[0] === "roughtrade") && !song) ask();
  }, []); // once, on arrival

  // what you buy (your Stores page) is where a record's menu opens; the chips still switch it for this menu
  useEffect(() => {
    if (!song && prefs && prefs.buys !== "all") setChip(prefs.buys);
  }, [prefs?.buys]); // eslint-disable-line react-hooks/exhaustive-deps

  // Apple, or Amazon in a country of your choosing, as your store: asked for at once, its link is the button's
  useEffect(() => {
    if (song || !prefs) return;
    const first = leadStore(options.map((o) => o.key), prefs, often, pick);
    if (first === "apple" || first === "bam" || first === "roughtrade" || (first === "amazon" && prefs.country)) ask();
  }, [prefs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Apple's and Books-A-Million's rows are asked for once the button has been in view a moment on a computer, not only when it is
  // pointed at, so the menu is whole when it opens rather than filling in under the pointer (the founder,
  // 2026-11-18: "when I open it for the first time... things jump around"). Still never while the page renders.
  const seen = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = seen.current;
    if (!el || (!askApple && !bamAt && !rtAt) || typeof IntersectionObserver === "undefined" || !window.matchMedia("(hover: hover)").matches) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e?.isIntersecting) t = setTimeout(() => (ask(), io.disconnect()), 800);
    });
    io.observe(el);
    return () => {
      clearTimeout(t);
      io.disconnect();
    };
  }, [askApple, bamAt, rtAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cassette Direct, else your first store this record has, else the one you go to most, else our pick (lib/buy/prefs.ts
  // leadStore); a song never leads with the stores a person keeps for records
  const leadKey = song ? (options.some((o) => o.key === pick) ? pick : null) : leadStore(options.map((o) => o.key), prefs, often, pick);
  const lead = options.find((o) => o.key === leadKey) ?? options[0];
  if (!lead) return null;

  // what the key says for a store: its words and its price
  const storeFace = (o: BuyOption) => (
    <Fragment key={o.key}>
      <Say whole={`Buy on ${o.store}`} short="Buy" />
      {o.price && <span className={b.price}>{o.price}</span>}
    </Fragment>
  );

  // every click counted, here where the main half and every row go through, so a Buy drawn anywhere is counted without
  // a word from the page that draws it (lib/buy/click.ts). Before anything else the click does, and beside the link,
  // which the browser still opens as the store's own.
  const form = song ? "song" : face === "cover" ? "cover" : "button";
  const count = (o: BuyOption, ofRecord: boolean, via: BuyVia) =>
    countBuyClick({
      store: o.key,
      earns: o.earns === true,
      priced: o.price != null,
      record: (song ? song.record?.slug : slug) || null,
      song: song?.id ?? null,
      form,
      via,
      usual: (!song || ofRecord) && often[0] === o.key,
      signedIn,
    });

  const choose = (o: BuyOption, ofRecord = false, via: BuyVia = "list") => (e: MouseEvent<HTMLAnchorElement>) => {
    count(o, ofRecord, via);
    // a song's store says nothing about where a person buys records; one of its record's stores does
    if (!song || ofRecord) setOften(keepVisit(o.key));
    if (outside) {
      e.preventDefault();
      openOutside(o.key === "direct" ? `${PUBLIC_SITE_URL}/album/${encodeURIComponent(slug)}` : o.href);
      return;
    }
    if (o.key === "direct" && o.productId && signedIn) {
      e.preventDefault();
      void checkout(o.productId);
    }
  };
  const leaves = (o: BuyOption) => o.external || outside;
  const linkProps = (o: BuyOption) =>
    // the same rel as the menu's store rows: a store link that can earn keeps the referrer (BUG-335)
    leaves(o) ? { target: "_blank", rel: o.sponsored ? "noopener nofollow sponsored" : "noopener noreferrer nofollow" } : {};

  // the order: Cassette Direct, your stores in your order (your Stores page) and the few you go to most; then a price
  // first, cheapest first (unless you turned that off); then the rest A to Z. It never reshuffles while it's open.
  const cheapest = prefs?.cheapest !== false;
  const inOrder = (list: BuyOption[], ofRecord = true) => {
    // a song's own rows keep the single first: your stores are for records
    const { yours, others } = ofRecord ? splitYours(list, prefs, often.slice(0, OFTEN_LEAD)) : { yours: [], others: list };
    return {
      yours,
      priced: cheapest ? others.filter((o) => o.price).sort((x, y) => amount(x.price!) - amount(y.price!)) : [],
      rest: others.filter((o) => !cheapest || !o.price).sort((x, y) => x.store.localeCompare(y.store)),
    };
  };
  const { yours, priced, rest } = placeRoughTrade(inOrder(options, !song), lifted.own);
  const whole = song && recordRows.length > 0 ? placeRoughTrade(inOrder(recordRows), lifted.rec) : null;
  const both = !song && options.some((o) => SELLS[o.key].includes("digital")) && options.some((o) => SELLS[o.key].includes("physical"));
  // the chip kept from another record narrows only a menu that shows the chips: one that sells a single kind shows all
  const kind: Chip = both ? chip : "all";
  const shows = (o: BuyOption) => kind === "all" || SELLS[o.key].includes(kind);
  const yoursShown = yours.some(shows);
  const pricedShown = priced.some(shows);
  const restShown = rest.some(shows);

  // opening puts the focus on your store's row
  const leadItem = (items: HTMLElement[]) => items.find((el) => el.dataset.store === lead.key) ?? items[0];

  // every store's second line: its few words in the store name's mono, then its formats as marks (card 1718)
  const row = (o: BuyOption, ofRecord = false) => {
    const rt = o.key === "roughtrade" ? (ofRecord ? recRt.rt : ownRt.rt) : null;
    if (rt?.copies.length) return roughTradeFold(o, rt, ofRecord);
    return (
      <MenuLink
        key={`${ofRecord ? "record" : "own"}-${o.key}`}
        href={o.href}
        external={leaves(o)}
        sponsored={o.sponsored}
        chosen={false}
        name={o.store}
        what={<Marked words={o.what} marks={formatMarks(o.formats)} />}
        price={o.price}
        go={o.key === "direct" && !outside ? "Buy" : "Open"}
        hidden={!shows(o)}
        store={o.key}
        onPick={choose(o, ofRecord)}
      />
    );
  };
  // Rough Trade with special copies: one row that folds, open unless this person closed it; inside, a picture row
  // for each kind of special copy (its one word, its format, its anniversary words, its price), then the ordinary
  // copies' row with Rough Trade's photo of the standard pressing (the founder, 2026-12-18: "A, the photo").
  // Every one of them is a Rough Trade click, counted as one.
  const roughTradeFold = (o: BuyOption, rt: RtBuy, ofRecord: boolean) => (
    <MenuFold
      key={`${ofRecord ? "record" : "own"}-${o.key}`}
      name={o.store}
      what={<Marked words="New" marks={roughTradeMarks(rt)} />}
      price={rt.price}
      open={foldOpen(true, fold)}
      onToggle={toggleFold}
      store={o.key}
      chosen={false}
      hidden={!shows(o)}
    >
      {rt.copies.map((c) => (
        <MenuLink
          key={c.id}
          href={c.href}
          external={leaves(o)}
          sponsored={o.sponsored}
          chosen={false}
          picture={c.picture ? <StoreCopyPicture src={c.picture} /> : undefined}
          name={c.word}
          what={<Marked words={c.note ?? undefined} marks={formatMarks(c.format ? [c.format] : [])} />}
          price={c.price}
          go="Open"
          store={o.key}
          onPick={choose({ ...o, href: c.href, price: c.price }, ofRecord)}
        />
      ))}
      {rt.plain ? (
        <MenuLink
          href={rt.plain.href}
          external={leaves(o)}
          sponsored={o.sponsored}
          chosen={false}
          picture={rt.plain.picture ? <StoreCopyPicture src={rt.plain.picture} /> : undefined}
          name="New"
          what={<Marked marks={formatMarks(rt.plain.formats)} />}
          price={rt.plain.price}
          go="Open"
          store={o.key}
          onPick={choose({ ...o, href: rt.plain.href, price: rt.plain.price }, ofRecord)}
        />
      ) : null}
    </MenuFold>
  );
  const recordRow = (o: BuyOption) => row(o, true);

  // what's true of every row, said once behind the head's "?" (a Tip is one short sentence): where the money goes on a
  // station's page, and that each store sets its own price; past a Tip's length, the station's share alone
  const share = station ? `Part of what you spend goes to ${station.name}` : null;
  const prices = "each store sets its own price and stock";
  const said = share ? `${share}, and ${prices}.` : `${prices[0].toUpperCase()}${prices.slice(1)}.`;
  const tip = ownTip ?? (said.length <= TIP_MAX ? said : `${share}.`);
  // the one way from Buy to your Stores page (the founder, 2026-12-17: "a single hamburger menu that took you to the
  // customize page", drawn as "Sliders"); signed out, sign in first. In the desktop app it opens in the person's browser,
  // as every store does (the founder: "I'd imagined them just taking you to a browser").
  const storesAt = `${PUBLIC_SITE_URL}/account/stores`;
  const toBrowser = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    openOutside(storesAt);
  };
  const storesKey = outside
    ? { href: storesAt, label: "Your stores", glyph: "sliders" as const, onOpen: toBrowser }
    : { href: signedIn ? "/account/stores" : `/sign-in?callbackUrl=${encodeURIComponent("/account/stores")}`, label: "Your stores", glyph: "sliders" as const };

  // the "?" says what the marks mean wherever a row wears one
  const marked = [...options, ...recordRows].some((o) => o.formats?.length);
  const items = (
    <>
      <MenuHead tip={<Tip say={tip} label="About these stores" legend={marked ? <MarksLegend marks={LEGEND} /> : undefined} />} to={storesKey} overTrack={both}>
        {name ? <AsWritten>{name}</AsWritten> : "Every store"}
      </MenuHead>
      {both && (
        <div className={b.chips} role="group" aria-label="What you want">
          {CHIPS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="menuitemradio"
              aria-checked={chip === c.id}
              tabIndex={-1}
              className={b.chip}
              onClick={() => {
                fit.before();
                setChip(c.id);
                keepChip(c.id);
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div ref={fit.ref} className={b.list}>
        {yours.map((o) => row(o))}
        <MenuLine hidden={!(yoursShown && (pricedShown || restShown))} />
        {priced.map((o) => row(o))}
        <MenuLine hidden={!(pricedShown && restShown)} />
        {rest.map((o) => row(o))}
        {/* a song's record, whole: its name, then its own stores in the album page's order */}
        {whole && song?.record ? (
          <>
            <MenuLine />
            <MenuHead>
              <AsWritten>{song.record.title}</AsWritten>
            </MenuHead>
            {whole.yours.map(recordRow)}
            <MenuLine hidden={!(whole.yours.length > 0 && whole.priced.length + whole.rest.length > 0)} />
            {whole.priced.map(recordRow)}
            <MenuLine hidden={!(whole.priced.length > 0 && whole.rest.length > 0)} />
            {whole.rest.map(recordRow)}
          </>
        ) : null}
        {station?.thanks ? (
          <>
            <MenuLine />
            <MenuLink
              href={station.thanks}
              external
              chosen={false}
              name={`Thank ${station.name} for the find`}
              icon="heart"
              price={null}
              go="Open"
              store="thanks"
              onPick={() =>
                countBuyClick({ store: "thanks", earns: false, priced: false, record: (song ? song.record?.slug : slug) || null, song: song?.id ?? null, form, via: "list", usual: false, signedIn })
              }
            />
          </>
        ) : null}
      </div>
      {/* the one line kept in sight: a store link that earns us a commission says so where the links are, in one tight
          line, its "?" saying the rest (the founder, 2026-12-18: "I don't love trying to over-explain something in an
          area where we can't explain anything whatsoever") */}
      {[...options, ...recordRows].some((o) => o.earns) ? (
        <p className={b.foot}>
          Cassette may earn commissions <Tip say={COMMISSION} label="About commissions" more={{ href: COMMISSIONS_HELP }} />
        </p>
      ) : null}
    </>
  );

  if (face === "cover") {
    return (
      <Menu
        trigger="cover"
        look={look}
        stock={look === "glass" ? "dark" : (paper ?? "auto")}
        align="start"
        title="Buy"
        label="Every store"
        buttonLabel={name ? `Buy ${name}: every store` : "Buy: every store"}
        focusOnOpen={leadItem}
        onWarm={ask}
        held={held}
        away={away}
        open={isOpen}
        onOpenChange={changeOpen}
      >
        {items}
      </Menu>
    );
  }

  return (
    <Menu
      trigger="split"
      align="row"
      label="Every store"
      buttonLabel="Every store"
      brief={<Glyph name="bag" size={ICON.small} />}
      alone="Buy"
      focusOnOpen={leadItem}
      onWarm={ask}
      open={isOpen}
      onOpenChange={changeOpen}
      primary={
        <a
          ref={seen}
          href={lead.href}
          className={splitMainClass}
          data-give="name"
          data-buy=""
          onClick={choose(lead, false, "button")}
          onPointerEnter={ask}
          onFocus={ask}
          {...linkProps(lead)}
        >
          {/* every store's words and price held in one cell, so the key never changes size when the store you keep
              arrives after the page or you pick another (the founder, 2026-12-04) */}
          <KeyStates now={storeFace(lead)} held={options.map(storeFace)} />
          {leaves(lead) && <Glyph name="out" size={12} />}
        </a>
      }
    >
      {items}
    </Menu>
  );
}

/**
 * The Buy in its waiting form (inside the kit's Waiting, a record's loading state): the same split key, its store half
 * holding the words a record's Buy says ("Buy on <store>", "Buy" short of room) and its chevron half, as the kit's
 * Menu draws it waiting, so the row it sits in gives way as the page's will (round skeletons, 2026-12-09).
 */
export function BuyWaiting() {
  const store = (
    <span className={splitMainClass} data-give="name" data-buy="">
      <KeyStates now={<Say whole="Buy on Bandcamp" short="Buy" />} held={[]} />
      <Glyph name="out" size={ICON.small} />
    </span>
  );
  return (
    <Menu trigger="split" align="row" label="Every store" buttonLabel="Every store" primary={store} brief={<Glyph name="bag" size={ICON.small} />} alone="Buy">
      {null}
    </Menu>
  );
}
