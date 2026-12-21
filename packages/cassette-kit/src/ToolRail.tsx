"use client";

/**
 * ToolRail: an editor's side panel (the merch maker's Files, Layers and Info): its views as a switch along its top,
 * each a word and a glyph, with a key at the end to fold it away; folded, it is a strip of the views' glyphs, one key
 * each, that opens it on that view. A view whose things need a look carries a Light in both forms, so the fold never
 * hides it. ToolGroup: one group of things in it, under its caption (`centred` in a narrow column of its own). Their own file and sheet, so only an editor
 * carries them.
 */

import type { ReactNode } from "react";
import { Button } from "./Button";
import { Glyph, ICON, type GlyphName } from "./Glyph";
import { Light } from "./Light";
import { Segmented } from "./Segmented";
import r from "./toolrail.module.css";

export type RailView<T extends string> = [value: T, word: string, glyph: GlyphName, needs?: "warning" | "danger" | null];

export function ToolRail<T extends string>({
  label,
  views,
  value,
  onPick,
  open,
  onFold,
  under,
  children,
}: {
  label: string;
  views: RailView<T>[];
  value: T;
  onPick: (view: T) => void;
  open: boolean;
  /** fold it away (false) or open it (true) */
  onFold: (open: boolean) => void;
  /** under the canvas rather than beside it (a narrow window): a hairline above it */
  under?: boolean;
  /** the open view */
  children?: ReactNode;
}) {
  if (!open) {
    return (
      <div className={r.strip} role="group" aria-label={label}>
        {views.map(([v, word, glyph, needs]) => {
          const key = (
            <Button
              look="word"
              round
              icon={<Glyph name={glyph} size={ICON.control} />}
              aria-label={word}
              onClick={() => {
                onPick(v);
                onFold(true);
              }}
            />
          );
          return (
            <span key={v} className={r.stripKey}>
              {needs ? <Light tone={needs}>{key}</Light> : key}
            </span>
          );
        })}
      </div>
    );
  }
  const marks = Object.fromEntries(views.filter(([, , , n]) => n).map(([v, , , n]) => [v, <Light key={v} tone={n!} size="small" />])) as Partial<Record<T, ReactNode>>;
  return (
    <div className={r.rail} data-under={under || undefined}>
      <div className={r.top}>
        <Segmented<T> value={value} onChange={(v) => v && onPick(v)} label={label} fill options={views.map(([v, w]) => [v, w])} marks={marks} />
        <Button look="word" round icon={<Glyph name="collapse" size={ICON.control} />} aria-label="Fold the panel away" onClick={() => onFold(false)} />
      </div>
      {children}
    </div>
  );
}

export function ToolGroup({ label, centred, children }: { label: string; centred?: boolean; children: ReactNode }) {
  return (
    <section className={r.group} data-centred={centred || undefined} aria-label={label}>
      <p className={r.label}>{label}</p>
      {children}
    </section>
  );
}
