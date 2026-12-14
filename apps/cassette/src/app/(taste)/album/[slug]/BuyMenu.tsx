"use client";

/**
 * The one Buy button, a split button (the founder, 2026-11-16, dropdown-sketches): its main half says your
 * store and goes straight there ("Buy on Barnes & Noble", with the price when the store gave us one; just
 * "Buy" in a row of buttons short of room, ActionRow); its chevron opens every store. Your store is the one you picked last (kept in this browser, on every record),
 * else our pick (buy.ts). Picking a store in the menu goes there and makes it your button from then on.
 *
 * The menu is built to hold many stores without overwhelming: chips for All, Digital and Physical (a store
 * that sells both shows under each; by what the store sells, never a guess about this record), stores with
 * a price first (cheapest first), a line, then the rest A to Z, an order that never reshuffles. Your store
 * wears the lift. The list fits what the chips leave, easing between sizes, and scrolls past eight. Its head line
 * ("Every store", or the record a song's cover sells) carries a Tip that says once what's true of every row: each store
 * sets its own price and stock, and on a station's page that part of the spend goes to the station (the founder,
 * 2026-11-25: a footnote "should be a tooltip"). Only a commission stays in sight, at the foot, beside the links that
 * earn it. Drawn and keyed by the shared
 * menu; this file holds the stores and the memory.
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
import { songRows } from "@/lib/song-buy";
import { countBuyClick, type BuyVia } from "@/lib/buy/click";
import { BUY_STORE_COOKIE } from "./buy";
import type { BuyOption } from "./types";
import b from "./buy.module.css";
import { Say, Glyph, ICON, KeyStates, Menu, MenuHead, MenuLine, MenuLink, Tip, TIP_MAX, splitMainClass } from "@discovery/cassette-kit";

/** What each store sells, by the store (not by this record): the chips narrow by it. */
const SELLS: Record<BuyOption["key"], ReadonlyArray<"digital" | "physical">> = {
  direct: ["digital"],
  apple: ["digital"],
  bandcamp: ["digital", "physical"],
  bn: ["physical"],
  amazon: ["physical"],
  ebay: ["physical"],
};
type Chip = "all" | "digital" | "physical";
const CHIPS: Array<{ id: Chip; label: string }> = [
  { id: "all", label: "All" },
  { id: "digital", label: "Digital" },
  { id: "physical", label: "Physical" },
];

