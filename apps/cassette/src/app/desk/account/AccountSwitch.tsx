"use client";

/**
 * The window's Account switch: the kit's Segmented (the windows' twin of Tabs) across the top of the one Account page,
 * switching what shows in place, You · Appearance · Purchases · Hidden (round Account, 2026-12-06; Home's choices are
 * Edit Home's sheet, not a view here: the founder, 2026-12-19, "Drop it"). Purchases shows
 * once the account has bought something (the founder, 2026-11-21) and Hidden while it holds something, as on the
 * website's Account; the view you're on always shows. Whether Hidden holds anything comes as a promise the page never
 * waits on, so a view draws at once and Hidden joins the switch when the answer lands (the last answer stays while the
 * next view asks again). The choice lands at once and the address follows (replace, so Back leaves Account rather
 * than stepping through its views).
 */

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Segmented } from "@discovery/cassette-kit";
import { useDeskAccount } from "../DeskShell";
import d from "../desk.module.css";
import { ACCOUNT_VIEWS, viewHref, type AccountView } from "./views";

const WORD: Record<AccountView, string> = { you: "You", appearance: "Appearance", purchases: "Purchases", hidden: "Hidden" };

export function AccountSwitch({ view, hidden }: { view: AccountView; hidden: Promise<boolean> }) {
  const router = useRouter();
  const bought = !!useDeskAccount()?.hasPurchases;
  // the press shows at once; the address (and the server's answer) follows
  const [shown, setShown] = useState(view);
  const [asked, setAsked] = useState(view);
  if (asked !== view) {
    setAsked(view);
    setShown(view);
  }
  const [hasHidden, setHasHidden] = useState(false);
  useEffect(() => {
    let live = true;
    // adopted, not chained: from the server it arrives as React's own thenable, whose then() returns nothing
    Promise.resolve(hidden)
      .then((h) => live && setHasHidden(h))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [hidden]);
  const holds: Record<AccountView, boolean> = { you: true, appearance: true, purchases: bought, hidden: hasHidden };
  const views = ACCOUNT_VIEWS.filter((v) => v === view || holds[v]);
  return (
    <div className={d.accountSwitch}>
      <Segmented<AccountView>
        label="Account"
        value={shown}
        onChange={(v) => {
          if (!v || v === shown) return;
          setShown(v);
          router.replace(viewHref(v), { scroll: false });
        }}
        options={views.map((v): [AccountView, string] => [v, WORD[v]])}
      />
    </div>
  );
}
