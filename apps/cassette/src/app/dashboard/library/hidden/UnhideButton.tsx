"use client";

/**
 * UnhideButton: brings one hidden album back. POSTs the album's group key to /api/sync/library/unhide (which
 * clears removed_at and drops the `hidden` tombstones), then refreshes so the album drops off the Hidden list.
 * The player kit's key.
 */

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { Button } from "@discovery/cassette-kit";
import { missed } from "@/lib/fetch-missed";

export function UnhideButton({ groupKey }: { groupKey: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function unhide() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/sync/library/unhide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "album", group_key: groupKey }),
      });
      if (!res.ok) throw missed(res, new Error("unhide failed"));
      router.refresh();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  const glyph = <RotateCcw size={14} strokeWidth={2.25} aria-hidden="true" />;
  // every state as its children are, the glyph with its words, so the key holds the widest
  const states = ["Unhide", "Unhiding…", "Try again"].map((words) => (
    <Fragment key={words}>
      {glyph}
      {words}
    </Fragment>
  ));

  return (
    <Button look={failed ? "line" : "line"} tone={failed ? "danger" : undefined} onClick={unhide} disabled={busy} states={states}>
      {glyph}
      {busy ? "Unhiding…" : failed ? "Try again" : "Unhide"}
    </Button>
  );
}
