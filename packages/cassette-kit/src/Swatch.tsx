"use client";

/**
 * Swatch: a colour as itself, a dot of it ringed so a pale one still shows on the paper (a fabric, an ink, a
 * picture's own colour). FontSample: a typeface as itself, its name or "Aa" drawn in it (a menu of fonts, an editor's
 * words in its tray). ColourMenu: pick a colour from a key that shows the colour now, in the kit's Menu: the thing's
 * own colour first ("Original"), the colours already used nearby ("In this set"), the list, and last the device's own
 * colour picker ("Any colour…"). The colours are the things' own, data for the swatch (--swatch), never the page's
 * ink. Its own file and sheet, so only an editor that picks colours carries them (the merch maker; the social slide
 * editor can take them).
 */

import { useRef, type CSSProperties, type ReactNode } from "react";
import type { Give } from "./Button";
import { Menu, MenuHead, MenuItem, MenuLine, MenuRadio } from "./Menu";
import sw from "./swatch.module.css";

/** a colour by its name, as a person says it, and its value */
export type Colour = [name: string, hex: string];

export function Swatch({ colour, size = "row" }: { colour: string; size?: "row" | "key" | "dot" }) {
  return <span className={sw.swatch} data-size={size} style={{ "--swatch": colour } as CSSProperties} aria-hidden="true" />;
}

export function FontSample({ family, size = "row", children }: { family?: string; size?: "row" | "tile" | "small"; children: ReactNode }) {
  return (
    <span className={sw.face} data-size={size} style={family ? ({ "--face": `"${family}"` } as CSSProperties) : undefined}>
      {children}
    </span>
  );
}

export function ColourMenu({
  value,
  onPick,
  label,
  word,
  keep,
  used = [],
  colours,
  any = true,
  align = "start",
  give,
}: {
  value: string;
  onPick: (hex: string) => void;
  /** the menu's spoken name: what the colour is of ("Fabric: Cream", "Change the black") */
  label: string;
  /** a word beside the swatch on the key ("Colour") */
  word?: string;
  /** the thing's own colour, offered first as "Original" */
  keep?: string;
  /** the colours already used nearby, leading the list as "In this set" */
  used?: Colour[];
  colours: Colour[];
  /** the device's own colour picker, last */
  any?: boolean;
  align?: "start" | "end";
  give?: Give;
}) {
  const pick = useRef<HTMLInputElement>(null);
  const near = used.filter(([, h]) => h !== keep);
  const rest = colours.filter(([, h]) => h !== keep && !near.some(([, n]) => n === h));
  const row = ([name, hex]: Colour) => (
    <MenuRadio key={`${name}${hex}`} checked={value === hex} onPick={() => onPick(hex)}>
      <span className={sw.row}>
        <Swatch colour={hex} />
        {name}
      </span>
    </MenuRadio>
  );
  return (
    <>
      <Menu
        trigger="button"
        align={align}
        label={label}
        give={give}
        title={
          <span className={sw.lead}>
            <Swatch colour={value} size="key" />
            {word}
          </span>
        }
      >
        {keep ? row(["Original", keep]) : null}
        {near.length > 0 && (
          <>
            <MenuHead>In this set</MenuHead>
            {near.map(row)}
            <MenuLine />
            <MenuHead>More</MenuHead>
          </>
        )}
        {rest.map(row)}
        {any ? (
          <>
            <MenuLine />
            <MenuItem onPick={() => pick.current?.click()}>Any colour&hellip;</MenuItem>
          </>
        ) : null}
      </Menu>
      {any && <input ref={pick} className={sw.any} type="color" value={value} onChange={(e) => onPick(e.target.value)} tabIndex={-1} aria-hidden="true" />}
    </>
  );
}
