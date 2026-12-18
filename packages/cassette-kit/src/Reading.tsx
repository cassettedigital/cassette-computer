/**
 * Reading: the two reading shapes that need nothing in the browser, ReadingColumn and AdviceList, in a file with no
 * "use client", so a server page draws them as plain markup and ships no script for them (the label pitch pages,
 * 2026-12-18: the AdviceList from the client Empty.tsx cost the page a kilobyte past its budget). Empty.tsx builds
 * EmptyInvite from them and passes them on, so callers import them from the kit as before.
 */

import type { ReactNode } from "react";
import s from "./empty.module.css";

/** One piece of advice: its name runs in (a short imperative ending in a full stop), then its sentences. */
export type Advice = { name: string; line: ReactNode };

export function ReadingColumn({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className={s.column} aria-label={label}>
      {children}
    </section>
  );
}

/** The longest a run-in name may be and still be set in capitals: past it, a lead reads as a sentence. */
export const RUN_IN_NAME_MAX = 28;

export function AdviceList({ items }: { items: Advice[] }) {
  const sentences = items.some((a) => a.name.length > RUN_IN_NAME_MAX);
  return (
    <ul className={s.advice} data-lead={sentences ? "sentence" : undefined}>
      {items.map((a) => (
        <li key={a.name}>
          <b>{a.name}</b> {a.line}
        </li>
      ))}
    </ul>
  );
}
