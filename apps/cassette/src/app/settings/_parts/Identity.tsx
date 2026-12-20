"use client";

/**
 * Who you are, beside your picture (the founder, 2026-12-19: "make it a tiny little pencil on hover (like we do with
 * Avatar - that looks great!) and make this row much, much, much thinner - thin enough that we could put it next to
 * your avatar"). How often a person does a thing decides how loud it is: a name, an email and a password are changed
 * rarely, by someone who goes looking, so they are lines of text, not form rows. Your name leads, as you wrote it, at
 * a heading's size, with how you sign in on one quiet line under it (the founder's B, 2026-12-19). Each line has a
 * pencil that rises only while the line is pointed at or reached from the keyboard (always there on a touch screen),
 * the avatar's own way.
 *
 * A change happens where the line stands: the line becomes its field, in its own type, one hairline under it, the
 * arrow bare at its end, the × after it (the founder, 2026-12-19, of a boxed form opened under the block: "it just
 * doesn't look like it belongs down there. The word vomit + outline + awkward spacing around the entire button makes
 * a lot of it look messy and accidental"; then, of a way out and a × after the field: "still a bit too much going
 * on"). Each answer the change needs is one step, named in the field's own few words ("New email", "Your password,
 * to confirm"), with its keys (the eye, the arrow) and nothing else on its line, and at most one quiet line under it:
 * what it's for ("For sam@new.org") and a way out at its end ("Forgot it?"). The rules for an answer show only when
 * it breaks them. Escape, or a click or tap anywhere else, leaves it as it was. One change is open at a time.
 */

import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Glyph, ICON } from "@discovery/cassette-kit";
import { LineField } from "@/app/_taste/LineField";
import { Button } from "@/app/_taste/Button";
import s from "./identity.module.css";

/** One answer a change asks for. */
export type EditStep = {
  /** the field's own few words, its placeholder and its name for a screen reader ("New email") */
  name: string;
  /** at most one quiet line under the field, from the answers so far ("For sam@new.org") */
  note?: (answers: string[]) => string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  /** a code: the mono face, numbers */
  code?: boolean;
  /** the field opens holding this (a name opens on the name) */
  start?: string;
  /** a quiet way out, at the end of the line under the field ("Forgot it?") */
  aside?: ReactNode;
};

/** What a step's answer did: go on to the next step, finish (with the line's new words), or say what went wrong. */
export type StepAnswer = { next: true } | { done: string } | { error: string };

type Open = { open: string | null; setOpen: (id: string | null) => void };
const OpenContext = createContext<Open>({ open: null, setOpen: () => {} });

/** The picture's size beside its lines: a heading's companion on a wide column, smaller where the lines need the room. */
const PICTURE = { wide: 144, narrow: 96 };
const NARROW_PX = 480;

