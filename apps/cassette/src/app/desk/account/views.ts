/**
 * The window's Account: one page with its views (round Account, 2026-12-06: Account and Settings are one place; the
 * navigator's call at build, the kit's Segmented across its top switching in place, the view kept in the address so
 * Back and a reload keep it). Pure, so the website's links and the old addresses share it.
 */

export const ACCOUNT_VIEWS = ["you", "appearance", "purchases", "hidden"] as const;
export type AccountView = (typeof ACCOUNT_VIEWS)[number];

/** The view an address asks for (`?view=`); You when it names none, or one the window hasn't. */
export function viewOf(raw: unknown): AccountView {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (ACCOUNT_VIEWS as readonly unknown[]).includes(v) ? (v as AccountView) : "you";
}

/** A view's address: You is the page itself, the others carry their view. */
export function viewHref(view: AccountView): string {
  return view === "you" ? "/desk/account" : `/desk/account?view=${view}`;
}
