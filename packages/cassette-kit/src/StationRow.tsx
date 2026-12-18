"use client";

/**
 * StationRow, RadioStationCell: 56pt mark, name (orange while on air), kicker, two lines of description, the play disc
 * or the waveform; and its waiting form, StationRowWaiting.
 *
 * Its rules are its own sheet's (station.module.css), so a page waits only for the parts it draws (board #1479).
 */

import type { MouseEvent, ReactNode } from "react";
import { Bone } from "./Bone";
import { Glyph, ICON } from "./Glyph";
import { useKitLink } from "./KitProvider";
import { WithNames } from "./AsWritten";
import { Disc, type TilePlay } from "./Disc";
import s from "./station.module.css";

// a waiting station's name widths, so the rows read as a list of stations and not a ruled pad
const STATION_NAMES = [46, 38, 54, 42, 50, 35, 47, 40];

/**
 * A station row in its waiting form (round skeletons): the row's own box, its mark, name, kicker and line as bones in
 * their own slots, so a dial of them stands where its stations will.
 */
export function StationRowWaiting({ n = 0 }: { n?: number }) {
  return (
    <li className={s.station}>
      <span className={s.stBody}>
        <span className={s.stMark}>
          <Bone shape="cover" />
        </span>
        <span className={s.stText}>
          <span className={s.stName}>
            <Bone shape="text" w={`${STATION_NAMES[n % STATION_NAMES.length]}%`} />
          </span>
          <span className={s.stKicker}>
            <Bone shape="text" w="30%" />
          </span>
          <span className={s.stDesc}>
            <Bone shape="text" w="78%" />
          </span>
        </span>
      </span>
      <span className={s.stEnd} />
    </li>
  );
}

export function StationRow({
  mark,
  name,
  kicker,
  description,
  href,
  selected,
  onSelect,
  onOpen,
  onContextMenu,
  onAir,
  live,
  play,
}: {
  /** The station's mark, or null for its initials on the raised fill. */
  mark: ReactNode | null;
  name: string;
  kicker: string;
  description?: string;
  href?: string;
  /** Desktop: the row is looked into somewhere else (lit while it is), and opened on a double click. */
  selected?: boolean;
  onSelect?: (e: MouseEvent) => void;
  onOpen?: () => void;
  /** Desktop: the station's menu (a right click anywhere on the row). */
  onContextMenu?: (e: MouseEvent) => void;
  /** This station is tuned in (live = sound is coming). */
  onAir?: boolean;
  live?: boolean;
  play: TilePlay;
}) {
  const Link = useKitLink();
  const initials = name
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const body = (
    <>
      <span className={s.stMark} data-station-glass="">{mark ?? <span className={s.stInitials}>{initials}</span>}</span>
      <span className={s.stText}>
        <span className={s.stName}>{name}</span>
        <span className={s.stKicker}><WithNames text={kicker} /></span>
        {description && <span className={s.stDesc}>{description}</span>}
      </span>
    </>
  );
  return (
    <li className={s.station} data-on={onAir || undefined} data-selected={selected || undefined} onContextMenu={onContextMenu}>
      {href ? (
        <Link href={href} className={s.stBody}>
          {body}
        </Link>
      ) : onSelect ? (
        <button type="button" className={s.stBody} onClick={onSelect} onDoubleClick={onOpen}>
          {body}
        </button>
      ) : (
        <span className={s.stBody}>{body}</span>
      )}
      <span className={s.stEnd}>{onAir && live ? <span className={s.stWave}><Glyph name="waveform" size={ICON.row} /></span> : <Disc {...play} />}</span>
    </li>
  );
}
