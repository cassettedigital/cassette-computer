"use client";

import type { useDesktopUpdate } from "@/lib/use-desktop-update";
import u from "./WindowUpdate.module.css";

/**
 * A newer app: one click installs it and the app restarts (the founder, 2026-10-27). Its one place is the window
 * header's right, beside the account, on every system (the founder, 2026-12-19: "We already make room on the top right for
 * 'update'"). The sign-in page has no header, so it holds the same key at its top right (desktop/DesktopUpdate.tsx). Nothing while
 * the app is current, or on the web.
 */
export function WindowUpdate({ version, installing, install }: Pick<ReturnType<typeof useDesktopUpdate>, "version" | "installing" | "install">) {
  if (!version) return null;
  return (
    <button
      type="button"
      className={u.winUpdate}
      onClick={() => void install()}
      disabled={installing}
      data-installing={installing || undefined}
      aria-label={installing ? "Updating Cassette" : `Update to ${version}`}
      title={installing ? "Updating Cassette…" : `Cassette ${version} is ready. Installing it restarts the app.`}
    >
      <span className={u.updateDot} aria-hidden="true" />
      <span>{installing ? "Updating…" : "Update"}</span>
    </button>
  );
}
