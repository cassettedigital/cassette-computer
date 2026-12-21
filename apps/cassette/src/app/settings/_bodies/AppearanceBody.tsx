/**
 * Appearance: light or dark (kept per device). No skins (the founder's D14). Nothing to load, so a thin frame around
 * the client picker. Drawn in the website's Account window and in the desk's window, on the kit's PanePage in both.
 */

import { AppearancePicker } from "@/app/dashboard/appearance/AppearancePicker";
import type { ReactNode } from "react";
import { SettingsPage } from "../_parts/parts";

/** `children`: sections only one window has, after light or dark (the Linux window's Drawing, desk/Drawing.tsx). */
export function AppearanceBody({ children }: { children?: ReactNode }) {
  return (
    <SettingsPage title="Appearance">
      <AppearancePicker />
      {children}
    </SettingsPage>
  );
}
