"use client";

/**
 * RadioDock: the corner radio dock wired to the radio lane. It rides on every page (the app's providers) and shows
 * while a station is tuned. What it draws (RadioDockView, RadioDock.tsx) and its styling load only then, so no page
 * waits on the dock's styling before it paints (board #1454).
 */

import dynamic from "next/dynamic";
import { inPanelFrame } from "@/lib/app-surface";
import { useRadioNow } from "./RadioProvider";
import { useRadioInRail } from "./rail-claim";

const RadioDockView = dynamic(() => import("./RadioDock").then((m) => m.RadioDockView), { ssr: false });

export function RadioDock() {
  // only shows what's on, so it never asks for the station list itself (it rides on every page)
  const radio = useRadioNow();
  const inRail = useRadioInRail();
  const { station, status, nowPlaying } = radio;
  // on a wide window in the taste frame the page's right rail shows it instead (_taste/radio/RadioRail)
  if (inRail) return null;
  // in the account window's side panel the window's own dock shows it (the panel's radio is the window's)
  if (!station || status === "idle" || inPanelFrame()) return null;
  return <RadioDockView station={station} status={status} nowPlaying={nowPlaying} onStop={radio.stop} onRetry={() => radio.play(station.slug)} />;
}
