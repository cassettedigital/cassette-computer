/**
 * A time of day the way the person's country tells it: 24-hour wherever the country uses it, 12-hour for the US and
 * the other 12-hour countries (board card 1743; the founder, 2026-12-17: "24-hour wherever the person's country uses
 * it ... no setting until someone asks for one").
 *
 * Where the country comes from, in order:
 *   1. the browser's languages, when one carries a region ("en-GB", "de-DE"): its region;
 *   2. otherwise (a plain "en", as psy-q's Firefox says) the visitor's country, from Vercel's `x-vercel-ip-country`
 *      (lib/clock/use-clock.ts asks /api/geo for it in the browser; a page built per request reads the header);
 *   3. neither: 24-hour.
 * The country decides the clock and nothing else.
 *
 * Why a list and not the browser's own Intl: a browser only applies a region's clock when it has that exact locale,
 * so "en-BR" or "en-CN" fall back to plain "en" and come out 12-hour; and Firefox has no Intl.Locale#getHourCycles.
 * The list is CLDR's timeData (its preferred hour cycle per region), read from Node's ICU (CLDR 48) on 2026-12-17:
 *   new Intl.Locale(`und-${region}`).getHourCycles()[0] is "h12" or "h11"
 * with the retired codes NH and YD left out. CLDR's one language exception among them is French in Canada (24-hour).
 */

export type HourCycle = "h12" | "h23";

/** The regions whose clock is 12-hour, per CLDR timeData. */
export const TWELVE_HOUR = new Set(
  (
    "AE AG AL AR AS AU BB BD BH BM BN BO BS BT CA CL CO CR CU CY DJ DM DO DZ EC EG EH ER ET FJ FM GD GH GM GR GT GU GY " +
    "HK HN IN IQ JM JO KH KI KN KP KR KW KY LB LC LR LS LY MH MO MP MR MW MX MY NA NI NZ OM PA PE PG PH PK PR PS PW PY " +
    "QA SA SB SD SG SL SO SS SV SY SZ TC TD TN TO TT TW UM US UY VC VE VG VI VU WS YE ZM"
  ).split(" "),
);

/** CLDR's language-and-region exceptions to the list: these say 24-hour where their region says 12. */
const TWENTY_FOUR_BY_LANGUAGE = new Set(["fr-CA"]);

const TAG = /^([a-z]{2,3})(?:-[a-z]{4})?(?:-([a-z]{2}|\d{3}))?(?:-|$)/i;

/** A language tag's two parts: "en-GB" → en, GB; "zh-Hant-TW" → zh, TW; "en" → en, no region. */
export function partsOf(tag: string | null | undefined): { language: string | null; region: string | null } {
  const m = TAG.exec((tag ?? "").trim().replace(/_/g, "-"));
  if (!m) return { language: null, region: null };
  return { language: m[1].toLowerCase(), region: m[2] && /^[a-z]{2}$/i.test(m[2]) ? m[2].toUpperCase() : null };
}

/** A country as Vercel sends it ("DE"), or null for anything that isn't one. */
function countryOf(country: string | null | undefined): string | null {
  const c = (country ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) ? c : null;
}

/** True when no language names a region, so the visitor's country decides. */
export function needsCountry(languages: readonly string[]): boolean {
  return !languages.some((t) => partsOf(t).region);
}

/** The clock for these browser languages (most wanted first) and, when none names a region, this country. */
export function hourCycleFor(languages: readonly string[], country?: string | null): HourCycle {
  const named = languages.map(partsOf).find((p) => p.region);
  const language = named?.language ?? partsOf(languages[0]).language;
  const region = named?.region ?? countryOf(country);
  if (!region) return "h23";
  if (language && TWENTY_FOUR_BY_LANGUAGE.has(`${language}-${region}`)) return "h23";
  return TWELVE_HOUR.has(region) ? "h12" : "h23";
}

/** An Accept-Language header as the languages it asks for, most wanted first: "en-GB,en;q=0.9" → en-GB, en. */
export function languagesFromHeader(header: string | null | undefined): string[] {
  return (header ?? "")
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => /^\s*q=([\d.]+)/.exec(p)?.[1]).find(Boolean);
      return { tag: tag.trim(), q: q ? Number(q) : 1, i };
    })
    .filter((x) => x.tag && x.tag !== "*" && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i)
    .map((x) => x.tag);
}

/**
 * A time of day on this clock: "9:00 PM" or "21:00". `locale` sets the words around it (AM/PM's spelling) and is the
 * browser's own unless given; `timeZone` the clock it's read on (the person's own unless given); `dropZeroMinutes`
 * says a 12-hour whole hour without its minutes ("9 PM"), as the radio night's lineup does: a 24-hour clock keeps
 * them ("21:00"), since "21" alone isn't a time.
 */
export function timeOfDay(
  at: Date | number | string | null | undefined,
  cycle: HourCycle,
  o: { locale?: string; timeZone?: string; dropZeroMinutes?: boolean } = {},
): string | null {
  if (at === null || at === undefined || at === "") return null;
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  const text = d.toLocaleTimeString(o.locale ?? [], { hour: "numeric", minute: "2-digit", hourCycle: cycle, timeZone: o.timeZone });
  return o.dropZeroMinutes && cycle === "h12" ? text.replace(":00", "") : text;
}
