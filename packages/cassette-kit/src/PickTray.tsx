"use client";

/**
 * PickTray: a tray of things to pick and place on an editor's canvas (the merch maker's: the set's files, and its words
 * and shapes). Pick one and it is lit, armed to plant; a tray of files also takes files dropped on it and adds many at
 * once from its Add files key (the device's own file picker), so nothing is stamped on one by one. PickTile: one thing
 * in it, its face over its name (a file) or its face alone (a word or a shape, its name spoken and shown when pointed
 * at); `mark` says a little more (in how many of a set's products it's used); `lit` rings every tile while the tray
 * is the place to pick a replacement from. useFilePick: the device's file picker from any key or menu row ("Use a
 * bigger file"). Their own file and sheet, so only an editor carries them.
 */

import { useRef, useState, type CSSProperties, type DragEvent, type ReactElement, type ReactNode } from "react";
import { Button } from "./Button";
import { Glyph, ICON } from "./Glyph";
import t from "./picktray.module.css";

export function useFilePick({ accept, multiple, onFiles }: { accept: string; multiple?: boolean; onFiles: (files: File[]) => void }): { open: () => void; input: ReactElement } {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      className={t.hidden}
      type="file"
      accept={accept}
      multiple={multiple}
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length) onFiles(files);
      }}
    />
  );
  return { open: () => ref.current?.click(), input };
}

export function PickTray({
  label,
  size = "file",
  onFiles,
  accept = "image/png,image/jpeg,image/svg+xml",
  tip,
  children,
}: {
  label: string;
  /** "file": a file's face over its name; "small": a face alone, seven to a line */
  size?: "file" | "small";
  /** files dropped on the tray or picked from its Add files key */
  onFiles?: (files: File[]) => void;
  accept?: string;
  /** a Tip beside Add files: what kinds of file it takes */
  tip?: ReactNode;
  children: ReactNode;
}) {
  const [dropping, setDropping] = useState(false);
  const pick = useFilePick({ accept, multiple: true, onFiles: onFiles ?? (() => {}) });
  const drop = onFiles
    ? {
        onDragOver: (e: DragEvent) => {
          e.preventDefault();
          setDropping(true);
        },
        onDragLeave: () => setDropping(false),
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          setDropping(false);
          onFiles(Array.from(e.dataTransfer.files));
        },
      }
    : {};
  return (
    <div className={t.tray}>
      <div className={t.tiles} data-size={size} data-drop={dropping || undefined} role="group" aria-label={label} {...drop}>
        {children}
      </div>
      {onFiles && (
        <div className={t.add}>
          <Button look="line" icon={<Glyph name="upload" size={ICON.small} />} onClick={pick.open}>
            Add files
          </Button>
          {tip}
          {pick.input}
        </div>
      )}
    </div>
  );
}

export function PickTile({
  name,
  pressed,
  lit,
  mark,
  ground,
  size = "file",
  onPick,
  children,
}: {
  name: string;
  /** picked: armed to plant */
  pressed: boolean;
  /** the tray is where a replacement is picked from */
  lit?: boolean;
  /** a little more, under the name ("In 2") */
  mark?: ReactNode;
  /** the colour a file's picture shows on (its own white) */
  ground?: string;
  size?: "file" | "small";
  onPick: () => void;
  /** the thing's face: its picture, shape or words */
  children: ReactNode;
}) {
  const small = size === "small";
  return (
    <button
      type="button"
      className={t.tile}
      data-size={size}
      aria-pressed={pressed}
      data-lit={lit || undefined}
      aria-label={small ? name : undefined}
      title={small ? name : undefined}
      onClick={onPick}
    >
      <span className={t.face} data-ground={ground ? "" : undefined} style={ground ? ({ "--ground": ground } as CSSProperties) : undefined}>
        {children}
      </span>
      {!small && <span className={t.name}>{name}</span>}
      {!small && mark && <span className={t.mark}>{mark}</span>}
    </button>
  );
}
