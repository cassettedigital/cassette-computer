"use client";

/**
 * Remove a device: the one way, from every place that offers it (the old dashboard's device card and device page, and
 * the Mac and Windows window's Devices page). It asks the cloud's DELETE /api/sync/devices/[id] (which signs the
 * device out, cancels what it was still asked to fetch, and forgets its row and song list; the music on it stays), and
 * for a corded player (platform "usb") the hub forgets it too, fail-soft: a hub out of reach leaves the cloud's removal
 * standing, and the hub drops the card as a stranger on its own.
 *
 * Inside the paired app the request goes to the cloud with the computer's own sign-in, which the route accepts
 * (sync-auth.ts canUnpairDevice); on the website, with the session.
 */

import { postSidecar } from "@/lib/rip-status";

export type Removed = { ok: true } | { ok: false; message: string };

export async function removeDevice(deviceId: string, platform?: string | null): Promise<Removed> {
  try {
    const res = await fetch(`/api/sync/devices/${encodeURIComponent(deviceId)}`, { method: "DELETE", credentials: "include" });
    if (res.ok) {
      if (platform === "usb") await postSidecar("/api/usb/forget", { deviceId });
      return { ok: true };
    }
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return { ok: false, message: body?.message || `Couldn't remove this device (${res.status}).` };
  } catch {
    return { ok: false, message: "Couldn't reach the server. Check your connection and try again." };
  }
}
