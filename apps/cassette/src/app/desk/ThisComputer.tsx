"use client";

/**
 * This computer's part in the account, when it isn't the main one (BUG-862; the founder's flow, call 4; round satellite,
 * 2026-12-13). The hub says what it is (sidecar satellite.go); every word is satellite-words.ts's:
 *
 *   spare      signed in, holding nothing. First it's greeted: "Bring your music to this computer?". Yes makes it a
 *              satellite. Not now asks the switch, which counts what would leave the library and the phones and never
 *              offers "main" to a computer holding under a quarter of the library (the cloud holds the same line).
 *              "Keep <main> as main" leaves it holding nothing.
 *   satellite  it receives the music from the main computer. Home's one line says so, this computer first: "Receiving
 *              from Windows PC", and how it's going under it. × hides it; Devices shows it again (Show on Home) and
 *              holds the switch. The library shows only what's here (the cloud filters it).
 *
 * The switch is the kit's dialog over the page you were on; the whole window is taken only while the hub starts again.
 * The main computer sees none of this.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ActionRow, Button, Dialog, Fact, Facts, Glyph, ICON, Note, Setting, Settings, tokens as kit, Toggle } from "@discovery/cassette-kit";
import { LogoMark } from "@/app/_taste/Brand";
import t from "@/app/_taste/taste.module.css";
import { useShell } from "@/app/dashboard/_shell/shell-context";
import { hubFetch, HUB_IN_REACH } from "@/lib/hub-origin";
import { setSendHome } from "@/lib/library-ingest";
import {
  BRING_KEY,
  HIDDEN_WORD,
  greetingKnows,
  keepKey,
  lineWords,
  MADE_MAIN_WORD,
  sendHomeOf,
  MAIN_ROW,
  MAKE_KEY,
  records,
  SHOW_ON_HOME,
  startingWords,
  SWITCH_KEY,
  switchWords,
  type ComputerStatus,
  type Light,
  type SwitchCounts,
} from "./satellite-words";
import { DESK } from "./types";
import d from "./desk.module.css";

export type { ComputerStatus, SwitchCounts } from "./satellite-words";

type Ctx = {
  status: ComputerStatus | null;
  /** the hub is starting again for its new role, and why */
  restarting: "join" | "main" | null;
  switchOpen: boolean;
  openSwitch: (open: boolean) => void;
  join: () => Promise<string | null>;
  keepMain: () => Promise<void>;
  makeMain: () => Promise<string | null>;
};

const ThisComputerCtx = createContext<Ctx | null>(null);

export const useThisComputer = () => useContext(ThisComputerCtx);

/** True only once the hub has said this computer is a satellite or a spare: the main one sees nothing. */
export function useNotMain(): boolean {
  const c = useThisComputer();
  return !!c?.status && c.status.role !== "main";
}

async function hubJSON<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; body: T | null }> {
  try {
    const r = await hubFetch(path, init);
    const body = (await r.json().catch(() => null)) as T | null;
    return { ok: r.ok, body };
  } catch {
    return { ok: false, body: null };
  }
}

const post = (body?: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body ?? {}),
});

export function ThisComputerProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { showToast } = useShell();
  const [status, setStatus] = useState<ComputerStatus | null>(null);
  const [restarting, setRestarting] = useState<"join" | "main" | null>(null);
  const [switchOpen, openSwitch] = useState(false);
  const role = useRef<string | null>(null);
  const why = useRef<"join" | "main" | null>(null);

  const read = useCallback(async () => {
    const { ok, body } = await hubJSON<ComputerStatus>("/api/satellite/status");
    if (!ok || !body) return;
    setStatus(body);
    // A new role means a new shelf: the cloud draws a satellite's own records, a spare's none.
    if (role.current !== null && role.current !== body.role) {
      if (body.role === "main" && why.current === "main") showToast(MADE_MAIN_WORD);
      why.current = null;
      setRestarting(null);
      router.refresh();
    }
    role.current = body.role;
  }, [router, showToast]);

  // adds on a computer that isn't the main one go home, and only when the main computer says it will take them
  useEffect(() => setSendHome(sendHomeOf(status), status != null), [status]);

  // a spare whose hub hasn't heard the library yet is asked again soon (greetingKnows)
  const waiting = status != null && !greetingKnows(status);
  useEffect(() => {
    if (!HUB_IN_REACH) return;
    void read();
    const busy = restarting || status?.syncing || waiting;
    const id = setInterval(() => void read(), busy ? 3_000 : 30_000);
    return () => clearInterval(id);
  }, [read, restarting, status?.syncing, waiting]);

  const join = useCallback(async () => {
    const { ok, body } = await hubJSON<{ error?: string }>("/api/satellite/join", post());
    if (!ok) return body?.error ?? "Couldn't reach your main computer's account just now.";
    why.current = "join";
    setRestarting("join");
    openSwitch(false);
    return null;
  }, []);

  const keepMain = useCallback(async () => {
    await hubJSON("/api/satellite/keep-main", post());
    openSwitch(false);
    await read();
  }, [read]);

  const makeMain = useCallback(async () => {
    const { ok, body } = await hubJSON<{ error?: string }>("/api/satellite/make-main", post({ confirm: true }));
    if (!ok) return body?.error ?? "That didn't go through.";
    why.current = "main";
    setRestarting("main");
    openSwitch(false);
    return null;
  }, []);

  const value = useMemo(() => ({ status, restarting, switchOpen, openSwitch, join, keepMain, makeMain }), [status, restarting, switchOpen, join, keepMain, makeMain]);
  return <ThisComputerCtx.Provider value={value}>{children}</ThisComputerCtx.Provider>;
}

