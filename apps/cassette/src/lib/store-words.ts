/**
 * Words a store lookup shares, whichever store it asks (Apple's, lib/apple-store.ts; Books-A-Million's,
 * lib/affiliates/bam-catalog.ts): matching a store's names to ours, and saying a price. No server-only import, so
 * the matching can be tested on its own.
 */

/** Lowercase, no punctuation, no "the", for matching a result to what we asked for. */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the /, "")
    .trim();

export const money = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
};
