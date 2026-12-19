"use client";

/**
 * The text field: its label above in the label role, one line of input drawn as a line around the paper
 * (no well, no inset shadow), and a hint or an error under it. React Aria's TextField supplies the label
 * association, the hint and error wiring and the validation state; the kit owns only the look, so the
 * old kit's Field props carry over as they were.
 *
 * `hideLabel` keeps the label for screen readers only. `mono` sets a code (an invite, a one-time code) in
 * DM Mono caps. `description` is the hint; `errorMessage` is the error (it also marks the field invalid).
 * `inputProps` reaches the <input> for native attributes the wrapper doesn't model (inputMode, maxLength,
 * autoCapitalize, spellCheck), `inputClassName` its class. `reveal` on a password field adds a Show key at its
 * end, the eye (the founder, 2026-12-18: "the standard eye icon"), so a long password typed on a phone can be checked
 * before it's sent. `send` puts the form's key inside the field's end, after the eye, at the ladder's row step (34, a key at a row's end): the keys on the input's own line and
 * edge, for the field that sends its form (an account card's last field), the shared arrow (SendArrow), which the
 * masthead's search draws as one of its own keys; the panes' searches can move onto it.
 */

import { useState, type InputHTMLAttributes, type ReactElement, type ReactNode } from "react";
import { FieldError, Input, Label, Text, TextField, type TextFieldProps } from "react-aria-components";
import { Glyph, ICON } from "@discovery/cassette-kit";
import f from "./field.module.css";

export function Field({
  label,
  hideLabel = false,
  placeholder,
  type = "text",
  className,
  inputClassName,
  autoComplete,
  mono = false,
  description,
  errorMessage,
  inputProps,
  isInvalid,
  reveal = false,
  send,
  ...props
}: Omit<TextFieldProps, "className"> & {
  label?: string;
  /** keep the label for screen readers, hide it on the page */
  hideLabel?: boolean;
  placeholder?: string;
  /** the native input type (text, email, password, search) */
  type?: string;
  className?: string;
  inputClassName?: string;
  autoComplete?: string;
  /** DM Mono caps, for codes */
  mono?: boolean;
  /** the hint under the input */
  description?: ReactNode;
  /** the error under the input; also marks the field invalid */
  errorMessage?: ReactNode;
  inputProps?: InputHTMLAttributes<HTMLInputElement>;
  /** a password field: a Show key at its end */
  reveal?: boolean;
  /** the form's key inside the field's end, at the ladder's row step (34): the last field of a form sends it (sign in's
      password, beside its Show key; the pitch password, the email code, a search) */
  send?: ReactElement;
}) {
  const [shown, setShown] = useState(false);
  const revealable = reveal && type === "password";
  const eye = revealable ? (
    <button type="button" className={f.show} aria-pressed={shown} aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown((v) => !v)}>
      <Glyph name={shown ? "hide" : "show"} size={ICON.control} />
    </button>
  ) : null;
  // a password's eye or the form's key: the keys at the input's end, the words stopping short of them
  const boxed = revealable || !!send;
  const input = (
    <Input
      {...inputProps}
      placeholder={placeholder}
      autoComplete={autoComplete}
      className={[f.input, mono ? f.mono : null, boxed ? f.inBox : null, inputClassName].filter(Boolean).join(" ")}
    />
  );
  return (
    <TextField
      {...props}
      type={revealable && shown ? "text" : type}
      isInvalid={isInvalid ?? (errorMessage ? true : undefined)}
      className={className ? `${f.field} ${className}` : f.field}
    >
      {label ? <Label className={hideLabel ? f.hidden : f.label}>{label}</Label> : null}
      {boxed ? (
        <div className={f.box} data-sends={send ? "" : undefined}>
          {input}
          <span className={f.keys}>
            {eye}
            {send ? <span className={f.send}>{send}</span> : null}
          </span>
        </div>
      ) : (
        input
      )}
      {description ? (
        <Text slot="description" className={f.hint}>
          {description}
        </Text>
      ) : null}
      <FieldError className={f.error}>{errorMessage}</FieldError>
    </TextField>
  );
}
