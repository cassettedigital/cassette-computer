/**
 * InPlaceField: words or a figure typed where they show, with no box round them: a piece of work's name at its head
 * (the merch maker's set, "Winter tour"), or a price in the big figures (its Price, "$ 34.00"). A line under it says
 * it can be typed into, dashed and faint until pointed at or typed in; a figure's turns the accent while it's typed
 * in. `lead` sits before it ("$"). Its own file and sheet, so only a page that names or prices in place carries it.
 */

import type { FocusEvent } from "react";
import f from "./inplacefield.module.css";

export function InPlaceField({
  value,
  onChange,
  onBlur,
  label,
  look = "title",
  lead,
  inputMode,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
  /** its spoken name */
  label: string;
  /** "title": a name at a head; "figure": a price in the big figures */
  look?: "title" | "figure";
  lead?: string;
  inputMode?: "text" | "decimal" | "numeric";
}) {
  return (
    <label className={f.field} data-look={look}>
      {lead && <span aria-hidden="true">{lead}</span>}
      <input
        className={f.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-label={label}
        inputMode={inputMode}
        size={Math.max(look === "figure" ? 5 : 4, value.length)}
      />
    </label>
  );
}
