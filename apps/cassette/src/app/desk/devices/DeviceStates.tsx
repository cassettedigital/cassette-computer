"use client";

/**
 * The Mac and Windows window's Devices page, drawn from made-up devices for pictures at /proto/states/devices (the founder, 12-17: "we need to
 * add a way to delete devices"): the real map (desk/device-map.tsx) with the real Remove device… menu and its real
 * words (desk/device-remove.ts), the way the disc's states are drawn (desk/disc/DiscStates.tsx). The page that mounts it
 * is dev-only (lib/routes/visibility.ts: /proto/states/*). No hub, no cloud, no sign-in:
 * nothing is read or written, and Remove only closes the question.
 *
 *   ?state=page|menu|confirm   the page; the old iPhone's right-click menu open; its question asked
 *   ?paper=light|dark          hold one paper (default: follow the device)
 *
 * The detail under the map is drawn with the kit's parts DeviceDetail uses (Shelves.tsx, which reaches the desk's server
 * code, so it can't be drawn here), with made-up words; the Add music row above the map (which needs the window's own
 * import and disc state) is left out. In the app the menu is the system's own and the question is the Mac's own alert
 * (lib/ask: the app's name as its heading, the question under it, Remove and Cancel); here the house draws the menu,
 * and the alert's words and keys are drawn in the kit's dialog.
 */

import { Suspense, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useSearchParams } from "next/navigation";
import NextLink from "next/link";
import { ActionRow, Button, Dialog, KitProvider, SectionHead, Stat, Stats, tokens as kit, useMenu, type KitLinkProps } from "@discovery/cassette-kit";
import { nativeMenu } from "@/lib/native-menu";
import t from "@/app/_taste/taste.module.css";
import d from "@/app/desk/desk.module.css";
import { PageHead } from "@/app/desk/heads";
import { DeviceMap } from "@/app/desk/device-map";
import { deviceMenu, removeQuestion } from "@/app/desk/device-remove";
import type { DeskDevice, DeskDevices } from "@/app/desk/types";
import s from "./states.module.css";

const KitLink = (p: KitLinkProps) => <NextLink {...p} />;

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const phone = (over: Partial<DeskDevice> & Pick<DeskDevice, "id" | "name">): DeskDevice => ({
  kind: "iPhone",
  glyph: "iphone",
  light: "offline",
  seen: "Last seen",
  albums: 212,
  held: [],
  keptOff: [],
  platform: "ios",
  signedIn: false,
  ...over,
});

const DEVICES: DeskDevices = {
  mac: { id: "mac", name: "Studio MacBook", kind: "Computer", glyph: "laptop", light: "live", seen: "Active", albums: 243, held: [], keptOff: [], lastSync: "2 min ago" },
  phones: [
    phone({ id: "37EE0C53", name: "Sam's iPhone", light: "live", seen: "Active", seenAt: ago(0), signedIn: true, albums: 243 }),
    phone({ id: "7600b304", name: "Pixel 8", kind: "Android phone", platform: "android", light: "idle", seen: "Last seen 3h ago", seenAt: ago(0.1), signedIn: true, albums: 241 }),
    phone({ id: "ACB0B3D8", name: "Old iPhone", seen: "Last seen 5 weeks ago", seenAt: ago(37), albums: 198 }),
    phone({ id: "usb-33b633e5", name: "Car stick", kind: "Music player", glyph: "usb", platform: "usb", seen: "Last seen 3 months ago", seenAt: ago(91), albums: 40 }),
  ],
  albumTotal: 243,
  songs: 2339,
  scope: "everything",
};
const OLD = DEVICES.phones[2]!;

function DevicesBoard() {
  const q = useSearchParams();
  const paper = q.get("paper") === "light" || q.get("paper") === "dark" ? q.get("paper")! : undefined;
  const systemMenu = useMemo(() => nativeMenu(), []);
  // the window's paper on the body, the way the window puts it there (DeskShell): it follows the device, or holds ?paper=
  useEffect(() => {
    const on = [kit.kit, kit.follow, d.deskBody];
    document.body.classList.add(...on);
    document.body.dataset.density = "compact";
    if (paper) document.body.dataset.paper = paper;
    return () => {
      document.body.classList.remove(...on);
      delete document.body.dataset.density;
      delete document.body.dataset.paper;
    };
  }, [paper]);
  return (
    <KitProvider link={KitLink} menu={systemMenu}>
      <Board paper={paper} state={q.get("state") ?? "page"} />
    </KitProvider>
  );
}

function Board({ paper, state }: { paper?: string; state: string }) {
  const [selected, setSelected] = useState(OLD.id);
  const [asking, setAsking] = useState(state === "confirm");
  const cm = useMenu();
  const mapRef = useRef<HTMLDivElement>(null);
  const dev = DEVICES.phones.find((p) => p.id === selected) ?? OLD;
  const menuFor = (x: DeskDevice) =>
    deviceMenu(x, () => setAsking(true));
  const onDeviceMenu = (e: MouseEvent, x: DeskDevice) => cm.open(e, menuFor(x));
  // the menu open for the picture, where a right-click opens it: beside the device on the map, clear of its name
  useEffect(() => {
    if (state !== "menu") return;
    const at = Array.from(mapRef.current?.querySelectorAll("button") ?? []).find((b) => b.textContent?.includes(OLD.name))?.getBoundingClientRect();
    if (!at) return;
    cm.open({ clientX: at.right + 8, clientY: at.top + at.height / 2, preventDefault: () => {} } as unknown as MouseEvent, menuFor(OLD));
    // once, when the page is drawn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <div className={`${t.root} ${t.follows} ${kit.kit} ${kit.follow} ${d.deskBody} ${s.sheet}`} data-follows="" data-density="compact" data-paper={paper}>
      <div className={d.page}>
        <PageHead title="Devices" />
        <div ref={mapRef}>
          <DeviceMap devices={DEVICES} selected={selected} onSelect={setSelected} onDeviceMenu={onDeviceMenu} />
        </div>
        {cm.menu}
        <section className={d.detail} aria-label={dev.name}>
          <SectionHead name shout={dev.name} answer={dev.kind.toLowerCase()} />
          <Stats size="small">
            <Stat label="Albums on it" value={`${dev.albums} of ${DEVICES.albumTotal}`} />
            <Stat label="Status" value={dev.seen === "Active" ? "Connected now" : dev.seen} />
          </Stats>
        </section>
      </div>
      {/* the Mac's own alert carries the app's name as its heading and the whole question under it (lib/ask, the
          dialog plugin's message with no title): drawn here in the kit's dialog, same words, same two keys */}
      <Dialog open={asking} onClose={() => setAsking(false)} title="Cassette" line={removeQuestion(dev).replace("\n\n", " ")}>
        <ActionRow>
          <Button look="line" give="word" onClick={() => setAsking(false)}>
            Cancel
          </Button>
          <Button look="fill" give="word" onClick={() => setAsking(false)}>
            Remove
          </Button>
        </ActionRow>
      </Dialog>
    </div>
  );
}

/** It reads the address (?state=), so the build draws it only in the browser: Next refuses useSearchParams outside a Suspense boundary when it prerenders. */
export function DeviceStates() {
  return (
    <Suspense>
      <DevicesBoard />
    </Suspense>
  );
}
