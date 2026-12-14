/**
 * The facts in one row (P11), the same on the artist and album pages: each a small label over its value,
 * only the facts that are known, with no plate behind them (the founder, 2026-10-21: the filled boxes
 * went). The gaps between them are the only structure; on a phone the row wraps. A fact can be a way out
 * (an artist's own website, `href`): its value is the link, with the arrow leaning out, and it opens in a
 * new tab.
 */

import f from "./facts.module.css";
import { Bone, Glyph } from "@discovery/cassette-kit";

export type Fact = { k: string; v: string; href?: string };

// a waiting fact's label and value widths, so the row reads as facts and not a ruled pad
const LABELS = ["4.5em", "3.5em", "5em", "4em"];
const VALUES = ["4em", "5.5em", "3em", "5em"];

/**
 * `waiting`: its waiting form (inside the kit's Waiting, round skeletons): this many facts in its own row, each label
 * and value a bone in its own type, so the facts arrive where their bones stood at every width.
 */
export function Facts({ facts, className, waiting }: { facts?: Fact[]; className?: string; waiting?: number }) {
  if (waiting) {
    return (
      <dl className={className ? `${f.facts} ${className}` : f.facts} data-n={waiting}>
        {Array.from({ length: waiting }, (_, i) => (
          <div key={i} className={f.fact}>
            <dt>
              <Bone shape="text" w={LABELS[i % LABELS.length]} />
            </dt>
            <dd>
              <Bone shape="text" w={VALUES[i % VALUES.length]} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  if (!facts || facts.length === 0) return null;
  return (
    <dl className={className ? `${f.facts} ${className}` : f.facts} data-n={facts.length}>
      {facts.map((x) => (
        <div key={x.k} className={f.fact}>
          <dt>{x.k}</dt>
          <dd>
            {x.href ? (
              <a className={f.out} href={x.href} target="_blank" rel="noopener noreferrer">
                <span className={f.outText}>{x.v}</span>
                <Glyph name="out" size={12} />
              </a>
            ) : (
              x.v
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
