"use client";

/**
 * PickList: an editor's list of the things in a piece of work, one row each, to pick from (the merch maker's Layers,
 * top first, and what needs a look). PickRow: a thing's face, its name, a line under it in a tone when it has one to
 * say (what needs a look), small marks after it ("grouped", "locked"), and a Light; the picked one is lit in the
 * accent, the one the canvas's pointer is over is lit softly. `onMove` lets a row be dragged onto another, to move the
 * thing there in the order. Their own file and sheet, so only an editor carries them.
 */

import type { MouseEvent, ReactNode } from "react";
import { Light } from "./Light";
import l from "./picklist.module.css";

export function PickList({ label, ordered, children }: { label: string; ordered?: boolean; children: ReactNode }) {
  const List = ordered ? "ol" : "ul";
  return (
    <List className={l.list} aria-label={label}>
      {children}
    </List>
  );
}

let dragging: string | number | null = null;

export function PickRow({
  id,
  face,
  name,
  line,
  tone,
  marks,
  needs,
  needsSay,
  current,
  hovered,
  onPick,
  onHover,
  onMove,
}: {
  id: string | number;
  face?: ReactNode;
  name: string;
  /** a line under the name: what needs a look */
  line?: string;
  tone?: "warning" | "danger";
  /** small words after the name ("grouped", "locked") */
  marks?: string[];
  /** a Light after it */
  needs?: "warning" | "danger" | null;
  /** what the Light says */
  needsSay?: string;
  current?: boolean;
  hovered?: boolean;
  onPick: (e: MouseEvent<HTMLButtonElement>) => void;
  onHover?: (over: boolean) => void;
  /** this row's thing was dragged onto `onto`'s */
  onMove?: (from: string | number, onto: string | number) => void;
}) {
  const drag = onMove
    ? {
        draggable: true,
        onDragStart: () => {
          dragging = id;
        },
        onDragOver: (e: { preventDefault: () => void }) => e.preventDefault(),
        onDrop: (e: { preventDefault: () => void }) => {
          e.preventDefault();
          const from = dragging;
          dragging = null;
          if (from !== null && from !== id) onMove(from, id);
        },
      }
    : {};
  return (
    <li className={l.item} {...drag}>
      <button
        type="button"
        className={l.row}
        aria-current={current || undefined}
        data-hover={hovered || undefined}
        onClick={onPick}
        onPointerEnter={onHover && (() => onHover(true))}
        onPointerLeave={onHover && (() => onHover(false))}
      >
        {face}
        <span className={l.words}>
          <span className={l.name}>{name}</span>
          {line && (
            <span className={l.line} data-tone={tone}>
              {line}
            </span>
          )}
        </span>
        {marks?.map((m) => (
          <span key={m} className={l.mark}>
            {m}
          </span>
        ))}
        {needs && <Light tone={needs} size="small" label={needsSay ?? "Needs a look"} />}
      </button>
    </li>
  );
}
