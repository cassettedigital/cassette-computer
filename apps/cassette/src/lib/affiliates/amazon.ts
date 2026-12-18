/**
 * Amazon affiliate links. Direct, visible in the HTML, never through a redirect.
 *
 * On 2026-09-11 Amazon closed the Associates store this tag belongs to for
 * "traffic sources unclear". The previous design sent every click through
 * /api/affiliate/amazon (a redirect hop) from a next/link with rel="noreferrer",
 * so Amazon never saw cassette.digital on any click and the router prefetched
 * the hop on page views (BUG-330). See BUG-335 and
 * docs/AMAZON_ASSOCIATES_CLOSURE_AUDIT_2026-09-11.md. Rules this file enforces:
 *   - the amazon.com URL is rendered straight into the page by the server;
 *   - no redirect, ever; click logging is a beacon fired on click
 *     (POST /api/affiliate/click);
 *   - a tag is attached only when AMAZON_LINKS_MODE=tagged on the Vercel
 *     production deployment: never on previews or localhost (unlisted hosts),
 *     and never from the desktop shell (an installed app is not a listed Site).
 *
 * Geo-routing survives without the hop. The server renders the US link;
 * <AmazonLink> asks GET /api/geo (JSON, not a redirect) which storefront the
 * visitor's country maps to and swaps the host on the client. Earning there
 * still needs that market's own tag (Amazon tags are per marketplace: US -20,
 * most of the EU -21, JP -22); per-market tags are read from
 * AMAZON_ASSOCIATE_TAG_<CC> env vars and left off until one is set.
 */

import { swapAmazonHost } from "./amazon-client";

export { swapAmazonHost };

/** ISO-3166-1 alpha-2 country (from `x-vercel-ip-country`) → Amazon storefront host. */
const AMAZON_HOSTS: Record<string, string> = {
  US: "www.amazon.com",
  CA: "www.amazon.ca",
  MX: "www.amazon.com.mx",
  BR: "www.amazon.com.br",
  GB: "www.amazon.co.uk",
  IE: "www.amazon.co.uk", // no standalone Irish storefront → .co.uk
  DE: "www.amazon.de",
  AT: "www.amazon.de", // Austria shops on the German store
  CH: "www.amazon.de", // Switzerland has no local store; ships from .de
  FR: "www.amazon.fr",
  BE: "www.amazon.com.be",
  NL: "www.amazon.nl",
  IT: "www.amazon.it",
  ES: "www.amazon.es",
  PT: "www.amazon.es", // no Portuguese storefront → .es
  SE: "www.amazon.se",
  PL: "www.amazon.pl",
  TR: "www.amazon.com.tr",
  AE: "www.amazon.ae",
  SA: "www.amazon.sa",
  EG: "www.amazon.eg",
  IN: "www.amazon.in",
  JP: "www.amazon.co.jp",
  SG: "www.amazon.sg",
  AU: "www.amazon.com.au",
};

const DEFAULT_HOST = "www.amazon.com";

/** Every country with an Amazon storefront here (the Stores page offers these: lib/buy/prefs.ts STORE_COUNTRIES, held
 *  equal by prefs.test.ts). */
export const AMAZON_COUNTRIES = Object.keys(AMAZON_HOSTS);

/**
 * US associate tag fallback. This is Cassette's own tracking ID on the
 * Associates account; AMAZON_ASSOCIATE_TAG overrides it in Vercel.
 */
const US_TAG_FALLBACK = "cassettedigital-20";

