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
 */

import { useCallback, useEffect, useState } from "react";
import { Note, Button } from "@discovery/cassette-kit";
import { askToConfirm } from "@/lib/ask";
import { browserName, lastUsed, thisComputerLine } from "@/lib/account/sign-in-names";
import { Setting, SettingList } from "@/app/settings/_parts/parts";
import type { SignIn } from "@/lib/player-answers";
import { missed } from "@/lib/fetch-missed";

export function SignIns({ initial, here, app = false }: { initial?: SignIn[]; here?: string | null; app?: boolean } = {}) {
  const [list, setList] = useState<SignIn[] | null>(initial ?? null);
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

  const signOut = async (s: SignIn) => {
    const yes = await askToConfirm(`Sign out ${s.name}? It stops working with your account until it signs in again.`, {
      ok: "Sign out",
    });
    if (!yes) return;
    await fetch(`/api/account/sign-ins/${s.id}`, { method: "DELETE", credentials: "include" }).catch(() => {});
    await load();
  };

  const mine = list?.find((s) => s.current) ?? null;
  const others = list?.filter((s) => !s.current) ?? [];
  return (
    <>
      {failed && <Note tone="quiet">Couldn&apos;t load your computers and phones. Try again in a moment.</Note>}
      <SettingList label="Signed in">
        {/* the one you're on, first: in the app this computer (from the first frame, before the list comes or if it
            can't), on the website this browser */}
        {app || mine ? (
          <Setting name="This computer" find="signed-in" value={thisComputerLine(mine?.name)} />
        ) : (
          <Setting name="This browser" find="signed-in" value={browser ? `${browser}, in use now` : "In use now"} />
        )}
        {others.map((s) => (
          <Setting
            key={s.id}
            name={s.name}
            value={lastUsed(s.lastUsedAt ?? s.createdAt)}
            end={
              <Button look="line" onClick={() => void signOut(s)}>
                Sign out
              </Button>
            }
          />
        ))}
      </SettingList>
    </>
  );
}
