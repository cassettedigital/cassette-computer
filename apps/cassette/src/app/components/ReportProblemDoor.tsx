"use client";

/**
 * The note box's door on every page (board #1454): it hears the Feedback door's event (feedback-door) and loads the
 * box (ReportProblem) and its styling the first time a door opens it, so no page waits on the box's styling before it
 * paints. From then on the box is mounted and hears every opening itself, keeping a closed draft as it always has.
 * For someone this browser saw signed in (html[data-who="in"], lib/who-face.ts), whose corner key and menus open it,
 * the box is fetched once the page has settled, so their first click opens it at once.
 */

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { OPEN_FEEDBACK_EVENT, type FeedbackOpen } from "./feedback-door";

const loadBox = () => import("./ReportProblem");
const ReportProblem = dynamic(() => loadBox().then((m) => m.ReportProblem), { ssr: false });

export function ReportProblemDoor() {
  const [first, setFirst] = useState<FeedbackOpen | null>(null);

  useEffect(() => {
    if (first) return;
    const onOpen = (e: Event) => setFirst((e as CustomEvent<FeedbackOpen>).detail ?? {});
    window.addEventListener(OPEN_FEEDBACK_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_FEEDBACK_EVENT, onOpen);
  }, [first]);

  useEffect(() => {
    if (document.documentElement.dataset.who !== "in") return;
    // Safari has no idle callback: a moment after the page settles does the same job
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => void loadBox(), { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(() => void loadBox(), 1500);
    return () => window.clearTimeout(id);
  }, []);

  return first ? <ReportProblem first={first} /> : null;
}
