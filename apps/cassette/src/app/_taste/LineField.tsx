"use client";

/**
 * The field that takes a line of text's own place: a value changed where it stands (You's name, email and password,
 * the founder, 2026-12-19: "doesn't look well integrated or thoughtout" of a boxed field under them, card #1890). The
 * input wears its line's own type, with one hairline under it that darkens while it's typed in, and its keys bare at
 * its end: a password's eye, and the arrow that sends it. No capsule, no ring, no label shown (aria-label names it).
 * A form's field is Field.tsx; this is its own part, with its own sheet, so the forms that never change a line in
 * place (sign-in and the rest) carry none of it.
 */

import { useState, type InputHTMLAttributes } from "react";
// the bare primitive this part styles itself, as TextArea does (the kit's Input is a form's capsule)
import { FieldError, Input as AriaInput, TextField, type TextFieldProps } from "react-aria-components";
import { Glyph, ICON } from "@discovery/cassette-kit";
import { Button } from "./Button";
import l from "./line-field.module.css";

export function LineField({
  placeholder,
  type = "text",
  autoComplete,
  mono = false,
  errorMessage,
  inputProps,
  reveal = false,
  send,
  ...props
}: Omit<TextFieldProps, "className" | "children"> & {
  placeholder?: string;
  autoComplete?: string;
  /** a code: tracked numerals */
  mono?: boolean;
  errorMessage?: string;
  inputProps?: Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "style" | "placeholder" | "autoComplete">;
  /** a password's eye at the line's end */
  reveal?: boolean;
  /** the arrow that sends it: its name, and whether it's sending or can't yet */
  send: { name: string; busy?: boolean; disabled?: boolean };
}) {
  const [shown, setShown] = useState(false);
  const revealable = reveal && type === "password";
  return (
    <TextField {...props} type={revealable && shown ? "text" : type} isInvalid={errorMessage ? true : undefined} className={l.field}>
      <div className={l.box}>
        <AriaInput {...inputProps} placeholder={placeholder} autoComplete={autoComplete} className={mono ? `${l.input} ${l.mono}` : l.input} data-keys={revealable ? 2 : 1} />
        {/* each key has its own place at the line's end, the arrow at its edge and a password's eye before it: field
            furniture, as Field's are, not a row of a page's keys */}
        {revealable ? (
          <span className={l.eye}>
            <Button look="word" round type="button" give="keep" aria-pressed={shown} aria-label={shown ? "Hide password" : "Show password"} icon={<Glyph name={shown ? "hide" : "show"} size={ICON.control} />} onClick={() => setShown((v) => !v)} />
          </span>
        ) : null}
        <span className={l.send}>
          <Button look="word" round type="submit" give="keep" disabled={send.disabled} busy={send.busy} aria-label={send.name} icon={<Glyph name={send.busy ? "loading" : "arrow"} />} />
        </span>
      </div>
      <FieldError className={l.error}>{errorMessage}</FieldError>
    </TextField>
  );
}