/** Storefront host → env var holding that marketplace's associate tag. */
const TAG_ENV_BY_HOST: Record<string, string> = {
  "www.amazon.ca": "AMAZON_ASSOCIATE_TAG_CA",
  "www.amazon.com.mx": "AMAZON_ASSOCIATE_TAG_MX",
  "www.amazon.com.br": "AMAZON_ASSOCIATE_TAG_BR",
  "www.amazon.co.uk": "AMAZON_ASSOCIATE_TAG_UK",
  "www.amazon.de": "AMAZON_ASSOCIATE_TAG_DE",
  "www.amazon.fr": "AMAZON_ASSOCIATE_TAG_FR",
  "www.amazon.com.be": "AMAZON_ASSOCIATE_TAG_BE",
  "www.amazon.nl": "AMAZON_ASSOCIATE_TAG_NL",
  "www.amazon.it": "AMAZON_ASSOCIATE_TAG_IT",
  "www.amazon.es": "AMAZON_ASSOCIATE_TAG_ES",
  "www.amazon.se": "AMAZON_ASSOCIATE_TAG_SE",
  "www.amazon.pl": "AMAZON_ASSOCIATE_TAG_PL",
  "www.amazon.com.tr": "AMAZON_ASSOCIATE_TAG_TR",
  "www.amazon.ae": "AMAZON_ASSOCIATE_TAG_AE",
  "www.amazon.sa": "AMAZON_ASSOCIATE_TAG_SA",
  "www.amazon.eg": "AMAZON_ASSOCIATE_TAG_EG",
  "www.amazon.in": "AMAZON_ASSOCIATE_TAG_IN",
  "www.amazon.co.jp": "AMAZON_ASSOCIATE_TAG_JP",
  "www.amazon.sg": "AMAZON_ASSOCIATE_TAG_SG",
  "www.amazon.com.au": "AMAZON_ASSOCIATE_TAG_AU",
};

/**
 * Whether Amazon links render, and whether they carry a tag.
 *   off      - no Amazon links at all. THE DEFAULT: the Associates store was
 *              closed on 2026-09-11, the appeal and the re-join request were
 *              both refused as final, and Amazon's notice requires every link to
 *              its site to come down. Also forced for the desktop shell
 *              (DESKTOP_BUILD at build time, CASSETTE_PLAYER_TOKEN at runtime).
 *   untagged - plain amazon.* links with no tag. Opt in explicitly.
 *   tagged   - links carry the tag. Only with an Associates account in good
 *              standing, and honored only when VERCEL_ENV is "production";
 *              previews and localhost render untagged.
 */
export type AmazonLinksMode = "off" | "untagged" | "tagged";

export function amazonLinksMode(): AmazonLinksMode {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) {
    return "off";
  }
  const raw = (process.env.AMAZON_LINKS_MODE ?? "").trim().toLowerCase();
  if (raw === "untagged") return "untagged";
  if (raw === "tagged") {
    return process.env.VERCEL_ENV === "production" ? "tagged" : "untagged";
  }
  return "off";
}

function tagForHost(host: string): string | undefined {
  if (amazonLinksMode() !== "tagged") return undefined;
  if (host === DEFAULT_HOST) {
    return process.env.AMAZON_ASSOCIATE_TAG ?? US_TAG_FALLBACK;
  }
  const envVar = TAG_ENV_BY_HOST[host];
  const tag = envVar ? process.env[envVar] : undefined;
  return tag && tag.length > 0 ? tag : undefined;
}

export type AmazonMarketplace = {
  /** Uppercased ISO country we resolved from, or null when unknown (e.g. local dev). */
  country: string | null;
  /** Amazon storefront host, e.g. "www.amazon.co.uk". */
  host: string;
  /** Associate tag for this storefront, or undefined when none applies (mode, or no tag for that market). */
  tag?: string;
};

/**
 * Resolve a visitor's country to the Amazon storefront and the tag (if any)
 * to attach. Unknown / unmapped countries fall back to the US storefront.
 */
export function resolveAmazonMarketplace(
  countryCode?: string | null
): AmazonMarketplace {
  const country = countryCode ? countryCode.toUpperCase() : null;
  const host = (country && AMAZON_HOSTS[country]) || DEFAULT_HOST;
  return { country, host, tag: tagForHost(host) };
}

/**
 * Build the final Amazon search URL for a resolved marketplace. Defaults to the
 * US storefront.
 */
export function buildAmazonSearchUrl(
  artistName: string,
  albumTitle: string,
  marketplace: AmazonMarketplace = resolveAmazonMarketplace("US")
): string {
  const query = encodeURIComponent(`${artistName} ${albumTitle}`.trim());
  const base = `https://${marketplace.host}/s?k=${query}`;
  return marketplace.tag ? `${base}&tag=${marketplace.tag}` : base;
}

/**
 * The href a server component renders for the "Find on Amazon" button: the US
 * storefront search, tagged by mode. Null when Amazon links are off (desktop).
 * <AmazonLink> may swap the host on the client after asking /api/geo.
 */
export function buildAmazonHref(
  artistName: string,
  albumTitle: string
): string | null {
  if (amazonLinksMode() === "off") return null;
  return buildAmazonSearchUrl(artistName, albumTitle, resolveAmazonMarketplace("US"));
}