/* ── the whole window: the greeting, and the moment the hub starts again ── */

function size(bytes: number | null | undefined): string | null {
  if (bytes == null || bytes <= 0) return null;
  const gb = bytes / 1e9;
  if (gb >= 1000) return `${(gb / 1000).toFixed(1)} TB`;
  if (gb >= 10) return `${Math.round(gb)} GB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1e6))} MB`;
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <main className={`${t.root} ${t.follows} ${kit.kit} ${kit.follow} ${d.away}`} data-follows="" data-density="compact">
      <LogoMark className={d.awayMark} />
      {children}
    </main>
  );
}

/** The first screen, every second computer. "Not now" asks the switch, over the greeting. */
export function Greeting() {
  const c = useThisComputer();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!c?.status) return null;
  if (c.restarting) return <Starting />;
  const s = c.status;
  if (!greetingKnows(s)) return null;
  const n = s.library?.records ?? 0;
  const take = size(s.libraryBytes);
  const room = size(s.freeBytes);
  const line =
    n === 0
      ? `Your library on ${s.main} is empty for now. Whatever you add there copies over your home Wi-Fi and plays here anywhere.`
      : [
          `Your ${records(n)} live on ${s.main}.`,
          take && room ? `They take about ${take}, and this computer has ${room} free.` : null,
          "They copy over your home Wi-Fi, then play here anywhere.",
        ]
          .filter(Boolean)
          .join(" ");
  return (
    <Frame>
      <h1 className={d.awayHead}>Bring your music to this computer?</h1>
      <p className={d.awayLine}>{line}</p>
      {s.mainReachable === false && <p className={d.awayLine}>{s.main} needs to be on and on this Wi-Fi to send them.</p>}
      {error && (
        <Note tone="danger" live>
          {error}
        </Note>
      )}
      <div className={d.awayKeys}>
        <ActionRow middle>
          <Button
            look="fill"
            give="keep"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(await c.join());
              setBusy(false);
            }}
          >
            {BRING_KEY}
          </Button>
          <Button look="line" give="keep" disabled={busy} onClick={() => c.openSwitch(true)}>
            Not now
          </Button>
        </ActionRow>
      </div>
      <SwitchDialog />
    </Frame>
  );
}

/** The whole window while the hub starts again: its words say which way it went (BUG-1368). */
export function Starting() {
  const c = useThisComputer();
  if (!c?.status) return null;
  const w = startingWords(c.restarting ?? "join", c.status.main);
  return (
    <Frame>
      <h1 className={d.awayHead}>{w.head}</h1>
      <p className={d.awayLine}>{w.line}</p>
    </Frame>
  );
}

/* ── the switch: the kit's dialog, the counts first, the safe key filled (D48) ── */

