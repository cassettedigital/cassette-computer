/**
 * Physical buy options: Barnes & Noble, Rough Trade, eBay, and Amazon (when it's on).
 *
 * Founder preference, stated 2026-09-16: Barnes & Noble is the store to lead
 * with, ahead of Amazon or Walmart. eBay stays for a different reason,
 * explicitly not to out-earn anyone: a used copy doesn't pay the artist or
 * the label the way a new one does, but it gets a listener a physical CD or
 * LP in hand fast and cheap. See docs/AFFILIATE_PROGRAM_OPTIONS_2026-09-16.md
 * for the research behind both.
 *
 * B&N and eBay ship untagged today — neither program has been joined yet.
 * The links work and are useful right now; they just don't earn anything
 * until a tracking ID exists. Each lights up independently the same way
 * Amazon does: drop the env var in once enrolled, no code change. See
 * amazon.ts for why Amazon's own option can vanish and reappear on its own.
 *
 * Rough Trade joined 2026-12-17 (the founder: "Amazon, Qobuz, Rough Trade, any
 * reasonably compelling option ... especially if we have a path towards
 * affiliate status"). A record shop that stocks the majors as well as the
 * independents: its US search found 1989 on CD and Strange Desire on LP that
 * day, in a real browser. Its program runs on CJ (about 3%, US only, reported).
 *
 * Books-A-Million joined the same day, the first store to approve Cassette (CJ, 3%, 30-day cookie, music
 * included). It is not in this list: its row shows only when its own catalogue sells the record (the founder:
 * "listed on albums we know they have"), asked for when Buy opens (lib/affiliates/bam-catalog.ts). Its tag lives
 * here with the others.
 */

import { amazonLinksMode, buildAmazonHref } from "./amazon";
import { STORE_KEYS, STORES, storeOffered, type StoreKey } from "@/lib/buy/stores";
import { digitalLinksEarn, qobuzEarns } from "./digital-stores";

export type PhysicalStoreKey = "bn" | "roughtrade" | "ebay" | "amazon";
/** Each one is a store in lib/buy/stores.ts, the one list of stores with their kinds: a new key here fails until it's there. */
const physicalAreStores: PhysicalStoreKey extends StoreKey ? true : never = true;
void physicalAreStores;

export type PhysicalStoreOption = {
  key: PhysicalStoreKey;
  label: string;
  href: string;
  /** The link carries a tracking tag, so a purchase through it can pay Cassette (the disclosure shows then). */
  earns: boolean;
};

/** Founder preference: shown first, and the default before any click is remembered. */
export const DEFAULT_PHYSICAL_STORE_KEY: PhysicalStoreKey = "bn";

/**
 * Set once approved on Impact's Barnes & Noble campaign, ONLY if B&N requires
 * routing through Impact's own tracking domain rather than a direct bn.com
 * link (their own program terms don't say either way pre-approval — see the
 * doc). If unset, the link goes straight to bn.com, untagged.
 */
function bnTrackingPrefix(): string | undefined {
  const v = process.env.BN_IMPACT_TRACKING_PREFIX?.trim();
  return v && v.length > 0 ? v : undefined;
}

/**
 * Links the founder made by hand in a network's own link tool, keyed by
 * artist and album (lowercased). One store button on one album uses it in
 * place of the built link; everything else is unchanged.
 *
 * Empty since 2026-12-20. It held one Sovrn link (Strange Desire's CD at Barnes
 * & Noble) for Sovrn's review; Sovrn turned Cassette down twice, so the link
 * earned nothing while Help named Barnes & Noble as a store that pays. The
 * founder, 2026-12-20: "Take it out". A link goes back in only once its network
 * has approved Cassette, and then it is named in Help in the same change.
 *
 * Production web only, like every tagged link (the Amazon lesson): previews,
 * localhost and the desktop shell keep the plain store link.
 */
const HAND_MADE_LINKS: Record<string, Partial<Record<PhysicalStoreKey, string>>> = {
};

function handMadeLinksOn(): boolean {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) return false;
  return process.env.VERCEL_ENV === "production";
}

