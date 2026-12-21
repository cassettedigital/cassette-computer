"use client";

/**
 * Every computer and phone signed in to the account, each with its own Sign out (BUG-859): a sold phone or a
 * wiped computer stops working the moment it's signed out here. The list comes from /api/account/sign-ins, with
 * the website's session or, in the desktop app, through its cloud proxy.
 *
 * Round Panes (2026-12-06): the device you're on leads, "This browser" on the website (its browser and system in plain
 * words; a website sign-in is kept in the browser alone, so no other browser can be listed) and "This computer" in the
 * app, which signs out from the account menu instead. Then the rest, newest use first, each by its own name or what it
 * is (the cloud names them: lib/account/sign-in-names), its last use on the line under it.
 *
 * Other browsers: a website sign-in lives only in its own browser, so the others can't be named one by one (card
 * #1901 would list them); one row ends every browser but this one at once (the account's sessionVersion moves on,
 * this browser is written a new session and stays in). The apps aren't browsers and stay signed in.
 *
 * Right after your password changes (lib/account/password-changed) the list comes again with one line over it, and
 * is brought into view: a password change signs nothing out, so you look it over and sign out anything you don't
 * recognize (the founder, 2026-12-19, card #1890: "I'd vote no, but just prompt them to take a look at their devices
 * and sign out any they're unfamiliar with or that may be compromised"; of browsers, "Keep them signed in"; and told
 * that a browser someone else got into would stay in, "We already talked about this in another thread - we prompt the
 * user to sign other devices out, we don't just sign them all out.").
 */

import { useCallback, useEffect, useState } from "react";
import { Note, Button } from "@discovery/cassette-kit";
import { askToConfirm } from "@/lib/ask";
import { browserName, lastUsed, thisComputerLine } from "@/lib/account/sign-in-names";
import { Setting, SettingList } from "@/app/settings/_parts/parts";
import type { SignIn } from "@/lib/player-answers";
import { missed } from "@/lib/fetch-missed";
import { PASSWORD_CHANGED } from "@/lib/account/password-changed";

export function SignIns({ initial, here, app = false, changed: shown = false }: { initial?: SignIn[]; here?: string | null; app?: boolean; /** the stand-in: as it is right after a password change */ changed?: boolean } = {}) {
  const [list, setList] = useState<SignIn[] | null>(initial ?? null);
  const [changed, setChanged] = useState(shown);
  const [browsersOut, setBrowsersOut] = useState(false);
  const [failed, setFailed] = useState(false);
  // the browser this is, said once the page is in it (the server's guess, when it has one, until then); the app's
  // window is the computer, never a browser
  const [browser, setBrowser] = useState<string | null>(here ?? null);
  useEffect(() => {
    if (!app && here === undefined) setBrowser(browserName(navigator.userAgent, navigator.maxTouchPoints));
  }, [here, app]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/account/sign-ins", { credentials: "include", cache: "no-store" });
      if (!res.ok) throw missed(res, new Error(String(res.status)));
      setList(((await res.json()) as { signIns: SignIn[] }).signIns);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    if (!initial) void load();
  }, [load, initial]);
  useEffect(() => {
    const look = () => {
      setChanged(true);
      void load();
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.querySelector('[data-find="signed-in"]')?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    };
    window.addEventListener(PASSWORD_CHANGED, look);
    return () => window.removeEventListener(PASSWORD_CHANGED, look);
  }, [load]);

  const signOut = async (s: SignIn) => {
    const yes = await askToConfirm(`Sign out ${s.name}? It stops working with your account until it signs in again.`, {
      ok: "Sign out",
    });
    if (!yes) return;
    await fetch(`/api/account/sign-ins/${s.id}`, { method: "DELETE", credentials: "include" }).catch(() => {});
    await load();
  };

  const signOutBrowsers = async () => {
    const yes = await askToConfirm(
      app ? "Sign out every browser? Each one needs your password to sign in again." : "Sign out every other browser? Each one needs your password to sign in again. This one stays signed in.",
      { ok: "Sign out all" },
    );
    if (!yes) return;
    const res = await fetch("/api/account/sign-ins/browsers", { method: "POST", credentials: "include" }).catch(() => null);
    if (res?.ok) setBrowsersOut(true);
  };

  const mine = list?.find((s) => s.current) ?? null;
  const others = list?.filter((s) => !s.current) ?? [];
  return (
    <>
      {failed && <Note tone="quiet">Couldn&apos;t load your computers and phones. Try again in a moment.</Note>}
      {changed && !failed ? <Note live>Your password changed, and everything stays signed in. Sign out anything you don&apos;t recognize.</Note> : null}
      <SettingList label="Signed in">
        {/* the one you're on, first: in the app this computer (from the first frame, before the list comes or if it
            can't), on the website this browser */}
        {app || mine ? (
          <Setting name="This computer" find="signed-in" value={thisComputerLine(mine?.name)} />
        ) : (
          <Setting name="This browser" find="signed-in" value={browser ? `${browser}, in use now` : "In use now"} />
        )}
        {/* every browser but this one, at once: they can't be named one by one (card #1901) */}
        <Setting
          name={app ? "Browsers" : "Other browsers"}
          value={browsersOut ? "Signed out" : app ? "Every browser signed in to your account" : "Every browser but this one"}
          end={
            browsersOut ? null : (
              <Button look="line" onClick={() => void signOutBrowsers()}>
                Sign out all
              </Button>
            )
          }
        />
        {others.map((s) => (
          <Setting
            key={s.id}
            name={s.name}
            value={lastUsed(s.lastUsedAt ?? s.createdAt)}
            end={
              <Button look="word" onClick={() => void signOut(s)}>
                Sign out
              </Button>
            }
          />
        ))}
      </SettingList>
    </>
  );
}
