/**
 * Physical buy options: Barnes & Noble, eBay, and Amazon (when it's on).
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
 */

import { amazonLinksMode, buildAmazonHref } from "./amazon";

export type PhysicalStoreKey = "bn" | "ebay" | "amazon";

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
 * Sovrn Commerce (2026-11-15): Sovrn approves a site only after it sees real
 * clicks on one of its links from a page on that site, and its reviewer looks
 * for the link on the site for the ~5 business days of review. This is that
 * link: the Strange Desire CD at Barnes & Noble. It shows on the album page,
 * the Bleachers artist page and anywhere else that album's buy row appears.
 * Keep it up until Sovrn answers.
 *
 * Production web only, like every tagged link (the Amazon lesson): previews,
 * localhost and the desktop shell keep the plain store link.
 */
const HAND_MADE_LINKS: Record<string, Partial<Record<PhysicalStoreKey, string>>> = {
  "bleachers|strange desire": { bn: "https://sovrn.co/1hn7lpk" },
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
 * Whether any store link on this build can pay Cassette: a hand-made link, a network prefix or a tag is
 * set, on the live site. The footer's small print says so only then (Sovrn denied us 2026-11-25 partly
 * for "transparency"; Walmart's terms and the FTC want the same line), and says nothing on previews,
 * localhost or the desktop shell, where no link is tagged.
 */
export function storeLinksEarn(): boolean {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) return false;
  if (process.env.VERCEL_ENV !== "production") return false;
  return (
    Object.keys(HAND_MADE_LINKS).length > 0 ||
    Boolean(bnTrackingPrefix() || ebayTrackingPrefix() || ebayCampaignId()) ||
    amazonLinksMode() === "tagged"
  );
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
 * order. Amazon is included only when it's actually on (buildAmazonHref
 * returns null under AMAZON_LINKS_MODE=off, the desktop shell). Never empty
 * in practice — B&N and eBay both work with no account and no env var set.
 */
export function buildPhysicalStoreOptions(
  artistName: string,
  albumTitle: string
): PhysicalStoreOption[] {
  const bnHand = handMadeHref("bn", artistName, albumTitle);
  const ebayHand = handMadeHref("ebay", artistName, albumTitle);
  const options: PhysicalStoreOption[] = [
    {
      key: "bn",
      label: "Barnes & Noble",
      href: bnHand ?? buildBarnesNobleHref(artistName, albumTitle),
      earns: Boolean(bnHand || bnTrackingPrefix()),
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
