"use client";

/**
 * The parts Studio's pages lay themselves out with, beside the player kit's own (keys, fields, switches,
 * tables, notes, dialogs: packages/cassette-kit Pages.tsx, which Studio uses as they are, one key size). A page
 * and its sections are the kit's PanePage and PaneSection, as Account's and Admin's are (Studio's frame,
 * 2026-12-18). See studio.module.css for what each here looks like.
 *
 *   PageSwitch     the kit's PageSwitch, lit by the address (an artist's pages live at their own).
 *   Area           a paragraph box, the kit's field with room for lines.
 *   FileKey        a key that picks a file.
 *   Rows, RowItem  a list held apart by space, a wash under the pointer: a picture, the words, keys at the end.
 *   Thumb          a cover or a photo at the row's size or large, round for a person.
 *   Words          a person's own words as a fan reads them.
 *   OutKey         a key that opens a page in a new tab (the live page, a preview).
 *   (ui.ts)        the layout classes, row, rowEnd, fields, stack, split, for server and client pages.
 */

import { useId, useRef, type ReactNode, type TextareaHTMLAttributes, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { QuietLink } from "@/app/components/QuietLink";
import { Button, PageSwitch as KitPageSwitch } from "@discovery/cassette-kit";
import s from "./studio.module.css";

/** The kit's PageSwitch. A page is lit when the address is it, or (with `deep`) anything under it. */
export function PageSwitch({ label, items }: { label: string; items: Array<{ href: string; label: string; deep?: boolean }> }) {
  const path = usePathname() ?? "";
  return <KitPageSwitch label={label} items={items.map((it) => ({ href: it.href, label: it.label, current: path === it.href || (!!it.deep && path.startsWith(it.href + "/")) }))} />;
}

export function Area({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={className ? `${s.area} ${className}` : s.area} {...rest} />;
}

/** A key that opens the file picker. The input is out of sight; the key is what you press. */
export function FileKey({
  accept,
  onFile,
  disabled,
  tone = "line",
  states,
  children,
}: {
  accept: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  tone?: "fill" | "line" | "plain";
  /** The words of every state the key can be in, passed to the Button so it holds the widest. */
  states?: ReactNode[];
  children: ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <>
      <input
        ref={ref}
        id={id}
        type="file"
        accept={accept}
        className={s.hidden}
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) onFile(file);
        }}
      />
      <Button look={tone === "plain" ? "word" : tone} disabled={disabled} onClick={() => ref.current?.click()} states={states}>
        {children}
      </Button>
    </>
  );
}

export function Rows({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className={s.rows} aria-label={label}>
      {children}
    </ul>
  );
}

/** One row: a picture, the words (a link when it goes somewhere), keys at the end. `dim` for one set aside. */
export function RowItem({
  art,
  href,
  title,
  meta,
  children,
  end,
  dim,
}: {
  art?: ReactNode;
  href?: string;
  title: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
  end?: ReactNode;
  dim?: boolean;
}) {
  const words = (
    <>
      <span className={s.rowTitle}>{title}</span>
      {meta && <span className={s.rowMeta}>{meta}</span>}
      {children}
    </>
  );
  return (
    <li className={s.rowItem} data-dim={dim || undefined}>
      {art ?? <span />}
      {href ? (
        <QuietLink href={href} className={s.rowLink}>
          {words}
        </QuietLink>
      ) : (
        <div className={s.rowLink}>{words}</div>
      )}
      {end ? <div className={s.row}>{end}</div> : <span />}
    </li>
  );
}

export function Thumb({
  children,
  size,
  round,
  initials,
  paper,
}: {
  children?: ReactNode;
  size?: "large";
  round?: boolean;
  initials?: string;
  /** a colour the picture sits on, whole, as on the thing it is printed on (merch: the design on the shirt's colour) */
  paper?: string;
}) {
  return (
    <span
      className={s.thumb}
      data-size={size}
      data-round={round || undefined}
      data-paper={paper ? "" : undefined}
      style={paper ? ({ "--thumb-paper": paper } as CSSProperties) : undefined}
    >
      {children ?? (initials ? <span className={s.thumbInitials}>{initials}</span> : null)}
    </span>
  );
}

/** A grid of thumbs, each with what's under it. */
export function Thumbs({ children }: { children: ReactNode }) {
  return <div className={s.thumbs}>{children}</div>;
}

export function Words({ lead, quiet, children }: { lead?: boolean; quiet?: boolean; children: ReactNode }) {
  return (
    <p className={s.words} data-size={lead ? "lead" : undefined} data-quiet={quiet || undefined}>
      {children}
    </p>
  );
}

/** A key that opens a page in a new tab (the live page, a preview), so Studio stays where it was. */
export function OutKey({ href, tone = "line", children }: { href: string; tone?: "fill" | "line" | "plain"; children: ReactNode }) {
  return (
    <Button look={tone === "plain" ? "word" : tone} give="name" onClick={() => window.open(href, "_blank", "noopener,noreferrer")}>
      {children}
    </Button>
  );
}
