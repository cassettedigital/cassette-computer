/**
 * OutletMark: the outlet's favicon on its light chip, or its first letter (drawn by the stylesheet, so it is never in
 * the page's text), at 20, 24 or 32px with one corner. Drawn by the one byline (./Quote.tsx) and by the reading kit's
 * source credit (./Reading.tsx).
 *
 * In a file of its own so a page that draws only the mark (Help, the essays and guides, through the reading kit) never
 * carries the byline's counted review link (./ReviewLink.tsx): a page that imports any file brings along every browser
 * piece that file uses (pnpm speed all, 2026-12-18: the Help pages gained 0.3 KB for a link they never draw).
 */

import { monogram } from "./outlet";
import q from "./byline.module.css";

export type MarkSize = 20 | 24 | 32;

export function OutletMark({ icon, name, size }: { icon: string | null; name: string; size: MarkSize }) {
  return icon ? (
    // the outlet's icon at its own address (/api/press-icon/<host>, kept by the browser for good), not inline data (BUG-535)
    // eslint-disable-next-line @next/next/no-img-element
    <img className={q.mark} data-size={size} src={icon} alt="" width={size} height={size} loading="lazy" decoding="async" />
  ) : (
    // The letter is drawn by the stylesheet (quote.module.css .mono::before reads data-letter), never put in
    // the page as text: a reader that takes only the text ran it into the outlet's name ("DThe Daily Vault")
    // and the source count ("T6 sources") (BUG-832).
    <span className={q.mono} data-size={size} data-letter={monogram(name)} aria-hidden="true" />
  );
}
