/**
 * The search field: the glass, the field in mono at 16px (never less: a phone's browser zooms the page into a field
 * set smaller), its round keys, and at its end the arrow that does what Enter does, dimmed until something is typed
 * (the account cards' arrow, SendArrow, drawn as one of the field's own round keys so the kit Button's sheet doesn't
 * ride onto every page; the founder, 2026-12-18: "Move the masthead search onto the arrow too"). One part for both
 * searches that look as you type, bare inside the pill its place draws: the website masthead's, and the desktop
 * window header's (the founder, 2026-12-19: "search would probably look and work best on the top"). Its keys take
 * their height from that pill, so the one field sits in either.
 * What it searches and what Escape does are the caller's; the field only draws and reports.
 *
 * Its words wrap (the founder, 2026-12-19: "It should be able to expand to multiple lines if they do want to type
 * something bananas long, rather than being wide enough to fit a whole paragraph"): one line tall, it grows a line at a
 * time as they run past its width, and says so (data-lines) for its place to round the pill to a card; a place that
 * holds still keeps them to one line (--find-wrap: pre). A search is one
 * line of words, so Enter sends it (what the place's own keys do with Enter comes first), and a pasted line break is a
 * space.
 */

import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { Glyph } from "@discovery/cassette-kit";
import f from "./findfield.module.css";

/**
 * The form's own attributes go on the form (id, action: where it goes with no script, a plain GET with ?q=; hidden;
 * onSubmit), and `field`'s on the field (its value, ref, placeholder, aria-label, handlers, and a combobox's role and
 * aria where it drives a list of matches, as the masthead's panel does).
 */
export function FindField({
  field,
  hint,
  close,
  ...form
}: Omit<ComponentProps<"form">, "className" | "style" | "children"> & {
  field: Omit<ComponentProps<"textarea">, "className" | "style" | "ref" | "rows"> & { value: string; ref?: Ref<HTMLTextAreaElement> };
  /** Drawn at the end while nothing is typed, as its place draws it (the window's shortcut: ⌘K). */
  hint?: ReactNode;
  /** A key with the close glyph: the masthead's puts the search away; the window's empties it, given while typed. */
  close?: { label: string; onClose: () => void };
}) {
  const typed = field.value.trim().length > 0;
  const { ref, onKeyDown, onChange, ...rest } = field;
  const own = useRef<HTMLTextAreaElement | null>(null);
  const [lines, setLines] = useState(false);
  const hold = (el: HTMLTextAreaElement | null) => {
    own.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };
  // as tall as its words, measured with each change of them; how far past a line goes to the page (--find-grow, the
  // masthead's matches hang that much lower: searchpanel.module.css), with the air a grown field keeps (16)
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    el.style.height = "";
    const grow = el.scrollHeight - el.clientHeight;
    if (grow > 0) el.style.height = `${el.scrollHeight}px`;
    setLines(grow > 0);
    document.documentElement.style.setProperty("--find-grow", `${grow > 0 ? grow + 16 : 0}px`);
  }, [field.value]);
  return (
    <form {...form} className={f.find} method="get" role="search" data-lines={lines || undefined}>
      <Glyph name="search" />
      <textarea
        {...rest}
        ref={hold}
        rows={1}
        className={f.field}
        name="q"
        required
        autoComplete="off"
        // names stay as written (the founder, 2026-12-16): a phone's keyboard neither capitalizes nor corrects them
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        onChange={(e) => {
          if (/[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*[\r\n]+\s*/g, " ");
          onChange?.(e);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }}
      />
      {!typed && hint}
      {close && (
        <button type="button" className={f.key} onClick={close.onClose} aria-label={close.label}>
          <Glyph name="close" />
        </button>
      )}
      <button type="submit" className={`${f.key} ${f.send}`} disabled={!typed} aria-label="Search">
        <Glyph name="arrow" />
      </button>
    </form>
  );
}
