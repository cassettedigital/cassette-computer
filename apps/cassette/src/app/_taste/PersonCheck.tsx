"use client";

/**
 * The person check on an account card (AuthCard's "person" field): Cloudflare Turnstile, drawn only when Cloudflare
 * wants a click ("interaction-only"), so most people see nothing at all. It hands the form a one-time token, which the
 * server checks (lib/bot-check.ts). Its script loads only on a page that draws it (the website's scripts are its own
 * everywhere else, next.config.ts, BUG-877); /sign-up is the one page allowed Cloudflare's.
 *
 * With no site key (a laptop, a preview without keys) it draws nothing and hands no token; the server lets that
 * through off production and refuses it on production.
 */

import { useEffect, useRef } from "react";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("no turnstile")));
    s.onerror = () => {
      loading = null;
      reject(new Error("turnstile didn't load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function PersonCheck({
  siteKey,
  action,
  onToken,
  resetKey = 0,
}: {
  siteKey: string | undefined;
  /** the form's name for Cloudflare (lib/bot-check.ts checks it) */
  action: string;
  /** a fresh token, or null when it ran out or failed */
  onToken: (token: string | null) => void;
  /** change it to ask for a new token (a token is good for one try) */
  resetKey?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const said = useRef(onToken);
  said.current = onToken;

  useEffect(() => {
    if (!siteKey || !box.current) return;
    let gone = false;
    loadTurnstile()
      .then((t) => {
        if (gone || !box.current) return;
        widget.current = t.render(box.current, {
          sitekey: siteKey,
          action,
          appearance: "interaction-only",
          theme: "auto",
          size: "flexible",
          callback: (token: string) => said.current(token),
          "expired-callback": () => said.current(null),
          "error-callback": () => said.current(null),
        });
      })
      .catch(() => said.current(null));
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, action]);

  useEffect(() => {
    if (resetKey && widget.current) {
      said.current(null);
      window.turnstile?.reset(widget.current);
    }
  }, [resetKey]);

  if (!siteKey) return null;
  return <div ref={box} />;
}
