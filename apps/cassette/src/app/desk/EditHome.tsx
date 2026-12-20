"use client";

/**
 * Edit Home: Home's rows in one sheet over Home, put in order by their grips and shown or hidden by their switches (the
 * founder, 2026-12-19, "A, the sheet": "right clicking on 'home' and/or doing some kind of 3 dot or settings menu or
 * something at the top of home ... just doing an apple style 'grab and drag' or 'hide this section' style UI would be
 * nice and clean"). It opens from the rail's Home, right-clicked, from the bare ••• at the top of Home, and from Edit
 * Home… in any of Home's row menus. It is the one place Home's choices are kept: Account's Home view folded into it (the
 * founder, 2026-12-19, "Drop it": two places for one job). Home's rows first, each with its switch, then its grip,
 * dragged or moved with the arrow keys (the kit's SettingsMove). Every key keeps its seat in every row: a row that
 * can't hide has its switch disabled where it sits, a row that holds its place an empty grip seat (E-eyeline). Lately
 * can't move or hide, your playlists can't hide, Radio stays last (the composer's locks, lib/home/prefs.ts). Then made
 * for you's switch, then what you've asked to see less of, each with its Remove. Every change is kept as it is made
 * (Home's choices, in the cloud), and Home under the sheet follows at once; Done closes it.
 * One sheet in the window (DeskShell mounts it); anything opens it with openEditHome().
 */
import { useSyncExternalStore } from "react";
import { ActionRow, AsWritten, Button, Dialog, Glyph, ICON, Toggle } from "@discovery/cassette-kit";
import type { HomeRow } from "@/lib/home/types";
import { SettingsMove } from "@discovery/cassette-kit/settings-move";
import { Setting } from "@/app/settings/_parts/parts";
import { useDesk } from "./DeskShell";
import d from "./desk.module.css";
import { useHome } from "./home";
import { LAST_ID, LATELY_IDS, canHide, place, rowName, rowsToList, unitsOf, withHidden, withoutLess } from "./home-prefs";
import { useHomePrefs } from "./use-home-prefs";

const nameOf = (row: Pick<HomeRow, "id" | "shout" | "answer">) => rowName(row.id, row);

/** Home's rows in the person's order, each with its switch and its grip. */
function HomeRows() {
  const home = useHome();
  const { prefs, change } = useHomePrefs();
  // every row in the person's order, the hidden ones too (shown with their switch off)
  const all = home ? rowsToList(home.rows, prefs) : [];
  const units = unitsOf(all);
  const hidden = new Set(prefs.hidden);
  if (!units.length) return null;
  return (
    <SettingsMove label="Home's rows" onMove={(id, before) => change((p) => ({ ...p, order: place(all, id, before) }))}>
      {units.map(([row]) => {
        const lately = (LATELY_IDS as readonly string[]).includes(row.id);
        const name = lately ? "Lately" : nameOf(row);
        return (
          <Setting
            key={row.id}
            row={row.id}
            fixed={lately || row.id === LAST_ID}
            name={name}
            end={<Toggle on={!hidden.has(row.id)} label={`Show ${name} on Home`} disabled={!canHide(row.id)} onChange={(on) => change((p) => withHidden(p, row.id, !on))} />}
          />
        );
      })}
    </SettingsMove>
  );
}

/** Everything Home's menus choose: its rows, made for you, and the way back from Less like this. Three lists a gap apart,
 *  no headings under the sheet's own (each row says what it is); every key in one column with the rows' switches. */
function HomeChoices() {
  const home = useHome();
  const { shelf } = useDesk();
  const { prefs, change } = useHomePrefs();
  const less = prefs.less;

  return (
    <div className={d.editHome}>
      {home && home.rows.length > 0 && <HomeRows />}
      <SettingsMove label="Made for you">
        <Setting name="Playlists made for you" end={<Toggle on={prefs.madeForYou} label="Show the playlists made for you" onChange={(on) => change((p) => ({ ...p, madeForYou: on }))} />} />
      </SettingsMove>
      {less.length > 0 && (
        <SettingsMove label="Less like this">
          {less.map((x) => {
            const a = x.kind === "record" ? shelf.find((r) => r.key === x.key) : null;
            return (
              <Setting
                key={`${x.kind}:${x.key}`}
                name={<AsWritten>{a ? a.title : x.key}</AsWritten>}
                value={a ? <>Less like this · <AsWritten>{a.artist}</AsWritten></> : "Less like this"}
                end={
                  <Button look="word" give="word" icon={<Glyph name="close" size={ICON.small} />} onClick={() => change((p) => withoutLess(p, x))}>
                    Remove
                  </Button>
                }
              />
            );
          })}
        </SettingsMove>
      )}
    </div>
  );
}

let open = false;
const heard = new Set<() => void>();
const set = (to: boolean) => {
  open = to;
  heard.forEach((f) => f());
};

/** Open Edit Home over whatever page is showing. */
export const openEditHome = () => set(true);

/** Edit Home's line in a menu (the rail's Home, the ••• at Home's top, a row's name). */
export const EDIT_HOME_LINE = { label: "Edit Home…", onSelect: openEditHome };

export function EditHomeSheet() {
  const shown = useSyncExternalStore(
    (f) => {
      heard.add(f);
      return () => void heard.delete(f);
    },
    () => open,
    () => false,
  );
  const close = () => set(false);
  return (
    <Dialog open={shown} onClose={close} title="Edit Home" width={520}>
      <HomeChoices />
      <ActionRow end>
        <Button look="fill" give="keep" onClick={close}>
          Done
        </Button>
      </ActionRow>
    </Dialog>
  );
}
