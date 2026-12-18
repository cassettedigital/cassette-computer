"use client";

/**
 * Test builds (docs/DESKTOP_DEV_CHANNEL.md; the founder, 2026-12-16: "If the test build is my daily driver, I'm
 * a-okay with that ... ALWAYS be at or beyond the same version level as my users"): whether this computer stays on
 * the computer app's test builds through releases. On, it gets each test build and each release, whichever is newer;
 * off, releases only, and a computer running a test build moves to the release on its next update.
 *
 * The answer lives in the app itself (src-tauri/src/update_channel.rs), so the row is the app's alone, and an admin's
 * alone: only an admin can install a test build (/api/admin/desktop-dev). It shows once the app says where it stands,
 * so an app older than the setting draws nothing. A change asks for updates again at once (UPDATE_RECHECK), so the
 * update key offers the move straight away. Optimistic, and put back with a line under it if the app didn't take it.
 */

import { useEffect, useState } from "react";
import { Note, Toggle } from "@discovery/cassette-kit";
import { Setting } from "@/app/settings/_parts/parts";
import { UPDATE_RECHECK } from "@/lib/desktop-shell";

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function shell(): Invoke | null {
  const t = (globalThis as { __TAURI__?: { core?: { invoke?: Invoke } } }).__TAURI__;
  return t?.core?.invoke ?? null;
}

/** What it does now, on the line under its name. */
export function testBuildsLine(on: boolean): string {
  return on ? "This computer gets every test build, and every release the moment it's out" : "This computer gets releases only";
}

export function TestBuildsToggle({ admin, preview }: { admin: boolean; preview?: { on: boolean } }) {
  const [on, setOn] = useState<boolean | null>(preview?.on ?? null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // the stand-in page draws it on an answer of its own, and asks nothing
    if (preview || !admin) return;
    const invoke = shell();
    if (!invoke) return;
    let live = true;
    invoke("update_channel")
      .then((v) => {
        if (live && typeof v === "boolean") setOn(v);
      })
      .catch(() => {
        // an app older than the setting: no row
      });
    return () => {
      live = false;
    };
  }, [admin, preview]);
  if (on === null || !(admin || preview)) return null;

  const change = async (next: boolean) => {
    const was = on;
    setOn(next);
    setFailed(false);
    if (preview) return;
    const invoke = shell();
    if (!invoke) return;
    setBusy(true);
    try {
      await invoke("set_update_channel", { on: next });
      window.dispatchEvent(new Event(UPDATE_RECHECK));
    } catch {
      setOn(was);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Setting name="Test builds" find="test-builds" value={testBuildsLine(on)} end={<Toggle on={on} onChange={(v) => void change(v)} label="Test builds" disabled={busy} />}>
      {failed ? <Note tone="danger">Couldn&apos;t change that. Try again.</Note> : null}
    </Setting>
  );
}
