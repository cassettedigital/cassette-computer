/**
 * You: who you are on Cassette and how you sign in (the Account window's first place since round Account, the
 * founder 2026-12-06: Account and Settings are one place; its head says You, so its first part needs no title of its
 * own), then how the apps behave, the computers and phones
 * signed in, and the quiet way to leave (DeleteAccount: deleting is self-serve, BUG-884). Read-first and calm:
 * each setting shows what it is now and opens its form on a key, rather than every field in edit mode at once.
 *
 * Drawn in two places from this one body: the website's Account window (/account/you) and the desktop app's
 * desk window (/desk/account), on the kit's PanePage in both. In the app (token mode, no database) the account comes from
 * the cloud over the device token; the email, the password and deleting the account happen on the website,
 * where the person has a session (BUG-783), so their keys open it in the browser. The iPhone app opens this
 * page in its own web view for Delete Account, with a session made from the phone's sign-in.
 */

import type { ComponentProps } from "react";
import { redirect } from "next/navigation";
import { getDashboardSession } from "@/lib/dashboard/session";
import { isTokenMode, fetchPlayer, CLOUD_BASE } from "@/lib/player-client";
import { loadAccountPlayerData } from "@/lib/account-player-data";
import type { AccountPlayerData, SignIn } from "@/lib/player-answers";
import { PaneSection } from "@discovery/cassette-kit";
import { DesktopNotice } from "@/app/dashboard/components/DesktopNotice";
import { PasswordForm } from "@/app/dashboard/account/PasswordForm";
import { ChangeEmailForm } from "@/app/dashboard/account/ChangeEmailForm";
import { DisplayNameForm } from "@/app/dashboard/account/DisplayNameForm";
import { ProfileAvatarPicker } from "@/app/dashboard/account/ProfileAvatarPicker";
import { AddMusicToggle } from "@/app/dashboard/account/AddMusicToggle";
import { SignIns } from "@/app/dashboard/account/SignIns";
import { DiagnosticsToggle } from "@/app/dashboard/account/DiagnosticsToggle";
import { BetaToggle } from "@/app/dashboard/account/BetaToggle";
import { TestBuildsToggle } from "@/app/dashboard/account/TestBuildsToggle";
import { CollapsibleField } from "@/app/dashboard/account/CollapsibleField";
import { DeleteAccount } from "@/app/dashboard/account/DeleteAccount";
import { SettingList, SettingsPage } from "../_parts/parts";

export async function AccountBody({ here }: { here: string }) {
  const session = await getDashboardSession();
  if (session.kind === "unauth") redirect(`/sign-in?callbackUrl=${encodeURIComponent(here)}`);

  let data: AccountPlayerData | null;
  if (isTokenMode()) {
    try {
      data = await fetchPlayer<AccountPlayerData>("/api/player/account");
    } catch {
      return <DesktopNotice pageTitle="Account" cardTitle="You're offline" body="Reconnect to manage your account." />;
    }
  } else {
    data = await loadAccountPlayerData(session.user.id);
  }
  if (!data) redirect(`/sign-in?callbackUrl=${encodeURIComponent(here)}`);

  return <YouView data={data} app={isTokenMode()} onWebsite={isTokenMode() ? `${CLOUD_BASE}/account/you` : undefined} />;
}

/** You as drawn, from its data: the website's and the desktop window's, and the stand-in page's (proto/account-panes),
 *  which hands it made-up sign-ins in place of asking for them. */
export function YouView({
  data,
  app,
  onWebsite,
  signIns,
  here,
  stand,
}: {
  data: AccountPlayerData;
  /** inside the desktop app */
  app: boolean;
  /** where the keys that happen on the website open, in the app */
  onWebsite?: string;
  signIns?: SignIn[];
  /** the browser or computer this page is open on, in plain words ("Safari on a Mac"), for Signed in's first row */
  here?: string | null;
  /** the stand-in page: the picker as a preview (nothing saved), opening on one of its states */
  stand?: { picker?: ComponentProps<typeof ProfileAvatarPicker>["start"]; make?: string; addMusic?: { mode: "move" | "copy" | null } };
}) {
  const hasPassword = data.hasPassword;
  return (
    <SettingsPage title="You">
      <PaneSection label="Your picture, name and sign-in">
        <ProfileAvatarPicker currentImage={data.image ?? null} currentPreset={data.avatarPreset} name={data.name} email={data.email} preview={!!stand} start={stand?.picker} openOn={stand?.make} />
        <SettingList label="You">
          <CollapsibleField label="Display name" find="display-name" value={data.name?.trim() || "Not set"} action="Edit">
            <DisplayNameForm currentName={data.name ?? ""} />
          </CollapsibleField>
          <CollapsibleField label="Email" find="email" value={data.email} action="Change" href={onWebsite}>
            <ChangeEmailForm currentEmail={data.email} />
          </CollapsibleField>
          <CollapsibleField
            label="Password"
            find="password"
            value={hasPassword ? "••••••••" : `Not set. You sign in with ${data.oauth === "apple" ? "Apple" : "Google"}.`}
            action={hasPassword ? "Change" : "Add"}
            href={onWebsite}
          >
            <PasswordForm hasPassword={hasPassword} />
          </CollapsibleField>
        </SettingList>
      </PaneSection>

      {/* Server Mode is off for everyone until it comes back (the founder, 2026-11-09: "disabled universally. We'll
          add it back in gradually"; both phone apps ship with streaming off). ServerModeToggle is kept for then. Move
          music you add is the desktop app's alone, so the section is too. */}
      {app && (
        <PaneSection title="Listening">
          <SettingList label="Listening">
            <AddMusicToggle preview={stand?.addMusic} />
          </SettingList>
        </PaneSection>
      )}

      <PaneSection title="Signed in">
        <SignIns initial={signIns} here={here} app={app} />
      </PaneSection>

      <PaneSection title="Privacy and features">
        <SettingList label="Privacy and features">
          <DiagnosticsToggle initial={data.diagnosticsConsent ?? true} />
          <BetaToggle initial={data.isBetaTester} />
          {/* the computer app's test builds: an admin's alone, and the app's alone (TestBuildsToggle) */}
          {app && <TestBuildsToggle admin={!!data.isAdmin} />}
        </SettingList>
      </PaneSection>

      {/* deleting happens here, on the website (BUG-884); the desktop app opens it there */}
      <DeleteAccount onWebsite={onWebsite} />
    </SettingsPage>
  );
}
