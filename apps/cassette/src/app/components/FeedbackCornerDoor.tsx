"use client";

/**
 * The corner Feedback key's door in the root layout (board #1454). The key (FeedbackCorner) shows only for someone
 * signed in, so it and its styling load only then, and no page waits on that styling before it paints. For someone
 * this browser saw signed in last time (html[data-who="in"], lib/who-face.ts) the key is fetched while the session
 * answers, so it shows as soon as it would have.
 */

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { useSession } from "next-auth/react";

const loadKey = () => import("./FeedbackCorner");
const FeedbackCorner = dynamic(() => loadKey().then((m) => m.FeedbackCorner), { ssr: false });

export function FeedbackCornerDoor() {
  const { status } = useSession();
  useEffect(() => {
    if (document.documentElement.dataset.who === "in") void loadKey();
  }, []);
  return status === "authenticated" ? <FeedbackCorner /> : null;
}