export function Identity({ picture, children }: { picture: (size: number) => ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const w = e!.contentRect.width;
      // a width no column really has (a page laid out for a moment at nothing) is passed over
      if (w >= 200) setNarrow(w < NARROW_PX);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const size = narrow ? PICTURE.narrow : PICTURE.wide;
  return (
    <OpenContext.Provider value={{ open, setOpen }}>
      <div ref={root} className={s.identity} data-narrow={narrow || undefined} style={{ "--picture": `${size}px` } as CSSProperties}>
        <div className={s.picture}>{picture(size)}</div>
        <div className={s.lines}>{children}</div>
      </div>
    </OpenContext.Provider>
  );
}

/** Lines side by side while they fit, one under the other when they don't (the email and the password). */
export function IdentityRow({ children }: { children: ReactNode }) {
  return <div className={s.row}>{children}</div>;
}

export function EditLine({
  label,
  value,
  role = "value",
  steps,
  onStep,
  onBegin,
  find,
  stand,
}: {
  /** what the line is, for a screen reader and the pencil's name ("Email") */
  label: string;
  /** what it is now */
  value: ReactNode;
  /** the name, leading; or a quiet value */
  role?: "lead" | "value";
  steps: EditStep[];
  /** the step's answer, with every answer so far */
  onStep: (step: number, answers: string[]) => Promise<StepAnswer>;
  /** as the line opens (a code sent before its first step) */
  onBegin?: () => void;
  /** its entry in the Account window's search (find.ts) */
  find?: string;
  /** the stand-in page only: open on this step with these answers typed */
  stand?: { step: number; answers?: string[]; error?: string };
}) {
  const id = useId();
  const ctx = useContext(OpenContext);
  const [step, setStep] = useState(stand?.step ?? 0);
  const [answers, setAnswers] = useState<string[]>(stand?.answers?.slice(0, stand.step) ?? []);
  const [typed, setTyped] = useState(stand?.answers?.[stand.step] ?? steps[stand?.step ?? 0]?.start ?? "");
  const [error, setError] = useState<string | null>(stand?.error ?? null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<ReactNode>(value);
  const pencil = useRef<HTMLSpanElement>(null);
  useEffect(() => setShown(value), [value]);
  // the stand-in opens on its step; a real page opens only from the pencil
  const standOpen = useRef(!!stand);
  useEffect(() => {
    if (standOpen.current) ctx.setOpen(id);
    standOpen.current = false;
  }, [ctx, id]);
  const open = ctx.open === id;
  const form = useRef<HTMLFormElement>(null);
  // a click or tap anywhere else leaves the change as it was
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (form.current && !form.current.contains(e.target as Node)) leave(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  });

  const here = steps[step]!;
  const note = here.note?.(answers);

  function begin() {
    onBegin?.();
    ctx.setOpen(id);
    setStep(0);
    setAnswers([]);
    setTyped(steps[0]?.start ?? "");
    setError(null);
  }
  function leave(refocus = true) {
    ctx.setOpen(null);
    setError(null);
    // from the keyboard, the pencil takes the focus back, so it stays where it was; a click elsewhere keeps its own
    if (refocus) requestAnimationFrame(() => pencil.current?.querySelector("button")?.focus());
  }
  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy || !typed.trim()) return;
    const all = [...answers.slice(0, step), typed];
    setBusy(true);
    setError(null);
    const answer = await onStep(step, all).catch(() => ({ error: "Couldn't save. Try again." }) as StepAnswer);
    setBusy(false);
    if ("error" in answer) return setError(answer.error);
    if ("next" in answer) {
      setAnswers(all);
      setStep(step + 1);
      setTyped(steps[step + 1]?.start ?? "");
      return;
    }
    setShown(answer.done);
    leave();
  }

  if (open)
    return (
      <form ref={form} className={s.line} data-role={role} data-open onSubmit={send} onKeyDown={(e) => e.key === "Escape" && leave()} aria-label={`Change ${label.toLowerCase()}`}>
        <LineField
          key={`${id}-${step}`}
          aria-label={here.name}
          placeholder={here.name}
          type={here.type ?? "text"}
          mono={here.code}
          reveal={here.type === "password"}
          autoComplete={here.autoComplete}
          autoFocus
          value={typed}
          onChange={setTyped}
          errorMessage={error ?? undefined}
          inputProps={here.code ? { inputMode: "numeric", maxLength: 6, pattern: "[0-9]*" } : undefined}
          send={{ name: step === steps.length - 1 ? `Save ${label.toLowerCase()}` : "Next", busy, disabled: !typed.trim() }}
        />
        {note || here.aside ? (
          <p className={s.note}>
            <span>{note}</span>
            {here.aside}
          </p>
        ) : null}
      </form>
    );

  return (
    <span className={s.line} data-role={role} data-find={find}>
      <span className={s.words}>{shown}</span>
      <span ref={pencil} className={s.pencil}>
        <Button look="word" round aria-label={`Change ${label.toLowerCase()}`} title={`Change ${label.toLowerCase()}`} icon={<Glyph name="edit" size={ICON.small} />} onClick={begin} />
      </span>
    </span>
  );
}
