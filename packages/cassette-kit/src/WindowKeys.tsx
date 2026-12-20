"use client";

/**
 * The window's own buttons where the window draws its own title bar (the desktop window's header on Windows and Linux,
 * title_bar.rs): minimise, maximise or restore, and close, at the header's end, drawn as each system draws them, so the
 * window reads as the system's there (the founder, 2026-12-18: "OS-looking = the OS"; 2026-12-19: "In an IDEAL world,
 * we're sharing 'header' space with the native commands"). Windows: Windows 11's caption keys, 46 wide and the header's
 * height, close lit in the system's red. Linux: the desktop's round keys. Their drawings are the systems' own marks,
 * which is why this file is on the drawings list (scripts/ci/design-sections.mjs).
 */

import w from "./windowkeys.module.css";

export function WindowKeys({ os, maximised, onMinimise, onMaximise, onClose }: { os: "windows" | "linux"; maximised: boolean; onMinimise: () => void; onMaximise: () => void; onClose: () => void }) {
  const win = os === "windows";
  return (
    <span className={w.keys} data-os={os}>
      <button type="button" className={w.key} aria-label="Minimise" title="Minimise" onClick={onMinimise}>
        {win ? (
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M0 5h10" stroke="currentColor" /></svg>
        ) : (
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
        )}
      </button>
      <button type="button" className={w.key} aria-label={maximised ? "Restore" : "Maximise"} title={maximised ? "Restore" : "Maximise"} onClick={onMaximise}>
        {win ? (
          maximised ? (
            <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2.5 2.5V1.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1" fill="none" stroke="currentColor" /><rect x=".5" y="2.5" width="7" height="7" rx="1" fill="none" stroke="currentColor" /></svg>
          ) : (
            <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><rect x=".5" y=".5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" /></svg>
          )
        ) : maximised ? (
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M6 2.5 9.5 6 6 9.5 2.5 6z" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
        ) : (
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
        )}
      </button>
      <button type="button" className={w.key} data-close="" aria-label="Close" title="Close" onClick={onClose}>
        {win ? (
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M0 0l10 10M10 0 0 10" stroke="currentColor" /></svg>
        ) : (
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l5 5M8.5 3.5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
        )}
      </button>
    </span>
  );
}
