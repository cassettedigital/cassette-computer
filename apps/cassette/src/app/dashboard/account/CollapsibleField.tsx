"use client";

/**
 * Read-first account setting: shows what it is now with a quiet key ("Edit", "Change", "Add") at the end,
 * and opens its form under it on press. Keeps the account page calm: nobody wants every field in edit mode
 * all the time. In the desktop app some changes happen on the website instead (`href`): the key opens it
 * in the browser.
 */

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@discovery/cassette-kit";
import { openOutside } from "@/lib/open-outside";
import { Setting } from "@/app/settings/_parts/parts";

export function CollapsibleField({
  label,
  value,
  action = "Edit",
  href,
  find,
  children,
}: {
  label: string;
  value: React.ReactNode;
  /** Verb on the key ("Edit" / "Change" / "Add"). */
  action?: string;
  /** The change happens on the website instead: the key opens this address in the browser. */
  href?: string;
  /** its entry in the Account window's search (settings/_parts/find.ts) */
  find?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const end = href ? (
    <Button look="line" onClick={() => openOutside(href)} title="Opens on the website">
      {action}
      <ArrowUpRight size={14} strokeWidth={2.25} aria-hidden="true" />
    </Button>
  ) : (
    <Button look={open ? "word" : "line"} aria-expanded={open} onClick={() => setOpen((o) => !o)} states={[action, "Cancel"]}>
      {open ? "Cancel" : action}
    </Button>
  );
  return (
    <Setting name={label} value={value} end={end} find={find}>
      {open && !href ? children : null}
    </Setting>
  );
}
