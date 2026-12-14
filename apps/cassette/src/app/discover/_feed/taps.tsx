"use client";

/**
 * A listener's taps on their Discover page (founder, 2026-12-13): a record's menu has "Not for me" and "I already know
 * this", a row's has "Less like this row" (what each means: lib/discover/taps-rules.ts). A tap takes the record or the
 * row off the page at once and keeps it (/api/discover/taps), and the kit's Toast offers Undo for a moment, as Saved
 * does when a save is taken out (_taste/saved/SavedPage.tsx). What Undo couldn't put back, or a tap that couldn't be
 * kept, is said rather than lost, and the thing comes back.
 *
 * For someone signed in: a stranger's page has no one to remember a tap for. Each surface sends a tap by its own door
 * (lib/discover/taps-route.ts): the website by its session, the desktop app's window by the paired app's token
 * (/api/player/desk/discover/taps, through the window's /api/cloud-proxy). In the window a record you own keeps its
 * own menu (desk/Discover.tsx), and these lines go at the end of it rather than drawing a second menu (`lines`).
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { Button, Glyph, Toast, tokens, useMenu, type MenuEntry } from "@discovery/cassette-kit";
import type { Surface } from "@/lib/app-surface";

type Body = { kind: "not_for_me" | "known"; album_id: number } | { kind: "less_like"; list: string };
type Settled = { words: string; body: Body; undo: () => void };

export type DiscoverTaps = {
  recordGone: (id: number) => boolean;
  listGone: (list: string) => boolean;
  /** a record's menu: Not for me, I already know this, and the row's own line when the row has a list */
  recordMenu: (e: MouseEvent, r: { id: number; title: string }, list?: string) => void;
  /** the same lines, for a menu that's already the record's own (a record you own, in the window) */
  lines: (r: { id: number; title: string }, list?: string) => MenuEntry[];
  /** a row's "Less like this row" */
  lessLike: (list: string) => void;
};

const Ctx = createContext<DiscoverTaps | null>(null);

/** The page's taps, or null where there are none (signed out). */
export const useDiscoverTaps = () => useContext(Ctx);

type Send = (method: "POST" | "DELETE", body: Body) => Promise<boolean>;
const door =
  (path: string): Send =>
  (method, body) =>
    fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.ok, () => false);
/** Where a tap goes from each surface: the website by its session, the window by the paired app's device token. */
const webSend = door("/api/discover/taps");
const deskSend = door("/api/player/desk/discover/taps");
const tapSender = (surface: Surface): Send => (surface === "desk" ? deskSend : webSend);

const without = <T,>(s: ReadonlySet<T>, x: T) => {
  const n = new Set(s);
  n.delete(x);
  return n;
};

/** `surface` names the door a tap goes by; the sender is picked here, as the page around it may be drawn on the server
 *  (the website's DiscoverBody), which can hand a client part a string but never a function. */
export function DiscoverTapsProvider({ on, surface, children }: { on: boolean; surface: Surface; children: ReactNode }) {
  const send = tapSender(surface);
  const { open, menu } = useMenu();
  const [records, setRecords] = useState<ReadonlySet<number>>(() => new Set());
  const [lists, setLists] = useState<ReadonlySet<string>>(() => new Set());
  const [settled, setSettled] = useState<Settled | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // the Toast passes after a moment, as Saved's does
  useEffect(() => {
    if (!settled) return;
    const t = setTimeout(() => setSettled(null), 6000);
    return () => clearTimeout(t);
  }, [settled]);
  useEffect(() => {
    if (!failed) return;
    const t = setTimeout(() => setFailed(null), 6000);
    return () => clearTimeout(t);
  }, [failed]);

  const tap = useCallback(async (body: Body, words: string, hide: () => void, show: () => void) => {
    hide();
    setFailed(null);
    if (!(await send("POST", body))) {
      show();
      setSettled(null);
      setFailed("Couldn't keep that just now");
      return;
    }
    setSettled({ words, body, undo: show });
  }, [send]);

  const undo = useCallback(async () => {
    if (!settled) return;
    const { body, undo: show } = settled;
    setSettled(null);
    if (await send("DELETE", body)) show();
    else setFailed("Couldn't put that back");
  }, [settled, send]);

  const value = useMemo<DiscoverTaps>(() => {
    const record = (kind: "not_for_me" | "known", r: { id: number; title: string }) =>
      void tap(
        { kind, album_id: r.id },
        `Took ${r.title} off Discover`,
        () => setRecords((s) => new Set(s).add(r.id)),
        () => setRecords((s) => without(s, r.id)),
      );
    const lessLike = (list: string) =>
      void tap(
        { kind: "less_like", list },
        "You'll see less like that row",
        () => setLists((s) => new Set(s).add(list)),
        () => setLists((s) => without(s, list)),
      );
    const lines = (r: { id: number; title: string }, list?: string): MenuEntry[] => [
      { label: "Not for me", onSelect: () => record("not_for_me", r) },
      { label: "I already know this", onSelect: () => record("known", r) },
      ...(list ? (["separator", { label: "Less like this row", onSelect: () => lessLike(list) }] as MenuEntry[]) : []),
    ];
    return {
      recordGone: (id) => records.has(id),
      listGone: (list) => lists.has(list),
      recordMenu: (e, r, list) => open(e, lines(r, list)),
      lines,
      lessLike,
    };
  }, [records, lists, tap, open]);

  if (!on) return <>{children}</>;
  return (
    <Ctx.Provider value={value}>
      {children}
      {/* inside the kit's styles, as Saved's toast is (the menu draws its panel from them) */}
      {menu ? <div className={`${tokens.kit} ${tokens.follow}`}>{menu}</div> : null}
      {failed && !settled ? (
        <div className={`${tokens.kit} ${tokens.follow}`}>
          <Toast>{failed}</Toast>
        </div>
      ) : null}
      {settled ? (
        <div className={`${tokens.kit} ${tokens.follow}`}>
          <Toast>
            {settled.words}{" "}
            <Button look="word" icon={<Glyph name="undo" size={16} />} onClick={() => void undo()}>
              Undo
            </Button>
          </Toast>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}
