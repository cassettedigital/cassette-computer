/**
 * Download stores a record's Buy menu links to by search, the way physical-stores.ts does for shops: Qobuz.
 *
 * Qobuz joined 2026-12-17 (the founder: "Amazon, Qobuz, Rough Trade, any reasonably compelling option ...
 * especially if we have a path towards affiliate status"). Lossless and hi-res downloads, major labels as well as
 * independents: its US album search found Taylor Swift's 1989 and the Replacements' Let It Be with prices that day,
 * in a real browser. Its US program is on Awin (merchant 33441: 10% on downloads, 30-day cookie, read 2026-10-12;
 * see docs/AFFILIATE_PROGRAM_OPTIONS_2026-09-16.md).
 *
 * Untagged until approved. Then QOBUZ_AWIN_TRACKING_PREFIX lights it up with no code change: Awin's deep link,
 * everything up to and including "&ued=", e.g. https://www.awin1.com/cread.php?awinmid=33441&awinaffid=<id>&ued=
 * (the destination percent-encoded onto the end). Compare one link from Awin's own link builder against this shape
 * once approved. Production web only, like every tagged link (the Amazon lesson): previews, localhost and the
 * desktop shell keep the plain store link.
 */

function qobuzTrackingPrefix(): string | undefined {
  if (process.env.DESKTOP_BUILD || process.env.CASSETTE_PLAYER_TOKEN?.trim()) return undefined;
  if (process.env.VERCEL_ENV !== "production") return undefined;
  const v = process.env.QOBUZ_AWIN_TRACKING_PREFIX?.trim();
  return v && v.length > 0 ? v : undefined;
}

export type DigitalStoreOption = { key: "qobuz"; label: string; href: string; earns: boolean };

/** Qobuz's own US album search for these words (qobuz.com/us-en/search/albums/<words>): it lists each edition with
 *  its price. It answers a plain server request with a refusal, so nothing here fetches it. */
export function qobuzSearchHref(words: string): string {
  const base = `https://www.qobuz.com/us-en/search/albums/${encodeURIComponent(words.trim())}`;
  const prefix = qobuzTrackingPrefix();
  return prefix ? `${prefix}${encodeURIComponent(base)}` : base;
}

/** Every download store to offer for this record, by search. */
export function buildDigitalStoreOptions(artistName: string, albumTitle: string): DigitalStoreOption[] {
  return [
    {
      key: "qobuz",
      label: "Qobuz",
      href: qobuzSearchHref(`${artistName} ${albumTitle}`),
      earns: qobuzEarns(),
    },
  ];
}

/** Whether Qobuz's links carry a tag on this build. */
export function qobuzEarns(): boolean {
  return qobuzTrackingPrefix() !== undefined;
}

/** Whether any download store's link can pay Cassette on this build (the footer's small print reads this too). */
export function digitalLinksEarn(): boolean {
  return qobuzEarns();
}