function handMadeHref(
  key: PhysicalStoreKey,
  artistName: string,
  albumTitle: string
): string | undefined {
  if (!handMadeLinksOn()) return undefined;
  const id = `${artistName.trim()}|${albumTitle.trim()}`.toLowerCase();
  return HAND_MADE_LINKS[id]?.[key];
}

/**
 * Whether any store link on this build can pay Cassette (a download store's too,
 * digital-stores.ts): a hand-made link, a network prefix or a tag is set, on the live site. The footer's small print says so only then (Sovrn denied us 2026-11-25 partly
 * for "transparency"; Walmart's terms and the FTC want the same line), and says nothing on previews,
 * localhost or the desktop shell, where no link is tagged.
 */
export function storeLinksEarn(): boolean {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) return false;
  if (process.env.VERCEL_ENV !== "production") return false;
  return (
    Object.keys(HAND_MADE_LINKS).length > 0 ||
    Boolean(bnTrackingPrefix() || roughTradeTrackingPrefix() || bamTrackingPrefix() || ebayTrackingPrefix() || ebayCampaignId()) ||
    roughTradeEarns() ||
    amazonLinksMode() === "tagged" ||
    digitalLinksEarn()
  );
}

/**
 * The stores whose links can pay Cassette on this build (live site only, as storeLinksEarn), A to Z by key: Help's
 * commissions paragraph names them (commissionWords in lib/buy/stores.ts). A store gains a line here the day its tag
 * does; stores-pay.test.ts fails while a store's link can earn and isn't named.
 */
export function payingStores(): StoreKey[] {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) return [];
  if (process.env.VERCEL_ENV !== "production") return [];
  const handMade = new Set(Object.values(HAND_MADE_LINKS).flatMap((links) => Object.keys(links)));
  const paying: Record<StoreKey, boolean> = {
    direct: false,
    bandcamp: false,
    apple: false,
    amazon: amazonLinksMode() === "tagged",
    bn: handMade.has("bn") || Boolean(bnTrackingPrefix()),
    bam: !STORES.bam.held && Boolean(bamTrackingPrefix()),
    // its search row's tag, or its own copies' links, tagged in code on the live web (ROUGHTRADE_DEEP): either earns
    roughtrade: handMade.has("roughtrade") || Boolean(roughTradeTrackingPrefix()) || roughTradeEarns(),
    ebay: handMade.has("ebay") || Boolean(ebayTrackingPrefix() || ebayCampaignId()),
    qobuz: qobuzEarns(),
  };
  return (Object.keys(paying) as StoreKey[]).filter((k) => paying[k]).sort();
}

/**
 * The stores Buy can offer on this build, A to Z by key: every store not held (lib/buy/stores.ts), and Amazon only
 * while its links are on (amazonLinksMode). Help's list of the stores in Buy names them (storeKindsWords in
 * lib/buy/stores.ts), so a new store is listed the day it goes in, and Amazon only while Buy offers it.
 */
export function liveStores(): StoreKey[] {
  return STORE_KEYS.filter((k) => storeOffered(k) && (k !== "amazon" || amazonLinksMode() !== "off")).sort();
}

/**
 * bn.com's own search page. Verified live 2026-09-16: a plain GET to
 * /search?q=... returns a real results page, no login, no block on a
 * server-side request. There is also a sharper /s/{barcode} redirect that
 * lands on the single exact product page when the barcode is known, but
 * Cassette doesn't store a barcode/UPC per album yet, so every album gets
 * the search link for now. Swap in the barcode form later without touching
 * any call site: same function, same return type.
 */
function buildBarnesNobleHref(artistName: string, albumTitle: string): string {
  const query = encodeURIComponent(`${artistName} ${albumTitle}`.trim());
  const base = `https://www.barnesandnoble.com/search?q=${query}`;
  const prefix = bnTrackingPrefix();
  return prefix ? `${prefix}${encodeURIComponent(base)}` : base;
}

