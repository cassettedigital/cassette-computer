/**
 * PriceSplit: set what something sells for and see where the money goes (the merch maker's Price). Its name and what
 * it's made of, the price typed in place (an InPlaceField, `field`), what you get in the big line under it (in the
 * danger's ink when it's a loss), and the price's shares as one bar and as rows under it, each with its amount: what
 * it costs to make and ship, the card fee, the platform's share, and yours. A share's width on the bar is its size and
 * its ink is a step of the paper's; yours is the accent's, its row in bold. The bar is a picture whose spoken name
 * reads every share. `foot` is a quiet line under the rows, `children` what follows (how it's worked out, in a Fold).
 * Its own file and sheet, so only a page that prices something carries it.
 */

import type { CSSProperties, ReactNode } from "react";
import b from "./pricesplit.module.css";

/** a share: what it is, how big (in a unit every share uses), its amount as words, and its ink */
export type Share = { label: string; size: number; amount: string; ink: "first" | "second" | "third" | "fourth" | "yours" };

export function PriceSplit({
  name,
  line,
  field,
  lead,
  aside,
  loss,
  shares,
  foot,
  children,
}: {
  name: string;
  line?: string;
  /** the price, typed in place */
  field: ReactNode;
  /** what you get ("You get $9.21") */
  lead: string;
  /** after it, smaller ("($8.04 on a 2XL)") */
  aside?: string;
  /** what you get is a loss */
  loss?: boolean;
  shares: Share[];
  foot?: string;
  children?: ReactNode;
}) {
  return (
    <div className={b.split}>
      <div className={b.head}>
        <p className={b.name}>{name}</p>
        {line && <p className={b.line}>{line}</p>}
      </div>
      {field}
      <p className={b.lead} data-loss={loss || undefined}>
        {lead}
        {aside && <span> {aside}</span>}
      </p>
      <div className={b.bar} role="img" aria-label={shares.map((s) => `${s.label} ${s.amount}`).join(", ")}>
        {shares.map((s) => (
          <span key={s.label} data-ink={s.ink} style={{ "--share": Math.max(0, s.size) } as CSSProperties} title={`${s.label} ${s.amount}`} />
        ))}
      </div>
      <dl className={b.rows}>
        {shares.map((s) => (
          <div key={s.label} data-ink={s.ink}>
            <dt>{s.label}</dt>
            <dd>{s.amount}</dd>
          </div>
        ))}
      </dl>
      {foot && <p className={b.line}>{foot}</p>}
      {children}
    </div>
  );
}
