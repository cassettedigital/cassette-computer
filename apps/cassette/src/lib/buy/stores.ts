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
};

const defineStores = <T extends Record<string, Store>>(stores: T) => stores;

/** Every store, by the key Buy's options carry (BuyOption.key). */
export const STORES = defineStores({
  direct: { name: "Cassette Direct", kind: "artist", sells: "digital" },
  bandcamp: { name: "Bandcamp", kind: "artist", sells: "digital" },
  amazon: { name: "Amazon", kind: "bigbox", sells: "physical" },
  bn: { name: "Barnes & Noble", kind: "bigbox", sells: "physical" },
  bam: {
    name: "Books-A-Million",
    kind: "bigbox",
    sells: "physical",
    // the founder, 2026-12-18: "let's hold Books a million for now and push with Rough Trade live". Its CJ catalogue
    // carries few of its records (3 of 18 Bon Iver) and some stale stock; the founder wrote to them. Lifted on his word.
    held: "until Books-A-Million's catalogue on CJ is sorted",
  },
  roughtrade: { name: "Rough Trade", kind: "shops", sells: "physical" },
  ebay: { name: "eBay", kind: "used", sells: "physical" },
  apple: { name: "Apple", kind: "downloads", sells: "digital" },
  qobuz: { name: "Qobuz", kind: "downloads", sells: "digital" },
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
