"use client";

/**
 * The parts a desktop page of figures, lists and forms wants, beside the player parts. No iPhone twin (the
 * phone has no such pages); drawn from the same tokens so they sit with the rest without a seam. The desk
 * (the desktop app's library) and the admin pages both draw with them; neither keeps a copy of its own.
 *
 *   Places, Place  the rail's places, as the desk's: a glyph, the name, a note at the end, and a live line
 *                  under the name when something's going on there (a waveform and what's on). The page
 *                  you're on is a lit row with its glyph in the accent; a place with nowhere to go yet is
 *                  dimmed. Folded (a rail down to its icons), the glyphs alone, centred, names as tooltips.
 *   DataTable      a dense table: no lines between rows, a wash under the pointer, figures in even widths,
 *                  sideways scroll when the window is narrow. A cell says what it is with a data attribute:
 *                  data-end (right-aligned, for figures), data-lead (the row's name, in the first ink),
 *                  data-wrap (words that wrap, keeping their line breaks), data-quiet (the least ink).
 *   Stats, Stat    figures in a row: a label in caps over the number, a line under it when it needs one.
 *                  Small: each as wide as its words, the figure a size down (a device's particulars).
 *   Facts, Fact    label and value pairs, one a line (a report's particulars)
 *   Tag            a word in a capsule, in a tone: a status, a role, a kind
 *   Key            the small key a page acts with: a capsule the Segmented switch's height (34), so a row
 *                  of keys, fields and switches lines up. fill (the one primary fill), line, plain, danger.
 *                  A link when it has an href.
 *   Field, Input, Select   a label over a control; the controls are capsules the Key's height. A Select can
 *                  wear a tone (a status picked in place) and come small (inside a table's row).
 *   Toggle, Check  a switch (on is the one primary fill); a box to tick, with its words
 *   Dialog         a small window over the page: the browser's own modal, so Escape and the focus are its.
 *                  460 wide, or the width it's given; it takes its colours from where it's mounted.
 *   Panel, Code    a raised card with a head (a kicker, the title, a line, keys at its end); code or data
 *   Note, Notice   a line a page says (a list with nothing in it, how an action went); a page that isn't
 *                  there or couldn't load: one big line, a quiet line, its keys
 */

import { Bone } from "./Bone";
import { isValidElement, useEffect, useId, useRef, type CSSProperties, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { Glyph } from "./Glyph";
import { useKitLink } from "./KitProvider";
import wv from "./wave.module.css";
import pg from "./pages.module.css";

/** The tones a word can take: the inks, the one primary fill, and the three signal colours. */
export type Tone = "plain" | "quiet" | "fill" | "success" | "warning" | "danger";

/* ── the rail's places ── */

export function Places({ label, folded, children }: { label?: string; folded?: boolean; children: ReactNode }) {
  return (
    <div className={pg.places} data-folded={folded || undefined}>
      {label && <p className={pg.placesLabel}>{label}</p>}
      <ul className={pg.placeList}>{children}</ul>
    </div>
  );
}

/** A line between two groups of a rail's places (the account window: who you are and how the apps look, then your
 *  listening; round Account, 2026-12-06), for every rail that groups its places. Inside Places, between Place rows. */
export function PlaceLine() {
  return <li role="separator" aria-hidden="true" className={pg.placeLine} />;
}

export function Place({
  href,
  label,
  glyph,
  current,
  note,
  live,
}: {
  href?: string;
  label: string;
  glyph: ReactNode;
  current?: boolean;
  note?: ReactNode;
  /** a line under the name: what's on there, a Waveform first */
  live?: ReactNode;
}) {
  const Link = useKitLink();
  const face = (
    <>
      <span className={pg.placeGlyph}>{glyph}</span>
      <span className={pg.placeText}>
        <span className={pg.placeName}>{label}</span>
        {live && <span className={wv.placeLive}>{live}</span>}
      </span>
      {note != null && <span className={pg.placeNote}>{note}</span>}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className={pg.place} aria-current={current ? "page" : undefined} title={label}>
          {face}
        </Link>
      ) : (
        <span className={pg.place} aria-disabled="true">
          {face}
        </span>
      )}
    </li>
  );
}

/* ── the table ── */

export type Column = string | { label: string; end?: boolean };

