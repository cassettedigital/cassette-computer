"use client";

/**
 * The window's header: one line across the window's top, 52 tall, held still while the pages change (the founder,
 * 2026-12-19: "should we establish a stronger 'header bar' on the desktop app?"; then "Let's build B").
 *
 *   left    the sidebar key, back and forward, on one line at a fixed place from the window's edge, whatever the
 *           rail is doing: on the Mac after its close, minimise and zoom buttons; on Windows and Linux after the
 *           menu key, which pops up the menu bar's menus, drawn by the system (title_bar.rs show_app_menu)
 *   middle  the search (the website masthead's field, FindField), centred over the page column: results come in
 *           on the search page as you type; "/" or Cmd/Ctrl-K or F from anywhere puts the cursor in it
 *   right   status, only when it matters (Offline), then Update when a newer app is ready, then the account;
 *           on Windows and Linux the window's own minimise, maximise and close at the end. A word that comes
 *           grows leftward, so nothing else moves, and nothing below the header ever does.
 *
 * On Windows and Linux the header is the window's title bar (the founder, 2026-12-19: "In an IDEAL world, we're
 * sharing 'header' space with the native commands"): the desk asks the shell to put the system's title bar and the
 * menu bar away (title_bar.rs own_title_bar) and draws their keys only once it has, so an older shell keeps its own.
 * Their menus' shortcuts went with the menu bar, so the header hears them (useMenuKeys). The Mac's menu bar is the
 * Mac's, at the top of the screen; its window already runs under the page (tauri.conf.json titleBarStyle Overlay).
 */

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  ActionRow,
  Button,
  Glyph,
  WindowKeys,
  ICON,
} from "@discovery/cassette-kit";
import { FindField } from "@/app/_taste/FindField";
import { useDesk, useDeskAccount } from "./DeskShell";
import { AccountKey } from "./Sidebar";
import { WindowUpdate } from "./WindowUpdate";
import { useOnline } from "./network";
import { DESK } from "./types";
import d from "./desk.module.css";

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
type AppWindow = {
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<void>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onResized: (cb: () => void) => Promise<() => void>;
};
type Tauri = {
  core?: { invoke?: Invoke };
  window?: { getCurrentWindow?: () => AppWindow };
};
const tauri = (): Tauri | undefined =>
  (globalThis as { __TAURI__?: Tauri }).__TAURI__;

/** The system the window runs on (lib/desktop-shell sets it before the first paint), or nothing on the website. */
function useSystem(): "mac" | "windows" | "linux" | null {
  const [shell, setShell] = useState<"mac" | "windows" | "linux" | null>(null);
  useEffect(() => {
    const s = document.documentElement.getAttribute("data-shell");
    setShell(s === "mac" || s === "windows" || s === "linux" ? s : null);
  }, []);
  return shell;
}

/**
 * Windows and Linux: the header is the window's title bar, in an app that says it can be (html[data-own-title], set
 * before the first paint by the shell's flag and desktop-shell.ts). The header keeps the room for the menu key and the
 * window's keys from that first paint (desk.module.css), so nothing moves when they draw; an older app keeps the
 * system's title bar and the header keeps no room.
 */
function useOwnTitleBar(shell: ReturnType<typeof useSystem>) {
  const [own, setOwn] = useState(false);
  useEffect(() => {
    if (shell !== "windows" && shell !== "linux") return;
    const invoke = tauri()?.core?.invoke;
    if (!invoke || !document.documentElement.hasAttribute("data-own-title"))
      return;
    let gone = false;
    setOwn(true);
    invoke("own_title_bar", { own: true }).catch(() => !gone && setOwn(false));
    return () => {
      gone = true;
      void invoke("own_title_bar", { own: false }).catch(() => {});
    };
  }, [shell]);
  return own;
}

/**
 * The menu bar's shortcuts while it's away (title_bar.rs took them with it): the same ids its items send, so each does
 * what its item does. Space and the arrows stay the page's own, as they were (BUG-603, BUG-604).
 */
