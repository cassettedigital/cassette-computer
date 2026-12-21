"use client";

/**
 * UpdatePill — the desktop app's "an update is ready" affordance, sitting by the
 * avatar in RailAccountMenu. Deliberately NOT a silent background install: the
 * app checks the signed release feed and, when a newer build is available, shows
 * a quiet "UPDATE AVAILABLE" button. Clicking it downloads + installs the new
 * bundle and relaunches (the Rust `install_update` command verifies the minisign
 * signature before swapping anything).
 *
 * Desktop-only by construction: it talks to the Tauri shell via
 * `window.__TAURI__.core.invoke` (same bridge NavAuthIsland uses for unpair). On
 * the web there is no bridge, so it renders nothing. It also renders nothing
 * until a check actually reports a newer version, so it is invisible on the
 * common "already current" path.
 *
 * Its own check (on load, then every 30 minutes) asks as the app on its own, which the shell keeps quiet for three
 * days after the last update unless the release is urgent; Check for Updates and the Test builds switch ask as the
 * person, and always find the newest (the founder, 2026-12-20; desktop src-tauri/src/update_quiet.rs).
 */

import styles from "./UpdatePill.module.css";
import { useDesktopUpdate } from "@/lib/use-desktop-update";

export { useDesktopUpdate };

export function UpdatePill() {
  const { version, installing, install: onClick } = useDesktopUpdate();

  if (!version) return null;

  return (
    <button
      type="button"
      className={styles.pill}
      onClick={onClick}
      disabled={installing}
      data-installing={installing ? "true" : undefined}
      title={installing ? "Updating Cassette…" : `Cassette ${version} is ready to install`}
    >
      {/* The dot and the spinner share one fixed slot and cross-fade, so the
          state change reads as one smooth motion, not a hard swap. */}
      <span className={styles.icon} aria-hidden="true">
        <span className={styles.dot} data-on={String(!installing)} />
        <span className={styles.spinner} data-on={String(installing)} />
      </span>
      {/* Both labels stack in one grid cell (sized to the wider one) and cross-fade,
          so the width never jumps and the two states never overlap mid-swap. */}
      <span className={styles.label}>
        <span className={styles.labelText} data-on={String(!installing)}>
          Update available
        </span>
        <span className={styles.labelText} data-on={String(installing)}>
          Updating…
        </span>
      </span>
    </button>
  );
}
