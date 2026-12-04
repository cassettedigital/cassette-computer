/**
 * Pure helpers shared by the server link builder and the <AmazonLink> client
 * component. No environment access here: this file is bundled for the browser.
 */

/**
 * Re-point an Amazon URL at another storefront host and set or drop the tag.
 * Returns the input unchanged when it is not an Amazon URL or when the host is
 * already the target: the server decides the tag for the rendered market, and
 * the client only touches the tag when the storefront actually changes (tags
 * are per marketplace).
 */
export function swapAmazonHost(
  href: string,
  host: string,
  tag: string | null | undefined
): string {
  try {
    const u = new URL(href);
    if (!/(^|\.)amazon\./.test(u.hostname)) return href;
    if (u.hostname === host) return href;
    u.hostname = host;
    if (tag) u.searchParams.set("tag", tag);
    else u.searchParams.delete("tag");
    return u.toString();
  } catch {
    return href;
  }
}
