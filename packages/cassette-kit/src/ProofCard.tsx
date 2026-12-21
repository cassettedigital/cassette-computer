/**
 * ProofCard: one finished thing before it goes out, as a card: its picture, its name, a quiet line (what it's made of,
 * what it costs, what you get), and under them whether it's ready (the merch maker's Launch: a Note that says Ready, or
 * what needs a look with a key to go and look). The picture is the page's own (a <canvas> of the print). Its own file
 * and sheet, so only a page of things to launch carries it.
 */

import type { ReactNode } from "react";
import p from "./proofcard.module.css";

export function ProofCard({ picture, name, line, children }: { picture: ReactNode; name: string; line?: ReactNode; children?: ReactNode }) {
  return (
    <article className={p.card} role="listitem" aria-label={name}>
      <div className={p.picture}>{picture}</div>
      <div className={p.words}>
        <p className={p.name}>{name}</p>
        {line && <p className={p.line}>{line}</p>}
      </div>
      {children}
    </article>
  );
}

/** a row of proof cards, wrapping */
export function ProofCards({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={p.cards} role="list" aria-label={label}>
      {children}
    </div>
  );
}
