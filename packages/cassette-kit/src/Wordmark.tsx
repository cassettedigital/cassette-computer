/**
 * The brand word beside the mark ("Cassette", "Admin"), in the wordmark's letters: display 800 at 17, capitals,
 * 0.14em (tokens.json type.wordmark, today's look in every place that draws it). The kit's twin of the brand part
 * (apps/cassette/src/app/_taste/Brand.tsx, the AppIcon record), so a kit part (PaneRail) can draw it. Only the brand
 * word beside the mark reads it, never a heading or a label (wordmark.test.ts).
 */

import type { ReactNode } from "react";
import w from "./wordmark.module.css";

export function Wordmark({ children }: { children: ReactNode }) {
  return <span className={w.wordmark}>{children}</span>;
}