/** A price's amount, for the order (cheapest first); an unreadable one sorts last among the priced. */
const amount = (price: string) => {
  const n = Number(price.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : Number.MAX_VALUE;
};

/** The list eases from its old height to its new one when the chips change what it holds: `before` notes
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

const KEY = "taste:buy-store";

function readUsual(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function keepCookie(key: string) {
  try {
    document.cookie = `${BUY_STORE_COOKIE}=${encodeURIComponent(key)}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // blocked: the page just draws our pick first
  }
}
function keepUsual(key: string) {
  keepCookie(key);
  try {
    window.localStorage.setItem(KEY, key);
  } catch {
    // private window or blocked storage: the menu just won't remember
  }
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
      .then((r) => (r.ok ? r.json() : null))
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
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { apple: { price: string; url: string } | null } | null) => {
        const hit = d?.apple;
        setApple(
          hit
            ? { key: "apple", group: "Digital", store: "Apple", what, price: hit.price, href: hit.url, external: true, sponsored: false }
            : null,
        );
      })
      .catch(() => setApple(null));
  };
  return { apple, ask };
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
  const [usual, setUsual] = useState<string | null>(null);
  const [chip, setChip] = useState<Chip>("all");
  const appleAt = !askApple ? null : song ? (song.id ? `/api/song/${song.id}/apple` : null) : `/api/album/${encodeURIComponent(slug)}/apple`;
  const own = useApple(appleAt, song ? "This song" : "Download");
  const apple = own.apple;
  // a song's menu: its record's stores, and Apple's download of the whole record, below the song's own rows
  const rec = useRecordStores(song?.record);
  const recApple = useApple(song?.record && rec.buy?.apple ? `/api/album/${encodeURIComponent(song.record.slug)}/apple` : null, "Download");
  const [warm, setWarm] = useState(false);
  const ask = () => {
    own.ask();
    rec.ask();
    recApple.ask();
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
  }, [warm, rec.buy]); // eslint-disable-line react-hooks/exhaustive-deps
  const recordRows = rec.buy ? (recApple.apple ? [...rec.buy.options, recApple.apple] : rec.buy.options) : [];
  // Apple's own answer stands in for its search row, where the stores had one (a song's)
  const mineRows = apple ? [...known.filter((o) => o.key !== "apple"), apple] : known;
  const options = song ? songRows(mineRows, recordRows) : mineRows;
  const fit = useFit(chip);

  useEffect(() => {
    const u = readUsual();
    if (u) {
      setUsual(u);
      // a choice made before the cookie existed: the next page drawn per request draws it from the start
      if (!document.cookie.includes(`${BUY_STORE_COOKIE}=`)) keepCookie(u);
    }
    // Apple as your store: its row (and so the button's link) is asked for at once; never a song row's, of which a
    // page has dozens (each asks when it's pointed at)
    if (u === "apple" && !song) ask();
  }, []); // once, on arrival

  // Apple's row is asked for once the button has been in view a moment on a computer, not only when it is
  // pointed at, so the menu is whole when it opens rather than filling in under the pointer (the founder,
  // 2026-11-18: "when I open it for the first time... things jump around"). Still never while the page renders.
  const seen = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = seen.current;
    if (!el || !askApple || typeof IntersectionObserver === "undefined" || !window.matchMedia("(hover: hover)").matches) return;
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
  }, [askApple]); // eslint-disable-line react-hooks/exhaustive-deps

  // a song never leads with the store a person keeps for records
  const mine = !song && usual && options.some((o) => o.key === usual) ? usual : null;
  const lead = options.find((o) => o.key === (mine ?? pick)) ?? options[0];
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
      usual: (!song || ofRecord) && usual === o.key,
      signedIn,
    });

  const choose = (o: BuyOption, ofRecord = false, via: BuyVia = "list") => (e: MouseEvent<HTMLAnchorElement>) => {
    count(o, ofRecord, via);
    // a song's store says nothing about where a person buys records; one of its record's stores does
    if (!song || ofRecord) {
      keepUsual(o.key);
      setUsual(o.key);
    }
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

  // the order: a price first, cheapest first; then the rest A to Z. It never reshuffles.
  const inOrder = (list: BuyOption[]) => ({
    priced: list.filter((o) => o.price).sort((x, y) => amount(x.price!) - amount(y.price!)),
    rest: list.filter((o) => !o.price).sort((x, y) => x.store.localeCompare(y.store)),
  });
  const { priced, rest } = inOrder(options);
  const whole = song && recordRows.length > 0 ? inOrder(recordRows) : null;
  const shows = (o: BuyOption) => chip === "all" || SELLS[o.key].includes(chip);
  const both = !song && options.some((o) => SELLS[o.key].includes("digital")) && options.some((o) => SELLS[o.key].includes("physical"));
  const pricedShown = priced.some(shows);
  const restShown = rest.some(shows);

  // opening puts the focus on your store's row
  const leadItem = (items: HTMLElement[]) => items.find((el) => el.dataset.store === lead.key) ?? items[0];

  const row = (o: BuyOption, ofRecord = false) => (
    <MenuLink
      key={`${ofRecord ? "record" : "own"}-${o.key}`}
      href={o.href}
      external={leaves(o)}
      sponsored={o.sponsored}
      chosen={o === lead}
      name={o.store}
      what={o.what}
      price={o.price}
      go={o.key === "direct" && !outside ? "Buy" : "Open"}
      hidden={!shows(o)}
      store={o.key}
      onPick={choose(o, ofRecord)}
    />
  );
  const recordRow = (o: BuyOption) => row(o, true);

  // what's true of every row, said once behind the head's "?" (a Tip is one short sentence): where the money goes on a
  // station's page, and that each store sets its own price; past a Tip's length, the station's share alone
  const share = station ? `Part of what you spend goes to ${station.name}` : null;
  const prices = "each store sets its own price and stock";
  const said = share ? `${share}, and ${prices}.` : `${prices[0].toUpperCase()}${prices.slice(1)}.`;
  const tip = ownTip ?? (said.length <= TIP_MAX ? said : `${share}.`);

  const items = (
    <>
      <MenuHead tip={<Tip say={tip} label="About these stores" />}>{name ?? "Every store"}</MenuHead>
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
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div ref={fit.ref} className={b.list}>
        {priced.map((o) => row(o))}
        <MenuLine hidden={!(pricedShown && restShown)} />
        {rest.map((o) => row(o))}
        {/* a song's record, whole: its name, then its own stores in the album page's order */}
        {whole && song?.record ? (
          <>
            <MenuLine />
            <MenuHead>{song.record.title}</MenuHead>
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
      {/* the one line kept in sight: a store link that earns us a commission says so where the links are */}
      {[...options, ...recordRows].some((o) => o.earns) ? <p className={b.foot}>Some store links may earn Cassette a small commission.</p> : null}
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
        open={open}
        onOpenChange={onOpenChange}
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
      focusOnOpen={leadItem}
      onWarm={ask}
      primary={
        <a
          ref={seen}
          href={lead.href}
          className={splitMainClass}
          data-give="name"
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
    <span className={splitMainClass} data-give="name">
      <KeyStates now={<Say whole="Buy on Bandcamp" short="Buy" />} held={[]} />
      <Glyph name="out" size={ICON.small} />
    </span>
  );
  return (
    <Menu trigger="split" align="row" label="Every store" buttonLabel="Every store" primary={store}>
      {null}
    </Menu>
  );
}
