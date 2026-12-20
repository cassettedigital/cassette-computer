"use client";

/**
 * SegmentedMove: a Segmented whose choices are put in order by hand (the rail's library keys; the founder, 2026-12-19:
 * "I'd just love to be able to reorder them"). A file and a sheet of its own, so the drag, its keys and their looks ride
 * only onto the pages that reorder (the speed budgets: Discover draws the switch and never drags).
 *
 * Pressed and moved a few pixels, a choice dims where it was and its word rides with the pointer, a line opens between
 * the choices where it would land, and nothing else moves until the drop; a click still picks it. Escape puts it back
 * (lift.ts, the kit's one way to drag a thing into order). Option (Alt) and the left or right arrow move the choice in
 * focus one place, it keeps the focus, and a screen reader hears its new place.
 */

import { useRef, type CSSProperties } from "react";
import { placeSaid, useLift } from "./lift";
import { Segmented, type SegmentedProps } from "./Segmented";
import m from "./segmented-move.module.css";

export function SegmentedMove<T extends string>({
  onMove,
  ...props
}: Omit<SegmentedProps<T>, "mover"> & {
  /** a choice dragged (or keyed) to a new place: `before` is the index, among the choices as they are, it lands in front of */
  onMove: (v: T, before: number) => void;
}) {
  const { options } = props;
  const box = useRef<HTMLDivElement>(null);
  const choiceEls = () => Array.from(box.current?.querySelectorAll<HTMLButtonElement>(":scope > button:not([data-ghost])") ?? []);
  // a choice moved, dragged or by its keys: it keeps the focus in its new place, and a screen reader hears where
  const said = (v: T, text: string) =>
    lift.tell(() => {
      const all = choiceEls();
      const at = all.findIndex((b) => b.dataset.choice === v);
      if (at < 0) return null;
      if (document.activeElement?.closest?.("[role=radiogroup]") === box.current) all[at].focus();
      return placeSaid(text, at + 1, all.length);
    });
  const move = (v: T, before: number) => {
    onMove(v, before);
    said(v, options.find((o) => o[0] === v)?.[1] ?? v);
  };
  const lift = useLift(box, { order: options.map((o) => o[0]), items: ":scope > button:not([data-ghost])", axis: "x", onMove: move });
  const end = (
    <>
      {lift.line !== null && <i className={m.line} style={{ "--at": `${lift.line}px` } as CSSProperties} aria-hidden="true" />}
      <span className={m.said} role="status" aria-live="polite">
        {lift.said}
      </span>
      {lift.held && (
        <button type="button" tabIndex={-1} className={m.ghost} data-ghost="" style={{ "--x": `${lift.held.x}px`, "--y": `${lift.held.y}px` } as CSSProperties} aria-hidden="true">
          {lift.held.word}
        </button>
      )}
    </>
  );
  return (
    <Segmented
      {...props}
      mover={{
        box,
        wasDrag: lift.wasDrag,
        end,
        choice: (v, text) => ({
          className: m.choice,
          "data-lifted": lift.held?.v === v ? "" : undefined,
          onPointerDown: (e) => lift.press(e, v, text),
          "aria-keyshortcuts": "Alt+ArrowLeft Alt+ArrowRight",
          onKeyDown: (e) => {
            if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
            e.preventDefault();
            const at = options.findIndex((o) => o[0] === v);
            const before = e.key === "ArrowLeft" ? at - 1 : at + 2;
            if (before < 0 || before > options.length) return;
            move(v, before);
          },
        }),
      }}
    />
  );
}
