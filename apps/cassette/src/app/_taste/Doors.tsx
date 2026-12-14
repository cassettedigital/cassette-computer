/**
 * Doors: a list of places to go, each a name in the display face over one line about it, no boxes and no
 * rules between them. One column on a phone, two from 760, three from 1100 (or at most `max`; 1 keeps a
 * short list, such as an article's related reading, in one column). The line is
 * in the label type for a run of names (a genre's styles), or in the caption type for a sentence (what a
 * document covers). Promoted from the genre index.
 */

import Link from "next/link";
import { Bone } from "@discovery/cassette-kit";
import d from "./doors.module.css";

export type Door = { href: string; name: string; line?: string };

// a waiting door's name and line widths, so the doors read as places and not a ruled pad
const NAMES = ["7em", "5.5em", "8em"];
const LINES = ["12em", "9em", "14em"];

/**
 * `waiting`: the doors' waiting form (inside the kit's Waiting): this many of the list's own doors, each name and line a
 * bone in its own type, so the places arrive where their doors stood (round skeletons).
 */
export function Doors({ doors = [], max = 3, line = "label", waiting }: { doors?: Door[]; max?: 1 | 2 | 3; line?: "label" | "caption"; waiting?: number }) {
  if (waiting) {
    return (
      <ul className={d.doors} data-max={max}>
        {Array.from({ length: waiting }, (_, i) => (
          <li key={i}>
            <span className={d.door}>
              <span className={d.name}>
                <Bone shape="text" w={NAMES[i % NAMES.length]} />
              </span>
              <span className={line === "caption" ? d.caption : d.label}>
                <Bone shape="text" w={LINES[i % LINES.length]} />
              </span>
            </span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={d.doors} data-max={max}>
      {doors.map((door) => (
        <li key={door.href}>
          <Link className={d.door} href={door.href}>
            <span className={d.name}>{door.name}</span>
            {door.line ? <span className={line === "caption" ? d.caption : d.label}>{door.line}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
