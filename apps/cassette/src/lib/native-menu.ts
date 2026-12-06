/**
 * The system's own menus inside the Mac and Windows apps (design wave 4, D16; the founder: "Right clicking on a mac
 * and getting something other than a mac right click menu SUCKS."). The kit's Menu and its pointer menu hand their
 * lines to this through KitProvider's `menu`; it builds a real menu with Tauri's menu API (the shell's global
 * `__TAURI__.menu`, allowed by `core:default` for the app's own pages) and shows it at the pointer, or under the key
 * that opened it. A submenu (Add to playlist and every playlist, the 11-21 submenus) is a real submenu; a caption is a
 * line that can't be chosen; one choice of several is ticked; a rule is the system's separator. Lines still being asked
 * about (a song's Copy Link while the cloud answers) wait a moment for their answer, then show what they have.
 *
 * Outside the apps there is no `__TAURI__`, so `nativeMenu()` gives nothing and the house draws its menus.
 */

import type { MenuEntry, NativeMenu } from "@discovery/cassette-kit";

type Item = { close?: () => Promise<void> };
// Tauri's menu classes are made by a static `new` (Menu.new({ items })), not by a constructor
type TauriMenu = {
  Menu: { "new"(opts: { items: Item[] }): Promise<Item & { popup(at?: unknown): Promise<void> }> };
  MenuItem: { "new"(opts: { text: string; enabled?: boolean; action?: () => void }): Promise<Item> };
  CheckMenuItem: { "new"(opts: { text: string; enabled?: boolean; checked: boolean; action?: () => void }): Promise<Item> };
  Submenu: { "new"(opts: { text: string; enabled?: boolean; items: Item[] }): Promise<Item> };
  PredefinedMenuItem: { "new"(opts: { item: "Separator" }): Promise<Item> };
};
type Tauri = { menu?: TauriMenu; dpi?: { LogicalPosition: new (x: number, y: number) => unknown } };

/** How long a line still being asked about may hold the menu back before it shows what it has. */
const WAIT_MS = 350;

const tauri = (): Tauri | undefined => (globalThis as { __TAURI__?: Tauri }).__TAURI__;

/** The lines with every answer that came in time put in place, and the rules tidied: never two running, nor one at
    either end (a section left empty by its condition leaves no rule behind). */
async function settle(lines: MenuEntry[]): Promise<MenuEntry[]> {
  const flat: MenuEntry[] = [];
  for (const line of lines) {
    if (line !== "separator" && "later" in line) {
      const got = await Promise.race([line.later.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS))]);
      flat.push(...(await settle(got ?? line.until)));
    } else flat.push(line);
  }
  const tidy = flat.filter((line, i) => line !== "separator" || (i > 0 && flat[i - 1] !== "separator"));
  while (tidy[0] === "separator") tidy.shift();
  while (tidy[tidy.length - 1] === "separator") tidy.pop();
  return tidy;
}

async function build(t: TauriMenu, given: MenuEntry[]): Promise<Item[]> {
  const out: Item[] = [];
  const lines = await settle(given);
  for (const line of lines) {
    if (line === "separator") {
      out.push(await t.PredefinedMenuItem.new({ item: "Separator" }));
    } else if ("later" in line) {
      continue; // settled above
    } else if ("caption" in line) out.push(await t.MenuItem.new({ text: line.caption, enabled: false }));
    else if ("submenu" in line) out.push(await t.Submenu.new({ text: line.label, enabled: !line.disabled, items: await build(t, line.submenu) }));
    // the kit draws a menu that picks several itself (it stays open; the system's closes on a pick), so a tick line
    // only arrives here by mistake: it still works, one tick per opening
    else if ("ticked" in line) out.push(await t.CheckMenuItem.new({ text: line.label, checked: line.ticked, enabled: !line.disabled, action: () => void line.onTick(!line.ticked) }));
    else if (line.checked !== undefined) out.push(await t.CheckMenuItem.new({ text: line.label, checked: line.checked, enabled: !line.disabled, action: () => line.onSelect() }));
    else out.push(await t.MenuItem.new({ text: line.label, enabled: !line.disabled, action: () => line.onSelect() }));
  }
  return out;
}

/** The app's own menus, when the page runs inside the Mac or Windows app; nothing on the website. */
export function nativeMenu(): NativeMenu | undefined {
  const t = tauri();
  const menus = t?.menu;
  if (!menus) return undefined;
  return (lines, at) => {
    void (async () => {
      const menu = await menus.Menu.new({ items: await build(menus, lines) });
      await menu.popup(at && t?.dpi ? new t.dpi.LogicalPosition(at.x, at.y) : undefined);
    })().catch((e) => console.error("native menu:", e));
  };
}
