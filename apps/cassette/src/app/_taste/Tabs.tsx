"use client";

/**
 * Tabs: switching the content inside one view (a guide's per-platform steps). React Aria's tabs underneath
 * (roving focus, the tab roles); the tab row is a run of the kit's outlined keys in the button type, the
 * one showing latched (its outline in the full ink over the wash), the same look as any latched key. The rail's
 * switch for a row is SwitchTabs.tsx, a file of its own so a page carries only the look it draws. Not for moving
 * between pages: those are links.
 */

import type { ReactNode } from "react";
import { Tabs as AriaTabs, Tab, TabList, TabPanel } from "react-aria-components";
import s from "./tabs.module.css";

export type TabItem = { id: string; label: string; content: ReactNode };

/** `selected` and `onSelect` make it the page's to keep (Saved opens on the view last used, round Save 12-05); left out,
 *  it opens on its first tab and keeps its own. */
export function Tabs({
  tabs,
  selected,
  onSelect,
  "aria-label": ariaLabel,
}: {
  tabs: TabItem[];
  selected?: string;
  onSelect?: (id: string) => void;
  "aria-label": string;
}) {
  return (
    <AriaTabs className={s.tabs} selectedKey={selected} onSelectionChange={onSelect ? (k) => onSelect(String(k)) : undefined}>
      <TabList className={s.list} aria-label={ariaLabel}>
        {tabs.map((t) => (
          <Tab key={t.id} id={t.id} className={s.tab}>
            {t.label}
          </Tab>
        ))}
      </TabList>
      {tabs.map((t) => (
        <TabPanel key={t.id} id={t.id} className={s.panel}>
          {t.content}
        </TabPanel>
      ))}
    </AriaTabs>
  );
}
