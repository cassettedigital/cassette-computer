/**
 * Brief: a named key's glyph where its row's bar is down to glyphs (C-row-bar, row-fit.ts): Buy's bag, a station's
 * heart. Alone: a split key's word on its menu's half, where the key is always a menu (C-buy-menu: Buy on the website),
 * "Buy" beside the chevron, a press opening every store. Neither is drawn otherwise: the key keeps its words.
 *
 * No stylesheet of its own: they are drawn by the kit's bar.css, which the root layout loads on every page, so the
 * menu, which places both on its split key, brings no row sheet onto its pages (a sheet more there regrouped the
 * website's shared sheets: pnpm speed).
 */

import type { ReactNode } from "react";

export function Brief({ children }: { children: ReactNode }) {
  return (
    <span data-brief="" aria-hidden="true">
      {children}
    </span>
  );
}

export function Alone({ children }: { children: ReactNode }) {
  return <span data-alone="">{children}</span>;
}