/** Asked from Devices, or from the greeting's "Not now". Mounted once in each whole-window place. */
export function SwitchDialog() {
  const c = useThisComputer();
  const open = !!c?.switchOpen;
  const [counts, setCounts] = useState<SwitchCounts | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    setCounts(null);
    setFailed(false);
    setError(null);
    void hubJSON<SwitchCounts>("/api/satellite/preview", post()).then(({ ok, body }) => {
      if (!live) return;
      if (ok && body) setCounts(body);
      else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [open]);
  if (!c?.status || c.status.role === "main") return null;
  const { role, main } = c.status;
  const close = () => c.openSwitch(false);
  const w = switchWords(role, main, counts, failed);
  // keeping the main one: a satellite only closes; a spare says so, and isn't greeted again by itself
  const keep = () => (role === "spare" ? void c.keepMain() : close());
  const act = async (go: () => Promise<string | null>) => {
    setBusy(true);
    setError(await go());
    setBusy(false);
  };
  const bringOffered = role === "spare" && !!counts && !w.offered;
  return (
    <Dialog open={open} onClose={close} title={w.title} line={w.line}>
      {w.facts && (
        <Facts>
          {w.facts.map(([label, value]) => (
            <Fact key={label} label={label}>
              {value}
            </Fact>
          ))}
        </Facts>
      )}
      <ActionRow end>
        {w.offered && (
          <Button look="word" give="name" tone={w.loses ? "danger" : undefined} disabled={busy} onClick={() => void act(c.makeMain)}>
            {MAKE_KEY}
          </Button>
        )}
        {bringOffered && (
          <Button look="word" give="name" disabled={busy} onClick={() => void act(c.join)}>
            {BRING_KEY}
          </Button>
        )}
        <Button look="fill" give="keep" disabled={busy} onClick={keep}>
          {keepKey(main)}
        </Button>
      </ActionRow>
      {error && (
        <Note tone="danger" live>
          {error}
        </Note>
      )}
    </Dialog>
  );
}

/* ── the line: Home's, hidden with ×, and the same line on Devices ── */

const HIDE_KEY = "cs-satellite-line-hidden";
const HIDE_EVENT = "cs-satellite-line";

/** Whether this window shows the line on Home (Devices' Show on Home): kept in the window, and heard by every part. */
export function useLineShown(): [boolean, (shown: boolean) => void] {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const read = () => {
      try {
        setShown(localStorage.getItem(HIDE_KEY) !== "1");
      } catch {
        /* private window: the line shows */
      }
    };
    read();
    window.addEventListener(HIDE_EVENT, read);
    return () => window.removeEventListener(HIDE_EVENT, read);
  }, []);
  const set = useCallback((next: boolean) => {
    setShown(next);
    try {
      if (next) localStorage.removeItem(HIDE_KEY);
      else localStorage.setItem(HIDE_KEY, "1");
    } catch {
      /* this window only */
    }
    window.dispatchEvent(new Event(HIDE_EVENT));
  }, []);
  return [shown, set];
}

/** This computer, with the main computer's light: answering, or away. */
function LineArt({ light }: { light: Light }) {
  return (
    <span className={d.lineArt}>
      <Glyph name="laptop" size={ICON.control} />
      <i className={d.nodeLight} data-light={light} aria-hidden="true" />
    </span>
  );
}

/** Home's one line: what this computer is doing, then how it's going; × hides it. A click opens Devices. */
export function SatelliteLine() {
  const c = useThisComputer();
  const { showToast } = useShell();
  const [shown, setShown] = useLineShown();
  const s = c?.status;
  if (!s || s.role === "main" || !shown) return null;
  const w = lineWords(s);
  return (
    <section className={d.line} aria-label="This computer">
      <Setting
        as="div"
        art={<LineArt light={w.light} />}
        href={`${DESK}/devices`}
        name={w.name}
        value={w.value ?? undefined}
        end={
          <Button
            look="word"
            round
            icon={<Glyph name="close" size={ICON.small} />}
            aria-label="Hide"
            title="Hide"
            onClick={() => {
              setShown(false);
              showToast(HIDDEN_WORD);
            }}
          />
        }
      />
    </section>
  );
}

/** Devices, on a computer that isn't the main one: its rows, in place of Add music (BUG-1369). */
export function ThisComputerSettings() {
  const c = useThisComputer();
  const [shown, setShown] = useLineShown();
  const [busy, setBusy] = useState(false);
  const s = c?.status;
  if (!c || !s || s.role === "main") return null;
  const w = lineWords(s);
  return (
    <section className={d.lineSettings} aria-label="This computer">
      <Settings label="This computer">
        <Setting art={<LineArt light={w.light} />} name={w.name} value={w.value ?? undefined} />
        <Setting name={SHOW_ON_HOME} end={<Toggle on={shown} onChange={setShown} label={SHOW_ON_HOME} />} />
        <Setting
          name={MAIN_ROW}
          value={s.main}
          end={
            s.role === "spare" ? (
              <Button
                look="line"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await c.join();
                  setBusy(false);
                }}
              >
                {BRING_KEY}
              </Button>
            ) : (
              <Button look="line" onClick={() => c.openSwitch(true)}>
                {SWITCH_KEY}
              </Button>
            )
          }
        />
      </Settings>
    </section>
  );
}

/** The sidebar's Devices line on a receiving computer: only while something is moving or paused. */
export function useSatelliteSide(): string | null {
  const s = useThisComputer()?.status;
  return s && s.role === "satellite" ? lineWords(s).side : null;
}