// a waiting cell's widths, so the rows read as a table of things and not a ruled pad
const CELLS = [64, 42, 78, 50, 36, 70, 56];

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
  /** the least width before it scrolls sideways */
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
  return (
    <div className={pg.dataWrap}>
      <table className={pg.data} aria-label={label} data-align={align === "top" ? "top" : undefined} style={minWidth ? { minWidth } : undefined}>
        <thead>
          <tr>
            {columns.map((c, i) => {
              const col = typeof c === "string" ? { label: c } : c;
              return (
                <th key={col.label || i} scope="col" data-end={col.end || undefined}>
                  {col.label || (waiting ? <Bone shape="text" w="5em" /> : null)}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {waiting ? (
            Array.from({ length: waiting }, (_, r) => (
              <tr key={r}>
                {columns.map((_, i) => (
                  <td key={i}>
                    <Bone shape="text" w={`${CELLS[(r + i) % CELLS.length]}%`} />
                  </td>
                ))}
              </tr>
            ))
          ) : empty ? (
            <tr className={pg.dataEmpty}>
              <td colSpan={columns.length}>{empty}</td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

/* ── figures and particulars ── */

export function Stats({ label, size = "regular", children }: { label?: string; size?: "regular" | "small"; children: ReactNode }) {
  return (
    <dl className={pg.stats} aria-label={label} data-size={size}>
      {children}
    </dl>
  );
}

export function Stat({ label, value, line, tone }: { label: string; value: ReactNode; line?: ReactNode; tone?: Tone }) {
  return (
    <div className={pg.stat} data-tone={tone}>
      <dt>{label}</dt>
      <dd>{value}</dd>
      {line && <dd className={pg.statLine}>{line}</dd>}
    </div>
  );
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className={pg.facts}>{children}</dl>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={pg.fact}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Tag({ tone = "plain", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <span className={pg.tag} data-tone={tone} title={title}>
      {children}
    </span>
  );
}

/* ── keys and fields ── */

/** A label over its control. `grow` lets it take a share of a row of fields. */
export function Field({ label, htmlFor, grow, children }: { label: string; htmlFor?: string; grow?: boolean; children: ReactNode }) {
  return (
    <div className={pg.field} data-grow={grow || undefined}>
      <label className={pg.fieldLabel} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

/** A one-line field. It still takes a class for Setup's code entry, which styles the field itself (its tracking and
    sunken ground): a code entry's job, with Field's family (wave 5); no other caller gives it one. */
export function Input({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "style">) {
  return <input className={className ? `${pg.input} ${className}` : pg.input} {...rest} />;
}

/** The words inside a node (an option's label, however it was written). */
const wordsOf = (node: ReactNode): string =>
  typeof node === "string" || typeof node === "number"
    ? String(node)
    : Array.isArray(node)
      ? node.map(wordsOf).join("")
      : isValidElement<{ children?: ReactNode }>(node)
        ? wordsOf(node.props.children)
        : "";

/** The longest option's length in letters, wherever the options sit among the children. */
const longest = (node: ReactNode): number =>
  Array.isArray(node)
    ? Math.max(0, ...node.map(longest))
    : isValidElement<{ children?: ReactNode }>(node)
      ? node.type === "option"
        ? wordsOf(node.props.children).length
        : longest(node.props.children)
      : 0;

export function Select({ tone, size = "regular", children, ...rest }: { tone?: Tone; size?: "regular" | "small" } & Omit<SelectHTMLAttributes<HTMLSelectElement>, "size" | "className" | "style">) {
  return (
    <span className={pg.selectBox} data-size={size} data-tone={tone}>
      <select className={pg.select} style={{ "--chars": longest(children) } as CSSProperties} {...rest}>
        {children}
      </select>
      <span className={pg.selectChev}>
        <Glyph name="chevronRight" size={size === "small" ? 12 : 13} />
      </span>
    </span>
  );
}

export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" className={pg.toggle} aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />;
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className={pg.check}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span>{children}</span>
    </label>
  );
}

/* ── the dialog ── */

/**
 * Holds an open dialog's top where the browser centred it, so a line that comes and goes under its keys (an error,
 * "Sending…") grows it downward and moves nothing above it (E-eyeline; the note box's one row, 2026-11-27). Centred by
 * its margins, a dialog would rise by half of whatever it gains.
 */
function holdTop(el: HTMLDialogElement) {
  el.style.removeProperty("margin-top");
  el.style.removeProperty("margin-bottom");
  const top = el.getBoundingClientRect().top;
  el.style.setProperty("margin-top", `${Math.max(0, Math.round(top))}px`);
  el.style.setProperty("margin-bottom", "auto");
}

export function Dialog({
  open,
  onClose,
  title,
  line,
  width,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** its heading: words, or a field the heading is (the Admin board's card, whose title is edited in place) */
  title: ReactNode;
  line?: string;
  /** its width when the window has the room; else 460 */
  width?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // whether the page wants it open, read by the browser's own close (below)
  const openRef = useRef(open);
  openRef.current = open;
  // an Escape the page was already asked about, which the browser closes on anyway (below)
  const asked = useRef(false);
  // an Escape that was a menu's or a tip's inside it, not the dialog's (below)
  const theirs = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      holdTop(el);
    } else if (!open && el.open) el.close();
  }, [open]);
  // a new window size centres it afresh, then holds that top
  useEffect(() => {
    if (!open) return;
    const again = () => ref.current?.open && holdTop(ref.current);
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [open]);
  // what it holds grows past the window's foot (the picture picker's face maker, opened from a shorter kind): centred
  // afresh, then held there, so its foot is never off the screen. Growth that still fits grows downward from the top
  // it holds (round Panes' build, review 1).
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const fit = () => {
      if (el.open && el.getBoundingClientRect().bottom > window.innerHeight) holdTop(el);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={pg.dialog}
      style={width ? ({ "--dialog-w": `${width}px` } as CSSProperties) : undefined}
      aria-labelledby={`${id}-title`}
      // Escape asks the page, which may say not now (a picture still saving: the picker, round Panes' build review 1);
      // the dialog closes when the page says so, through `open`
      onCancel={(e) => {
        e.preventDefault();
        // a browser that won't let a page hold Escape (nothing pressed on the page since) closes it anyway: the close
        // that follows is this same Escape, already asked
        asked.current = !e.cancelable;
        // a menu's or a tip's Escape: theirs alone, the page isn't asked (the dialog's rule takes the next one)
        if (theirs.current) {
          theirs.current = false;
          return;
        }
        onClose();
      }}
      // closed by the browser itself: the page hears it (once: not again for an Escape it already answered), and what
      // the page still keeps open comes back. Its own close (`open` gone false) tells the page nothing it doesn't know.
      onClose={() => {
        // an Escape already answered, or a menu's or a tip's (a browser that won't let a page hold Escape may close
        // with no cancel before it at all): the page isn't asked again
        const already = asked.current || theirs.current;
        asked.current = false;
        theirs.current = false;
        if (!openRef.current) return;
        if (!already) onClose();
        window.setTimeout(() => {
          const el = ref.current;
          if (el && openRef.current && !el.open) {
            el.showModal();
            holdTop(el);
          }
        }, 0);
      }}
      // Escape belongs to the dialog while it's open, never also to the window behind it (the desk's room or its side
      // panel put away under the picture picker, round Panes' build review 1); the dialog's own cancel still follows.
      // But a kit menu or tip open inside it (or anywhere: data-escape) takes the first Escape: it reaches the window,
      // where they listen, and the dialog keeps to itself until the next one (round Panes' build review 2)
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // set afresh for every Escape, so a mark never outlives the Escape it was for
        theirs.current = !!document.querySelector("[data-escape]");
        if (!theirs.current) e.stopPropagation();
      }}
      // a click on the dimmed page around it (the dialog's own box is the inner one) asks the page, as Escape does
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {open && (
        <div className={pg.dialogBody}>
          <div className={pg.dialogHead}>
            <h2 id={`${id}-title`} className={pg.dialogTitle}>
              {title}
            </h2>
            {line && <p className={pg.dialogLine}>{line}</p>}
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/* ── cards ── */

export function Panel({ kicker, title, line, end, children }: { kicker?: ReactNode; title?: string; line?: ReactNode; end?: ReactNode; children?: ReactNode }) {
  const head = kicker || title || line || end;
  return (
    <div className={pg.panel}>
      {head && (
        <div className={pg.panelHead}>
          <div className={pg.panelHeadText}>
            {kicker && <div className={pg.panelKicker}>{kicker}</div>}
            {title && <h3 className={pg.panelTitle}>{title}</h3>}
            {line && <p className={pg.panelLine}>{line}</p>}
          </div>
          {end && <div className={pg.panelEnd}>{end}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return <pre className={pg.code}>{children}</pre>;
}

/* ── what a page says ── */

