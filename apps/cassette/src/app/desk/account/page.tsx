import type { Metadata } from "next";
import { AccountBody } from "@/app/settings/_bodies/AccountBody";
import { AppearanceBody } from "@/app/settings/_bodies/AppearanceBody";
import { DrawingSettings } from "@/app/desk/Drawing";
import { HiddenBody } from "@/app/settings/_bodies/HiddenBody";
import { PurchasesBody } from "@/app/settings/_bodies/PurchasesBody";
import { fetchPlayer, isTokenMode } from "@/lib/player-client";
import type { HiddenAlbumCard } from "@/lib/player-answers";
import d from "../desk.module.css";
import { deskUser } from "../session";
import { webHasHiddenAlbums } from "../web";
import { AccountSwitch } from "./AccountSwitch";
import { viewHref, viewOf } from "./views";

/**
 * Account inside the desk's window: one page (round Account, 2026-12-06: Account and Settings are one place), its views
 * switched in place across its top (AccountSwitch) and kept in the address (?view=). Each view is the same body the
 * website's Account window draws (settings/_bodies), laid in the desk's pane so the window, the rail and the deck stay
 * put: You (your name, picture and sign-in), Appearance (light or dark only: the skins are off in the app, the founder
 * 2026-11-21), Purchases (inside the app it says the list lives on the website) and Hidden albums (the way back from
 * Hide, BUG-638). The desk's session gate runs in its layout; each body also checks the session itself.
 */
export const metadata: Metadata = { title: "Account" };

/** Whether Hidden holds anything, so its view is offered only then (as on the website's Account). Unknown counts as no.
 *  The database read is behind the desk's seam (web.ts), which the public copy swaps for a stand-in. */
async function hiddenHolds(): Promise<boolean> {
  try {
    if (isTokenMode()) return ((await fetchPlayer<HiddenAlbumCard[]>("/api/player/library/hidden")) ?? []).length > 0;
    return await webHasHiddenAlbums((await deskUser()).id);
  } catch {
    return false;
  }
}

export default async function DeskAccount({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const view = viewOf((await searchParams).view);
  const here = viewHref(view);
  // never awaited here: the view draws at once and Hidden joins the switch when the answer comes (a cloud fetch can
  // take up to its timeout on a poor connection; round Account's review 1)
  const hidden = hiddenHolds();
  return (
    <div className={d.settings}>
      <AccountSwitch view={view} hidden={hidden} />
      {view === "appearance" ? (
        <AppearanceBody>
          <DrawingSettings />
        </AppearanceBody>
      ) : view === "purchases" ? (
        <PurchasesBody here={here} />
      ) : view === "hidden" ? (
        <HiddenBody here={here} />
      ) : (
        <AccountBody here={here} />
      )}
    </div>
  );
}
