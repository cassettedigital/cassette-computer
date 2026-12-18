"use client";

/**
 * DataTable, the Table shape (round panes frame, 2026-12-17; BUG-1527): a table of things with typed columns, Admin's
 * lists. A column can name the row's title and its action. Below the width its columns need, each row stands as a
 * card (the title on top, the action at its end, the rest as labelled lines), and while it scrolls it fades at the
 * edge, so no column is ever cut or pushed out of sight. A file and a sheet of its own (table.module.css): the stacked
 * form's rules are many, and only the pages that draw a table wait for them.
 *
 * A dense table: no lines between rows, a wash under the pointer, figures in even widths.
 * Where its columns can't all sit side by side (narrower than `minWidth`, or than its own
 * words need), every row stacks: its title cell (the column marked `title`, else the first)
 * as the row's name, its action cell (the column marked `action`: the key or switch that is
 * the page's job) at the name's end, and every other cell a line under it, its column's
 * label beside it. Nothing is ever hidden or cut: the stacked rows hold every cell (the Table
 * shape, board #1757). A cell says what it is with a data attribute: data-end
 * (right-aligned, for figures), data-lead (in the first ink), data-wrap (words that wrap,
 * keeping their line breaks), data-quiet (the least ink). Its rows are <tr>s of <td>s.
 */

import { Children, cloneElement, Fragment, isValidElement, useLayoutEffect, useRef, type ReactElement, type ReactNode } from "react";
import { Bone } from "./Bone";
import tb from "./table.module.css";

/** A column: its label, and what its cells are. `end` right-aligns figures. `title` is the row's name when the rows
 *  stack (the first column when none says so); `action` is the row's key or switch, the page's job, at the name's end
 *  when they stack (Users' Roles, an issue's Status). */
export type Column = string | { label: string; end?: boolean; title?: boolean; action?: boolean };

// a waiting cell's widths, so the rows read as a table of things and not a ruled pad
const CELLS = [64, 42, 78, 50, 36, 70, 56];

/** The widths a table's `minWidth` is rounded down to, so the stacked form is drawn by the stylesheet from the first
 *  paint (a container query can't read a number from the page; table.module.css holds the rules for each step), and the
 *  page's own reading (below) stacks the rest. */
const STACK_STEPS = [480, 640, 800, 960, 1120];

type Cell = { label: string; role?: "title" | "action" };

/** Each row's cells, told their column's label and part (title, action), so a stacked row can say them. A row that
 *  isn't a <tr> of <td>s is left as it is. */
function labelRows(node: ReactNode, cells: Cell[]): ReactNode {
  return Children.map(node, (row) => {
    if (!isValidElement<{ children?: ReactNode }>(row)) return row;
    if (row.type === Fragment) return <Fragment key={row.key}>{labelRows(row.props.children, cells)}</Fragment>;
    if (row.type !== "tr") return row;
    let at = 0;
    const tds = Children.map(row.props.children, (td) => {
      if (!isValidElement<{ colSpan?: number }>(td) || td.type !== "td") return td;
      const span = td.props.colSpan ?? 1;
      // a cell across columns (a note under its row) belongs to none of them: no label, no part
      const cell = span > 1 ? undefined : cells[at];
      at += span;
      return cell ? cloneElement(td as ReactElement<Record<string, unknown>>, { "data-label": cell.label || undefined, "data-part": cell.role }) : td;
    });
    return cloneElement(row, undefined, tds);
  });
}

export function DataTable({
  label,
  columns,
  minWidth,
  align,
  empty,
  waiting,
  children,
}: {
  label: string;
  columns: Column[];
  /** the least width its columns read side by side at; narrower, its rows stack */
  minWidth?: number;
  /** "top" for rows of long words, each cell starting at the row's top; else the row's middle */
  align?: "middle" | "top";
  /** said in place of the rows when there are none */
  empty?: ReactNode;
  /** Its waiting form (inside Bone.tsx's Waiting, round skeletons): this many of its own rows, each cell a bone, under
      its own heads (a waiting page that doesn't know its columns yet passes blank ones). */
  waiting?: number;
  children?: ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cols = columns.map((c) => (typeof c === "string" ? { label: c } : c));
  const titled = cols.some((c) => c.title);
  const cells: Cell[] = cols.map((c, i) => ({ label: c.label, role: c.action ? "action" : c.title || (!titled && i === 0) ? "title" : undefined }));
  const below = minWidth ? [...STACK_STEPS].reverse().find((w) => w <= minWidth) : undefined;
  // Whether its columns fit side by side, read where it stands: drawn wide, and stacked when that runs past its box
  // (the stylesheet already stacks it below `minWidth`). Read again when its box changes width and when its rows change.
  const width = useRef(-1);
  const least = useRef(minWidth);
  least.current = minWidth;
  const fit = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const el = wrap.current;
    const table = el?.firstElementChild as HTMLElement | null;
    if (!el || !table) return;
    const edges = () => {
      el.toggleAttribute("data-more-start", el.scrollLeft > 1);
      el.toggleAttribute("data-more-end", el.scrollWidth - el.clientWidth - el.scrollLeft > 1);
    };
    fit.current = () => {
      width.current = el.clientWidth;
      el.removeAttribute("data-form");
      if (getComputedStyle(table).display === "table" && (el.clientWidth < (least.current ?? 0) || table.scrollWidth > el.clientWidth + 1)) el.setAttribute("data-form", "stack");
      edges();
    };
    const watch = new ResizeObserver(() => el.clientWidth !== width.current && fit.current());
    watch.observe(el);
    el.addEventListener("scroll", edges, { passive: true });
    return () => {
      watch.disconnect();
      el.removeEventListener("scroll", edges);
    };
  }, []);
  // its rows changed (a filter, a page of more): read again
  useLayoutEffect(() => fit.current());
  return (
    <div ref={wrap} className={tb.dataWrap} data-below={below}>
      <table className={tb.data} aria-label={label} data-align={align === "top" ? "top" : undefined}>
        <thead>
          <tr>
            {cols.map((col, i) => (
              <th key={col.label || i} scope="col" data-end={col.end || undefined}>
                {col.label || (waiting ? <Bone shape="text" w="5em" /> : null)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {waiting ? (
            Array.from({ length: waiting }, (_, r) => (
              <tr key={r}>
                {cols.map((_, i) => (
                  <td key={i} data-label={cells[i].label || undefined} data-part={cells[i].role}>
                    <Bone shape="text" w={`${CELLS[(r + i) % CELLS.length]}%`} />
                  </td>
                ))}
              </tr>
            ))
          ) : empty ? (
            <tr className={tb.dataEmpty}>
              <td colSpan={cols.length}>{empty}</td>
            </tr>
          ) : (
            labelRows(children, cells)
          )}
        </tbody>
      </table>
    </div>
  );
}
