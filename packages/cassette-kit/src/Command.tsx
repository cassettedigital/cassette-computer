"use client";

/**
 * A command (the founder, 2026-12-18: install help "giving them terminal commands to install Cassette in its various
 * forms"): one line to type into a terminal, set in the mono face on a soft panel, and a Copy key beside it that puts
 * the whole line on the clipboard. A line too long for its column scrolls inside the panel rather than breaking, so
 * what is copied is what is read. Copy says Copied for a moment after, and is as wide as Copied all along (states).
 *
 * It takes no class and no style; where it sits is its parent's business.
 */

import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import c from "./command.module.css";

export function Command({ line, label }: { line: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const code = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
    } catch {
      // no clipboard (an older browser, a page without permission): select the line, so a copy from the keyboard
      // takes it whole
      const el = code.current;
      const sel = window.getSelection();
      if (!el || !sel) return;
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  return (
    <div className={c.command}>
      <code ref={code} className={c.line}>
        {line}
      </code>
      <Button look="word" onClick={copy} states={["Copy", "Copied"]} aria-label={copied ? "Copied" : label}>
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
