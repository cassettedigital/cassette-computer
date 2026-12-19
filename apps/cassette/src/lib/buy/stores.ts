/**
 * Every store Buy can offer, in one list, each in one kind (stores.test.ts). The listener's Stores page, the artist's
 * Stores page in Studio and Buy itself all read from here, so a store's name, what it sells and its kind are written
 * once. The founder, 2026-12-17: "group the stores up across users and sellers the same way so that these systems are
 * predictable, thought out, and evolving together. And setup in a way that makes it very easy and clear to
 * automatically add new vendors into the proper categories."
 *
 * To add a store: give it one line in STORES, with its kind. Buy's options are keyed by StoreKey, so a store Buy offers
 * without a line here fails the typecheck, and a line without a kind fails it too. A new kind of store is one line in
 * STORE_KINDS, in the order the pages draw them.
 *
 * The kinds come from the seller stores drawing the founder answered (card #1756, round 2): one switch per kind, which
 * unfolds into its stores. A kind with no store Buy offers yet (Record shops, until Rough Trade lands) isn't drawn.
 */

export type StoreKindKey = "artist" | "bigbox" | "shops" | "used" | "downloads";

export type StoreKind = {
  key: StoreKindKey;
  /** its name on the listener's Stores page */
  title: string;
  /** its name on the artist's own Stores page, where the stores are theirs */
  yours: string;
};

/** In the order both pages draw them. */
export const STORE_KINDS: readonly StoreKind[] = [
  { key: "artist", title: "From the artist", yours: "Your own shops" },
  { key: "bigbox", title: "Big box stores", yours: "Big box stores" },
  { key: "shops", title: "Record shops", yours: "Record shops" },
  { key: "used", title: "Used copies", yours: "Used copies" },
  { key: "downloads", title: "Downloads", yours: "Downloads" },
];

export type Store = {
  name: string;
  kind: StoreKindKey;
  /** what it sells: the menu's Physical or Digital group, and What you buy */
  sells: "physical" | "digital";
  /** Built but held off the site, with why and whose word lifts it: Buy never offers it and no Stores page lists it. */
  held?: string;
  /** The program a store's link can pay Cassette through, once its tag is set (lib/affiliates). A store whose link can
   *  earn and has no line here fails stores-pay.test.ts, so it can't pay us without the Help article ("Commissions,
   *  and you still import the music") naming it: the founder, 2026-12-18, "we should mandate that agents never update
   *  our affiliate links without double checking our documentation to be transparent about incoming money". */
  pays?: string;
};

const defineStores = <T extends Record<string, Store>>(stores: T) => stores;

/** Every store, by the key Buy's options carry (BuyOption.key). */
export const STORES = defineStores({
  direct: { name: "Cassette Direct", kind: "artist", sells: "digital" },
  bandcamp: { name: "Bandcamp", kind: "artist", sells: "digital" },
  amazon: { name: "Amazon", kind: "bigbox", sells: "physical", pays: "Amazon Associates" },
  bn: { name: "Barnes & Noble", kind: "bigbox", sells: "physical", pays: "Impact, or a hand-made Sovrn link" },
  bam: {
    name: "Books-A-Million",
    kind: "bigbox",
    sells: "physical",
    pays: "CJ",
    // the founder, 2026-12-18: "let's hold Books a million for now and push with Rough Trade live". Its CJ catalogue
    // carries few of its records (3 of 18 Bon Iver) and some stale stock; the founder wrote to them. Lifted on his word.
    held: "until Books-A-Million's catalogue on CJ is sorted",
  },
  roughtrade: { name: "Rough Trade", kind: "shops", sells: "physical", pays: "CJ" },
  ebay: { name: "eBay", kind: "used", sells: "physical", pays: "eBay Partner Network or Impact" },
  apple: { name: "Apple", kind: "downloads", sells: "digital" },
  qobuz: { name: "Qobuz", kind: "downloads", sells: "digital", pays: "Awin" },
});

export type StoreKey = keyof typeof STORES;

export const STORE_KEYS = Object.keys(STORES) as StoreKey[];

export const isStoreKey = (k: string): k is StoreKey => Object.hasOwn(STORES, k);

/** Whether Buy offers this store today (a held store is built but kept off the site). */
export const storeOffered = (k: StoreKey): boolean => !(STORES[k] as Store).held;

export const storeName = (k: string): string | null => (isStoreKey(k) ? STORES[k].name : null);

/** Buy's menu group for a store. */
export const menuGroup = (k: StoreKey): "Physical" | "Digital" => (STORES[k].sells === "physical" ? "Physical" : "Digital");

/** A Buy option's store fields (BuyOption's key, group and store), from this list. */
export const storeRow = (key: StoreKey) => ({ key, group: menuGroup(key), store: STORES[key].name });

/** The kinds with at least one store, each with its stores A to Z; `leave` drops stores a page doesn't offer (the
 *  artist's page leaves out Cassette Direct, their own sale, which always leads). */
export function storeGroups(leave: readonly string[] = []): Array<StoreKind & { stores: Array<{ key: StoreKey; name: string }> }> {
  return STORE_KINDS.map((kind) => ({
    ...kind,
    stores: STORE_KEYS.filter((k) => STORES[k].kind === kind.key && storeOffered(k) && !leave.includes(k))
      .map((k) => ({ key: k, name: STORES[k].name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((g) => g.stores.length > 0);
}

/** Where Help says which stores can pay Cassette: the commissions section of "Buying an album from a store"
 *  (bodies.ts; its fourth section, s3). Buy's foot "?" links here. */
export const COMMISSIONS_HELP = "/help/buy-from-amazon-stores#s3";

/** "A, B and C", the stores' own names. */
const namesOf = (keys: readonly StoreKey[]) => {
  const names = keys.map((k) => STORES[k].name).sort((a, b) => a.localeCompare(b));
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

/** Help's commissions paragraph, naming the stores whose links can pay Cassette on this build (payingStores in
 *  lib/affiliates/physical-stores.ts), so a new partner is named the day its tag goes in. */
export function commissionWords(paying: readonly StoreKey[]): string {
  if (!paying.length) {
    return "No store link in Buy pays Cassette anything today. If a store starts to, it will be named here, and Buy and the site footer will say so; the price you pay would not change.";
  }
  return `Some stores in Buy can pay Cassette a small commission when you buy through their link: ${namesOf(paying)}. You pay the store's price either way, and whether a store pays never changes where it sits in the menu. Buy says so at its foot, and so does the site footer.`;
}

/** Help's list of the stores in Buy, one line a kind in the Stores page's order ("**Used copies**: eBay."), naming the
 *  stores Buy offers on this build (liveStores in lib/affiliates/physical-stores.ts), so a new store is listed the day
 *  it goes in. */
export function storeKindsWords(live: readonly StoreKey[]): string[] {
  return storeGroups()
    .map((g) => ({ title: g.title, keys: g.stores.map((s) => s.key).filter((k) => live.includes(k)) }))
    .filter((g) => g.keys.length > 0)
    .map((g) => `**${g.title}**: ${namesOf(g.keys)}.`);
}
