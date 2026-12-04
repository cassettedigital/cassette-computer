"use client";

/**
 * RealVisitor: marks a visit as a person's the first time they click, tap, scroll or
 * type, as the Web Analytics custom event "Real visitor" (once per browser tab).
 * Crawlers load pages and leave, so this count is the one to read for "are more
 * people coming?". The rule lives in @discovery/utils watchForPerson, shared with
 * Wonderlit so both sites count people the same way.
 */

import { useEffect } from "react";
import { track } from "@vercel/analytics";
import { watchForPerson } from "@discovery/utils";

export function RealVisitor() {
  useEffect(() => watchForPerson((how) => track("Real visitor", { how })), []);
  return null;
}
