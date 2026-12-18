"use client";

/**
 * SettingGroups (system/parts.ts): its own file and sheet, so a pane that draws no groups of switches carries none of
 * their keys or styles.
 */

import { useState } from "react";
import { ActionRow } from "./ActionRow";
import { AsWritten } from "./AsWritten";
import { Button } from "./Button";
import { Glyph, ICON } from "./Glyph";
import { Toggle } from "./Pages";
import { Setting, Settings } from "./Pane";
import s from "./setting-groups.module.css";

export type SettingGroup = { key: string; title: string; items: Array<{ key: string; name: string }>; find?: string };

/** What a group shows now, on its value line. */
function groupSays(g: SettingGroup, off: readonly string[]): string {
  const hidden = g.items.filter((i) => off.includes(i.key));
  if (hidden.length === 0) return g.items.length === 1 ? g.items[0].name : g.items.length === 2 ? "Both on" : `All ${g.items.length} on`;
  if (hidden.length === g.items.length) return "Off";
  return `${hidden.map((i) => i.name).join(", ")} off`;
}

/**
 * Groups of switches, one row per group that unfolds into its own (the founder, 2026-12-17, card #1756: "one large
 * toggle that you can unfold into options"), so one choice covers a kind of thing and each thing can still be picked.
 * A group's switch is on while any of its items is on; off turns them all off, on turns them all on again. A group of
 * one item doesn't unfold. The listener's and the artist's Stores pages both draw their stores' kinds with it.
 */
export function SettingGroups({
  label,
  groups,
  off,
  onChange,
  disabled,
  open: startOpen = [],
}: {
  label: string;
  groups: readonly SettingGroup[];
  /** the items switched off, by key */
  off: readonly string[];
  /** turn these items on or off */
  onChange: (keys: string[], on: boolean) => void;
  disabled?: boolean;
  /** groups unfolded at first, by key */
  open?: readonly string[];
}) {
  const [open, setOpen] = useState<readonly string[]>(startOpen);
  return (
    <Settings label={label}>
      {groups.map((g) => {
        const keys = g.items.map((i) => i.key);
        const anyOn = keys.some((k) => !off.includes(k));
        const unfolds = g.items.length > 1;
        const isOpen = unfolds && open.includes(g.key);
        const groupSwitch = <Toggle on={anyOn} label={g.title} disabled={disabled} onChange={(on) => onChange(keys, on)} />;
        return (
          <Setting
            key={g.key}
            name={g.title}
            find={g.find}
            value={<AsWritten>{groupSays(g, off)}</AsWritten>}
            end={
              unfolds ? (
                <ActionRow form="toolbar" end label={`${g.title}: its own and its switch`}>
                  <Button
                    look="word"
                    give="word"
                    aria-label={isOpen ? `Fold ${g.title}` : `Unfold ${g.title}`}
                    aria-expanded={isOpen}
                    icon={<Glyph name={isOpen ? "chevronUp" : "chevronDown"} size={ICON.small} />}
                    onClick={() => setOpen((o) => (isOpen ? o.filter((k) => k !== g.key) : [...o, g.key]))}
                  />
                  {groupSwitch}
                </ActionRow>
              ) : (
                groupSwitch
              )
            }
          >
            {isOpen ? (
              <div className={s.groupItems}>
                <Settings label={`${g.title}, one by one`}>
                  {g.items.map((i) => (
                    <Setting
                      key={i.key}
                      name={<AsWritten>{i.name}</AsWritten>}
                      end={<Toggle on={!off.includes(i.key)} label={`Show ${i.name}`} disabled={disabled} onChange={(on) => onChange([i.key], on)} />}
                    />
                  ))}
                </Settings>
              </div>
            ) : null}
          </Setting>
        );
      })}
    </Settings>
  );
}
