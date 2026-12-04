"use client";

/**
 * What the kit borrows from the app it runs in: the link (next/link on the web, a router push in the
 * desktop shell), the picture (the app's image pipeline), and inside the Mac and Windows apps the system's own
 * menus (`menu`, design wave 4, D16), which every Menu and pointer menu in the kit hands its lines to. The kit
 * itself imports nothing from any app, so it can move into packages/ as it is. An inner provider keeps the menus
 * of the one around it unless it gives its own.
 */

import { createContext, useContext, type AnchorHTMLAttributes, type ComponentType, type ReactNode } from "react";
import type { MenuEntry } from "./Menu";

export type KitLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
/** The app's own menu: shows these lines as the system's menu, at a point in the window or at the pointer. */
export type NativeMenu = (lines: MenuEntry[], at?: { x: number; y: number }) => void;
type Kit = { Link: ComponentType<KitLinkProps>; menu?: NativeMenu };

const Plain = (p: KitLinkProps) => <a {...p} />;
const Ctx = createContext<Kit>({ Link: Plain });

export function KitProvider({ link, menu, children }: { link: ComponentType<KitLinkProps>; menu?: NativeMenu; children: ReactNode }) {
  const outer = useContext(Ctx);
  return <Ctx.Provider value={{ Link: link, menu: menu ?? outer.menu }}>{children}</Ctx.Provider>;
}

export const useKitLink = () => useContext(Ctx).Link;
/** The app's own menus, inside the Mac and Windows apps; none anywhere else. */
export const useKitMenu = () => useContext(Ctx).menu;
