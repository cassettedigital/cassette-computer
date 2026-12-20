"use client";

/**
 * SettingsMove: a Settings list whose rows are put in order by hand (Edit Home's sheet; the founder, 2026-12-19, "A, the
 * sheet": "an apple style 'grab and drag'"). A file and a sheet of its own, so the drag, its keys and their looks ride
 * only onto the pages that reorder (the speed budgets: a claim page draws Settings and never drags).
 *
 * A row given a `row` id wears a grip at its end, dragged as every kit thing is (lift.ts) or moved with the arrow keys,
 * and a screen reader hears its name and new place; a `fixed` one keeps the grip's seat empty and holds its place.
 * Without `onMove`, a list's rows only keep the grip's empty seat (`seats`), so their keys stand in line with a list put
 * in order beside it (Edit Home's sheet: made for you's switch under Home's rows' switches).
 */

import { useRef, type CSSProperties, type ReactNode } from "react";
import { Glyph, ICON } from "./Glyph";
import { canLand, placeSaid, useLift } from "./lift";
import { RowMoverContext, SETTING_NAME, Settings, type RowMover } from "./Pane";
import m from "./settings-move.module.css";

const ROWS = ":scope > [data-row]";

export function SettingsMove({
  label,
  onMove,
  children,
}: {
  label?: string;
  /** A row dragged (or moved by its arrow keys) to a new place: `before` is the row id it now stands in front of, or
   *  null for the end. Rows that hold their place (`fixed`) are never moved past by a drop beside them. Without it the
   *  rows only keep the grip's empty seat. */
  onMove?: (id: string, before: string | null) => void;
  children?: ReactNode;
}) {
  const box = useRef<HTMLUListElement>(null);
  const rows = () => Array.from(box.current?.querySelectorAll<HTMLElement>(ROWS) ?? []);
  const ids = () => rows().map((r) => r.dataset.row!);
  // a row lands in front of a row that can move, or just after the last one that can (lift.ts's canLand)
  const allowed = (before: number) => canLand(rows().map((r) => r.dataset.fixed === undefined), before);
  const lift = useLift(box, { order: ids, items: ROWS, axis: "y", onMove: (id, before) => moveTo(id, before), allowed });
  // a row moved, by its grip or its keys: a screen reader hears its name and its new place
  const moveTo = (id: string, before: number) => {
    onMove?.(id, ids()[before] ?? null);
    lift.tell(() => {
      const all = rows();
      const at = all.findIndex((r) => r.dataset.row === id);
      const word = all[at]?.querySelector(`.${CSS.escape(SETTING_NAME)}`)?.textContent?.trim();
      return at < 0 || !word ? null : placeSaid(word, at + 1, all.length);
    });
  };
  const step = (id: string, by: -1 | 1) => {
    const at = ids().indexOf(id);
    const before = by < 0 ? at - 1 : at + 2;
    if (at < 0 || before < 0 || before > rows().length || !allowed(before)) return;
    moveTo(id, before);
    // the grip keeps the keys: the row is drawn again in its new place
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"] [data-grip]`)?.focus());
  };
  const lifted = lift.held?.v ?? null;
  const mover: RowMover = {
    marks: (row, fixed) => {
      const sorts = !!onMove && row !== undefined;
      return {
        className: m.row,
        "data-row": sorts ? row : undefined,
        "data-fixed": sorts && fixed ? "" : undefined,
        "data-grip-seat": "",
        "data-lifted": sorts && lifted === row ? "" : undefined,
      };
    },
    grip: (row, fixed, word) =>
      !onMove || row === undefined || fixed ? (
        <span className={m.grip} data-seat="" aria-hidden="true" />
      ) : (
        <button
          type="button"
          className={m.grip}
          data-grip=""
          aria-label={`Move ${word}`}
          title="Drag to move"
          aria-keyshortcuts="ArrowUp ArrowDown"
          onPointerDown={(e) => lift.press(e, row, word)}
          onClick={() => lift.wasDrag()}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            step(row, e.key === "ArrowUp" ? -1 : 1);
          }}
        >
          <Glyph name="menu" size={ICON.small} />
        </button>
      ),
  };
  const end = (
    <>
      {lift.line !== null && <li className={m.line} style={{ "--at": `${lift.line}px` } as CSSProperties} aria-hidden="true" />}
      {lift.held && (
        <li className={m.ghost} style={{ "--x": `${lift.held.x}px`, "--y": `${lift.held.y}px` } as CSSProperties} aria-hidden="true">
          <Glyph name="menu" size={ICON.small} />
          {lift.held.word}
        </li>
      )}
    </>
  );
  return (
    <RowMoverContext.Provider value={mover}>
      <Settings label={label} mover={{ box, className: m.list, end }}>
        {children}
      </Settings>
      {onMove && (
        <span className={m.said} role="status" aria-live="polite">
          {lift.said}
        </span>
      )}
    </RowMoverContext.Provider>
  );
}
