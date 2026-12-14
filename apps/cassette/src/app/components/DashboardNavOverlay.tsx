"use client";

/**
 * DashboardNavOverlay — instant feedback for "enter the dashboard".
 *
 * Mounted once in Providers. When a user clicks a link into /dashboard from
 * OUTSIDE the dashboard (marketing nav, BuyDirect CTA, help back-link, etc.), it
 * paints a full-screen dashboard shell skeleton immediately — client-side, no
 * server round-trip — so the marketing page never just sits there while the
 * dynamic dashboard route resolves. It clears the instant the real dashboard
 * commits (the pathname becomes /dashboard*), handing off to the real shell
 * (whose own SidebarSkeleton + home skeleton then stream).
 *
 * Intra-dashboard navigations are intentionally ignored — those are already
 * covered by the dashboard's route-level loading.tsx.
 *
 * Only the listener rides on every page. What it draws (DashboardNavOverlayView: the old dashboard's skeletons and
 * their styling) loads on its own the first time a pointer or the keyboard reaches a dashboard link, so it is ready
 * by the click, and no page waits on its styling before it paints (board #1454).
 */

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const loadView = () => import("./DashboardNavOverlayView");
const OverlayView = dynamic(loadView, { ssr: false });

// Failsafe: if a navigation never commits (cancelled, error, blocked), don't trap
// the user under the overlay forever.
const MAX_VISIBLE_MS = 12000;

/** The /dashboard link an event happened on, if any. */
function dashboardLink(e: Event): HTMLAnchorElement | null {
  const anchor = (e.target as Element | null)?.closest?.("a");
  const href = anchor?.getAttribute("href");
  return anchor && href && href.startsWith("/dashboard") ? anchor : null;
}

export function DashboardNavOverlay() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Arrived (or moved anywhere new) → tear the overlay down.
  useEffect(() => {
    setActive(false);
  }, [pathname]);

  // A pointer over, a press on or the focus on a dashboard link fetches the skeleton, once.
  useEffect(() => {
    if (pathname.startsWith("/dashboard")) return;
    const warm = (e: Event) => {
      if (!dashboardLink(e)) return;
      void loadView();
      for (const type of WARM) document.removeEventListener(type, warm, true);
    };
    for (const type of WARM) document.addEventListener(type, warm, true);
    return () => {
      for (const type of WARM) document.removeEventListener(type, warm, true);
    };
  }, [pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const anchor = dashboardLink(e);
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      // Already inside the dashboard → the route's loading.tsx handles it.
      if (pathname.startsWith("/dashboard")) return;

      setActive(true);
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  // Failsafe auto-dismiss.
  useEffect(() => {
    if (!active) {
      if (timer.current) clearTimeout(timer.current);
      return;
    }
    timer.current = setTimeout(() => setActive(false), MAX_VISIBLE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [active]);

  return active ? <OverlayView /> : null;
}

const WARM = ["pointerover", "pointerdown", "focusin"] as const;