/**
 * Set once approved on Rough Trade's CJ program: CJ's deep link, everything up
 * to and including "?url=", e.g. https://www.anrdoezrs.net/click-<PID>-<AID>?url=
 * (the destination percent-encoded onto the end). Compare one link from CJ's own
 * link tool against this shape once approved, as with eBay below. Unset, the
 * link goes straight to roughtrade.com, untagged.
 */
function roughTradeTrackingPrefix(): string | undefined {
  const v = process.env.ROUGHTRADE_CJ_TRACKING_PREFIX?.trim();
  return v && v.length > 0 ? v : undefined;
}

/**
 * Rough Trade's own US search (roughtrade.com/en-us/search?q=), read in a real
 * browser 2026-12-17: CDs and LPs with prices, stock and "Notify me" for what's
 * out. It answers a plain server request with a bot check, so nothing here
 * fetches it; the link is the person's to open.
 */
function buildRoughTradeHref(artistName: string, albumTitle: string): string {
  const query = encodeURIComponent(`${artistName} ${albumTitle}`.trim());
  const base = `https://www.roughtrade.com/en-us/search?q=${query}`;
  const prefix = roughTradeTrackingPrefix();
  return prefix ? `${prefix}${encodeURIComponent(base)}` : base;
}

/**
 * Books-A-Million's CJ deep link (approved 2026-12-17), everything up to and including "url=": by default Cassette's
 * evergreen link, https://www.tkqlhce.com/click-101940330-15734439?sid=buy&url= (website 101940330, BAM's evergreen
 * link 15734439, from CJ's own link builder; a test click 302'd into CJ's tracker 2026-12-17). BAM_CJ_TRACKING_PREFIX
 * overrides it. On only where Books-A-Million shows at all (CJ_ACCESS_TOKEN set, bam-catalog.ts) and, like every
 * tagged link (the Amazon lesson), on the live web only: previews, localhost and the desktop shell keep the plain
 * store link. A single record's own page uses CJ's per-record link instead (bam-catalog.ts).
 */
const BAM_EVERGREEN = "https://www.tkqlhce.com/click-101940330-15734439?sid=buy&url=";
function bamTrackingPrefix(): string | undefined {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) return undefined;
  if (process.env.VERCEL_ENV !== "production") return undefined;
  if (!process.env.CJ_ACCESS_TOKEN?.trim()) return undefined;
  return process.env.BAM_CJ_TRACKING_PREFIX?.trim() || BAM_EVERGREEN;
}

/** A Books-A-Million page's link, wrapped in Cassette's CJ link where tags go (the live site); else as it is. */
export function bamTracked(url: string): string {
  const prefix = bamTrackingPrefix();
  return prefix ? `${prefix}${encodeURIComponent(url)}` : url;
}

/** Whether Books-A-Million's links carry Cassette's tag on this build. */
export function bamEarns(): boolean {
  return bamTrackingPrefix() !== undefined;
}

/**
 * Rough Trade's CJ deep link for one record's own page (proved 2026-12-18: three CJ hops, then the exact product page
 * with cjevent on it): Cassette's website 101940330 through Rough Trade US's homepage text link 13728111, which allows
 * deep links. CJ's product search gives no per-product link for Rough Trade, so every copy in its feed goes through this
 * one (lib/affiliates/roughtrade-feed.ts). Tagged on the live web only, like Books-A-Million's: previews, localhost
 * and the desktop shell keep the plain product page.
 */
export const ROUGHTRADE_DEEP = "https://www.kqzyfj.com/click-101940330-13728111?url=";
function roughTradeDeepPrefix(): string | undefined {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) return undefined;
  if (process.env.VERCEL_ENV !== "production") return undefined;
  return ROUGHTRADE_DEEP;
}

/** A Rough Trade product page's link, wrapped in Cassette's CJ link where tags go (the live site); else as it is. */
export function roughTradeTracked(url: string): string {
  const prefix = roughTradeDeepPrefix();
  return prefix ? `${prefix}${encodeURIComponent(url)}` : url;
}

/** Whether Rough Trade's product links carry Cassette's tag on this build. */
export function roughTradeEarns(): boolean {
  return roughTradeDeepPrefix() !== undefined;
}

