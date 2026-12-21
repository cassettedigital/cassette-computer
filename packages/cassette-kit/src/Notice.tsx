/**
 * The Notice part (design wave 4): what a person needs to know, at three sizes. Notice, a page's notice (Studio is on
 * the web); Note, one line of what is so beside the thing it's about; Toast, a passing word at the window's foot (a
 * song not on this Mac, a disc in your library). In the panes and the Mac and Windows windows; the website's account
 * cards keep their own line under the keys (E-coming-line).
 */

import type { ReactNode } from "react";
import type { Tone } from "./Pages";
import s from "./pages.module.css";
import t from "./toast.module.css";

/**
 * One line of what is so: an error, offline, a permission, done (design wave 4: the panes' and windows' one-line notes
 * and alerts in one look). `tone` colours it; `live` says it to a screen reader as it comes (an alert when it's an
 * error, a status otherwise), for a line that comes and goes.
 */
export function Note({ tone, as: El = "p", live, children }: { tone?: Tone; as?: "p" | "span"; live?: boolean; children: ReactNode }) {
  return (
    <El className={s.note} data-tone={tone} role={live ? (tone === "danger" ? "alert" : "status") : undefined}>
      {children}
    </El>
  );
}

/** A page's notice: its head in the page title's caps, one line, and the keys to act on it (two or more in one ActionRow). */
export function Notice({ head, line, children }: { head: string; line?: string; children?: ReactNode }) {
  return (
    <div className={s.notice}>
      <p className={s.noticeHead}>{head}</p>
      {line && <p className={s.noticeLine}>{line}</p>}
      {children && <div className={s.noticeKeys}>{children}</div>}
    </div>
  );
}

/** A passing word at the window's foot, over everything but a menu, for a moment (its owner takes it away). An error's
    edge is the orange. Said to a screen reader as it comes. */
export function Toast({ tone, children }: { tone?: "danger"; children: ReactNode }) {
  return (
    <div className={t.toast} role="status" data-tone={tone}>
      {children}
    </div>
  );
}
