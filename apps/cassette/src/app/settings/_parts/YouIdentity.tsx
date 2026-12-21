"use client";

/**
 * You's first part: your picture with your name, email and password beside it (Identity), each changed in place from
 * its pencil, on the website and in the Mac, Windows and Linux window alike (the founder, 2026-12-19: "We force you to
 * go to the website to change your email and password??"). The steps each change asks:
 *
 *   name       your name, saved (PATCH /api/account/display-name)
 *   email      the new address; then you show it's you (POST /api/account/proof: your password, or signed in with Apple
 *              or Google, a code sent to the address you have now), and a code goes to the new address; then that
 *              code (POST /api/account/email)
 *   password   you show it's you, then the new one (POST /api/account/password); with none yet (Apple or Google), the
 *              code is sent as the line opens. Forgot it? opens the website's reset, whose link arrives by email and
 *              opens in a browser anyway.
 *
 * Every one takes the website's session or the window's device key, so the window changes them where they stand.
 *
 * `stand` is the stand-in page's: nothing is sent, each step answers as the real one would.
 */

import { PASSWORD_CHANGED } from "@/lib/account/password-changed";
import { useRef, useState, type ComponentProps } from "react";
import { ProfileAvatarPicker } from "@/app/dashboard/account/ProfileAvatarPicker";
import { InlineLink } from "@/app/_taste/Button";
import { openOutside } from "@/lib/open-outside";
import { EditLine, Identity, IdentityRow, type EditStep, type StepAnswer } from "./Identity";

export type YouStand = { edit?: { line: "name" | "email" | "password"; step: number; answers?: string[]; error?: string } };

async function post(path: string, body: unknown, method = "POST"): Promise<StepAnswer & { data?: Record<string, unknown> }> {
  const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) return { error: String(data.error && typeof data.error === "string" && data.message ? data.message : (data.error ?? data.message ?? "Couldn't save. Try again.")) };
  return { next: true, data };
}

export function YouIdentity({
  picture,
  name,
  email,
  hasPassword,
  oauth,
  forgot,
  stand,
}: {
  /** the picture's picker, drawn at the size Identity gives it */
  picture: Omit<ComponentProps<typeof ProfileAvatarPicker>, "size">;
  name: string | null;
  email: string;
  hasPassword: boolean;
  oauth?: "apple" | "google" | null;
  /** the website's password reset */
  forgot: string;
  stand?: YouStand;
}) {
  const shownName = name?.trim() || "Add your name";
  const provider = oauth === "apple" ? "Apple" : "Google";
  // what showing it's you earned, carried by the change's next steps (lib/account/proof.ts)
  const proofRef = useRef<string | null>(null);
  const [hasPw, setHasPw] = useState(hasPassword);
  const at = (line: "name" | "email" | "password") => (stand?.edit?.line === line ? stand.edit : undefined);
  const forgotLink = (
    <InlineLink href={forgot} onClick={(e) => (e.preventDefault(), openOutside(forgot))}>
      Forgot it?
    </InlineLink>
  );

  const nameSteps: EditStep[] = [{ name: "Your name", autoComplete: "name", start: name ?? "" }];
  // before an email or a password changes, you show it's you (a device key lives for months, so holding one isn't enough)
  const proof = (note?: (a: string[]) => string): EditStep =>
    hasPw
      ? { name: "Your password, to confirm", note, type: "password", autoComplete: "current-password", aside: forgotLink }
      : { name: "Code we emailed you", note: () => `Sent to ${email}`, code: true, autoComplete: "one-time-code" };
  const emailSteps: EditStep[] = [
    { name: "New email", type: "email", autoComplete: "email" },
    proof((a) => `For ${a[0]}`),
    { name: "Code we emailed you", note: (a) => `Sent to ${a[0]}`, code: true, autoComplete: "one-time-code" },
  ];
  const passwordSteps: EditStep[] = [
    proof(),
    { name: "New password", type: "password", autoComplete: "new-password" },
  ];

  async function onName(_: number, [typed]: string[]): Promise<StepAnswer> {
    if (stand) return { done: typed!.trim() };
    const r = await post("/api/account/display-name", { name: typed }, "PATCH");
    return "error" in r ? r : { done: String(r.data?.name ?? typed) };
  }
  /** with no password, the code that shows it's you goes to the address you have now */
  async function sendProofCode(): Promise<StepAnswer> {
    if (stand || hasPw) return { next: true };
    const r = await post("/api/account/proof", { send: true });
    return "error" in r ? r : { next: true };
  }
  async function prove(answer: string): Promise<StepAnswer> {
    const r = await post("/api/account/proof", hasPw ? { password: answer } : { code: answer });
    if ("error" in r) return r;
    proofRef.current = String(r.data?.proof ?? "");
    return { next: true };
  }
  async function onEmail(step: number, answers: string[]): Promise<StepAnswer> {
    if (stand) return step < 2 ? { next: true } : { done: answers[0]! };
    const [newEmail, said, code] = answers;
    if (step === 0) return sendProofCode();
    if (step === 1) {
      const proved = await prove(said!);
      if (!("next" in proved)) return proved;
      const r = await post("/api/account/email", { proof: proofRef.current, newEmail });
      return "error" in r ? r : { next: true };
    }
    const r = await post("/api/account/email", { proof: proofRef.current, newEmail, code });
    return "error" in r ? r : { done: String(r.data?.email ?? newEmail) };
  }
  async function onPassword(step: number, answers: string[]): Promise<StepAnswer> {
    const set = "Password\u00a0••••••••";
    if (stand) return step < 1 ? { next: true } : { done: set };
    const [said, newPassword] = answers;
    if (step === 0) return prove(said!);
    const r = await post("/api/account/password", { proof: proofRef.current, newPassword });
    if ("error" in r) return r;
    setHasPw(true);
    // your computers and phones stay signed in; Signed in asks you to look them over (lib/account/password-changed)
    window.dispatchEvent(new Event(PASSWORD_CHANGED));
    return { done: set };
  }

  const nameLine = <EditLine label="Name" role="lead" value={shownName} steps={nameSteps} onStep={onName} find="display-name" stand={at("name")} />;
  const emailLine = <EditLine label="Email" value={email} steps={emailSteps} onStep={onEmail} find="email" stand={at("email")} />;
  const passwordLine = (
    <EditLine
      label="Password"
      value={hasPw ? "Password\u00a0••••••••" : `Signs in with ${provider}`}
      steps={passwordSteps}
      onStep={onPassword}
      onBegin={() => void sendProofCode()}
      find="password"
      stand={at("password")}
    />
  );

  return (
    <Identity picture={(size) => <ProfileAvatarPicker {...picture} size={size} />}>
      {nameLine}
      <IdentityRow>
        {emailLine}
        {passwordLine}
      </IdentityRow>
    </Identity>
  );
}