/**
 * eBay Partner Network runs on impact.com now (its sign-up is an Impact
 * campaign-promo-signup flow, confirmed 2026-09-26), so the tracked link it
 * issues comes in one of two shapes. Set whichever one the EPN/Impact Link
 * Generator hands you after approval; the other stays unset:
 *   EBAY_IMPACT_TRACKING_PREFIX — an Impact-style link, everything up to and
 *     including "?u=", e.g. https://ebay.sjv.io/c/1234567/7654321/9999?u=
 *     (the destination is percent-encoded onto the end, per Impact's docs).
 *   EBAY_CAMPAIGN_ID — the classic EPN form: the 10-digit campaign ID, which
 *     we append with the standard mkevt/mkcid/mkrid/toolid parameters.
 * If neither is set, the link is a plain, untagged eBay search — no approval
 * needed for that to work today. The prefix wins if both are set.
 */
function ebayTrackingPrefix(): string | undefined {
  const v = process.env.EBAY_IMPACT_TRACKING_PREFIX?.trim();
  return v && v.length > 0 ? v : undefined;
}
function ebayCampaignId(): string | undefined {
  const v = process.env.EBAY_CAMPAIGN_ID?.trim();
  return v && v.length > 0 ? v : undefined;
}

/**
 * eBay's own search results, Buy It Now only (LH_BIN=1) so a "buy" link never
 * lands a shopper on an auction they can't act on immediately. The classic
 * parameter set (mkevt/mkcid/mkrid/toolid/campid) is the format publishers
 * document EPN's Link Generator producing; it is not read off an eBay page
 * (their developer docs refuse non-browser requests), so compare one generated
 * link against it once approved. This function is the only place it lives.
 */
function buildEbayHref(artistName: string, albumTitle: string): string {
  const query = encodeURIComponent(`${artistName} ${albumTitle}`.trim());
  const base = `https://www.ebay.com/sch/i.html?_nkw=${query}&LH_BIN=1`;
  const prefix = ebayTrackingPrefix();
  if (prefix) return `${prefix}${encodeURIComponent(base)}`;
  const campid = ebayCampaignId();
  return campid
    ? `${base}&mkevt=1&mkcid=1&mkrid=711-53200-19255-0&siteid=0&toolid=10001&campid=${campid}`
    : base;
}

/**
 * Every physical store to offer for this album, in the founder's preferred
 * order (Barnes & Noble first; Rough Trade, a record shop, next). Amazon is
 * included only when it's actually on (buildAmazonHref returns null under
 * AMAZON_LINKS_MODE=off, the desktop shell). Never empty
 * in practice — B&N and eBay both work with no account and no env var set.
 */
export function buildPhysicalStoreOptions(
  artistName: string,
  albumTitle: string
): PhysicalStoreOption[] {
  const bnHand = handMadeHref("bn", artistName, albumTitle);
  const rtHand = handMadeHref("roughtrade", artistName, albumTitle);
  const ebayHand = handMadeHref("ebay", artistName, albumTitle);
  const options: PhysicalStoreOption[] = [
    {
      key: "bn",
      label: "Barnes & Noble",
      href: bnHand ?? buildBarnesNobleHref(artistName, albumTitle),
      earns: Boolean(bnHand || bnTrackingPrefix()),
    },
    {
      key: "roughtrade",
      label: "Rough Trade",
      href: rtHand ?? buildRoughTradeHref(artistName, albumTitle),
      earns: Boolean(rtHand || roughTradeTrackingPrefix()),
    },
    {
      key: "ebay",
      label: "eBay",
      href: ebayHand ?? buildEbayHref(artistName, albumTitle),
      earns: Boolean(ebayHand || ebayTrackingPrefix() || ebayCampaignId()),
    },
  ];
  const amazonHref = buildAmazonHref(artistName, albumTitle);
  if (amazonHref) {
    options.push({ key: "amazon", label: "Amazon", href: amazonHref, earns: amazonLinksMode() === "tagged" });
  }
  return options;
}