const MENU_KEYS: Record<string, string> = {
  o: "add-music",
  r: "rip",
  e: "eject",
  ",": "settings",
  l: "now-playing",
};
function useMenuKeys(own: boolean, menu: (id: string) => void) {
  const act = useRef(menu);
  act.current = menu;
  useEffect(() => {
    if (!own) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === "q") {
        e.preventDefault();
        void tauri()
          ?.core?.invoke?.("quit_cassette")
          .catch(() => {});
      } else if (MENU_KEYS[k]) {
        e.preventDefault();
        act.current(MENU_KEYS[k]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [own]);
}

/** The window's own buttons (the kit's WindowKeys), wired to the window: maximised or not, as the window says. */
function OwnKeys({ shell }: { shell: "windows" | "linux" }) {
  const [max, setMax] = useState(false);
  useEffect(() => {
    const w = tauri()?.window?.getCurrentWindow?.();
    if (!w) return;
    const read = () => void w.isMaximized().then(setMax, () => {});
    read();
    let off: (() => void) | null = null;
    let gone = false;
    void w.onResized(read).then(
      (u) => (gone ? u() : (off = u)),
      () => {},
    );
    return () => {
      gone = true;
      off?.();
    };
  }, []);
  const w = () => tauri()?.window?.getCurrentWindow?.();
  return (
    <WindowKeys
      os={shell}
      maximised={max}
      onMinimise={() => void w()?.minimize()}
      onMaximise={() => void w()?.toggleMaximize()}
      onClose={() => void w()?.close()}
    />
  );
}

/** The search in the header: what's typed drives the search page (`?q=`), which fills in as you type. */
function HeaderFind({ mac }: { mac: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const field = useRef<HTMLTextAreaElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const typing = useRef<number | null>(null);
  const [value, setValue] = useState("");
  const onSearch = pathname === `${DESK}/search`;
  // the field says what the search page is showing, and empties once you've gone to another page
  useEffect(() => {
    if (onSearch)
      setValue(new URLSearchParams(window.location.search).get("q") ?? "");
    else setValue("");
  }, [onSearch, pathname]);
  const go = (raw: string, now?: boolean) => {
    if (typing.current) window.clearTimeout(typing.current);
    const send = () => {
      const v = raw.trim();
      const to = v
        ? `${DESK}/search?q=${encodeURIComponent(v)}`
        : `${DESK}/search`;
      if (window.location.pathname === `${DESK}/search`) router.replace(to);
      else if (v) router.push(to);
    };
    if (now) send();
    else typing.current = window.setTimeout(send, 120);
  };
  // "/" from anywhere that isn't a text field, or Cmd/Ctrl-K (or F), puts the cursor in the field, its words selected
  useEffect(() => {
    const focus = () => {
      field.current?.focus();
      field.current?.select();
    };
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inField =
        !!el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable);
      if (
        (e.key === "/" && !inField) ||
        (["k", "f"].includes(e.key.toLowerCase()) &&
          (e.metaKey || e.ctrlKey) &&
          !e.shiftKey &&
          !e.altKey)
      ) {
        e.preventDefault();
        focus();
      }
    };
    // a press anywhere outside the pill lets go of the field (the founder, 2026-12-19: "I don't like that clicking
    // elsewhere on the header doesn't deselect search"): the header is the window's drag region, whose press moves
    // the window and so never takes the focus from the field by itself
    const away = (e: PointerEvent) => {
      const el = field.current;
      if (el && document.activeElement === el && !pill.current?.contains(e.target as Node)) el.blur();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("desk:find", focus);
    window.addEventListener("pointerdown", away, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("desk:find", focus);
      window.removeEventListener("pointerdown", away, true);
    };
  }, []);
  return (
    <div className={d.headFind} data-tauri-drag-region>
      {/* the header's pill, the field bare inside it, as the masthead's pill holds it */}
      <div className={d.headField} ref={pill}>
        <FindField
          action={`${DESK}/search`}
          onSubmit={(e) => {
            e.preventDefault();
            go(value, true);
          }}
          field={{
            ref: field,
            placeholder: "Search",
            "aria-label": "Search your library",
            value,
            onChange: (e) => {
              setValue(e.target.value);
              go(e.target.value);
            },
            onKeyDown: (e) => {
              if (e.key !== "Escape") return;
              // the first empties the field; the next takes you back from the search page, or leaves the field
              e.preventDefault();
              if (value) {
                setValue("");
                go("", true);
              } else if (onSearch) router.back();
              else e.currentTarget.blur();
            },
          }}
          hint={<kbd className={d.headHint}>{mac ? "⌘K" : "Ctrl K"}</kbd>}
          close={
            value
              ? {
                  label: "Clear the search",
                  onClose: () => {
                    setValue("");
                    go("", true);
                    field.current?.focus();
                  },
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}

export function WindowHeader({
  nav,
  update,
  slim,
  onSlim,
  menu,
}: {
  nav: { canBack: boolean; canForward: boolean; go: (by: -1 | 1) => void };
  update: Parameters<typeof WindowUpdate>[0];
  slim: boolean;
  onSlim: (v: boolean) => void;
  /** Does what a menu bar item does, by its id (DeskShell's menu answers). */
  menu: (id: string) => void;
}) {
  const shell = useSystem();
  const own = useOwnTitleBar(shell);
  useMenuKeys(own, menu);
  const account = useDeskAccount();
  const { offline: drawnOffline } = useDesk();
  // offline when the window was drawn from the kept copy, or when the network has gone since
  const online = useOnline();
  const offline = drawnOffline || !online;
  const { canBack, canForward, go } = nav;
  const mac = shell === "mac";
  const keyName = (k: string) =>
    `${k} (${mac ? "⌘" : "Ctrl "}${k === "Back" ? "[" : "]"})`;
  // Cmd/Ctrl + [ and ] go back and forward, as in every app with history
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "[") {
        e.preventDefault();
        go(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        go(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);
  const openMenu = (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    void tauri()
      ?.core?.invoke?.("show_app_menu", { x: r.left, y: r.bottom + 4 })
      .catch(() => {});
  };
  return (
    <header className={d.header} data-tauri-drag-region>
      <div className={d.headNav}>
        {/* the menu bar's menus, behind one key, where the header is the title bar: its room kept from the first paint */}
        <span className={d.menuSlot}>
          {own && (
            <Button
              look="word"
              round
              give="keep"
              aria-label="Menu"
              title="Menu"
              icon={<Glyph name="menu" size={ICON.row} />}
              onClick={openMenu}
            />
          )}
        </span>
        {/* the window's keys, one row (the kit's toolbar row: close together, never giving way) */}
        <ActionRow form="toolbar" label="Window">
          <Button
            look="word"
            round
            give="keep"
            aria-label={slim ? "Show the sidebar" : "Hide the sidebar"}
            title={slim ? "Show the sidebar" : "Hide the sidebar"}
            icon={<Glyph name="sidebar" size={ICON.row} />}
            onClick={() => onSlim(!slim)}
          />
          <Button
            look="word"
            round
            give="keep"
            aria-label="Back"
            title={keyName("Back")}
            disabled={!canBack}
            icon={
              <span className={d.flip}>
                <Glyph name="chevronRight" size={ICON.row} />
              </span>
            }
            onClick={() => go(-1)}
          />
          <Button
            look="word"
            round
            give="keep"
            aria-label="Forward"
            title={keyName("Forward")}
            disabled={!canForward}
            icon={<Glyph name="chevronRight" size={ICON.row} />}
            onClick={() => go(1)}
          />
        </ActionRow>
      </div>
      <HeaderFind mac={mac} />
      <div className={d.headYou}>
        {/* no internet: the window is the copy kept on this computer; the music still plays from it */}
        {offline && (
          <span className={d.headStatus} role="status">
            Offline
          </span>
        )}
        <WindowUpdate {...update} />
        {account && <AccountKey account={account} />}
        <span className={d.ownSlot}>
          {own && (shell === "windows" || shell === "linux") && (
            <OwnKeys shell={shell} />
          )}
        </span>
      </div>
    </header>
  );
}
