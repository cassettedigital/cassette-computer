"use client";

/**
 * CanvasStage: an editor's working canvas (the merch maker's shirt): its drawing (a <canvas>, the editor's own) on a
 * soft panel, drawn at its own size and scaled to fit its column, or looked at closer and scrolled round (`zoom`), and
 * over it the marks the editor draws as you work, each placed in the drawing's own pixels:
 *   PickFrame     the picked thing's frame, turned with it: a stalk and a disc on top to turn it, a disc at its corner
 *                 to size it, and while either is held the figure it's at (`readout`), lit when it snaps
 *   CropFrame     a picture being cropped: the whole of it, faint, and the window that's kept, its four edges and four
 *                 corners to pull
 *   CanvasOutline what the pointer is over (`hover`), or each thing of a picked group (`member`)
 *   Marquee       the box dragged over empty canvas to pick what it touches
 *   Guide         a line the moving thing snaps to, down (`x`) or across (`y`)
 *   CanvasTag     a few words about the thing at a place on the canvas, in a tone (where it runs: on, into a seam, cut)
 *   CanvasGhost   the thing about to be planted, under the pointer
 *   CanvasWords   words typed in place, in their own face, size, ink and turn
 * The marks keep their size as the drawing is zoomed. `cover` lays a picture over the whole stage in place of it (the
 * maker's worn look, Printful's photo). The drawing's colours are the editor's data; every mark is drawn in the kit's
 * roles. Its own file and sheet, so only an editor carries it.
 */

import type { CSSProperties, DragEvent, PointerEvent, ReactNode, Ref } from "react";
import c from "./canvas.module.css";

type Place = { x: number; y: number; w: number; h: number; turn?: number };
const at = ({ x, y, w, h, turn = 0 }: Place) => ({ "--x": `${x}px`, "--y": `${y}px`, "--w": `${w}px`, "--h": `${h}px`, "--turn": `${turn}deg` }) as CSSProperties;

export function CanvasStage({
  w,
  h,
  zoom = 1,
  fit = 1,
  width,
  cursor,
  hidden,
  cover,
  coverGround,
  label,
  holdRef,
  stageRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
  onDoubleClick,
  onDragOver,
  onDrop,
  children,
}: {
  /** the drawing's own size, in its pixels */
  w: number;
  h: number;
  /** how much bigger than its own size the drawing shows (fitted to its column, times how close it's looked at) */
  zoom?: number;
  /** how much bigger it shows fitted to its column: the stage's height; past it, the stage scrolls */
  fit?: number;
  /** the stage's own width, in px, when it isn't its column's (a small picture of the drawing) */
  width?: number;
  /** what a press on the canvas does: plant (copy), move a thing (move), slide a crop's picture (grab) */
  cursor?: "copy" | "move" | "grab";
  /** drawn but not seen (the cover is showing) */
  hidden?: boolean;
  /** a picture laid over the whole stage in its place */
  cover?: ReactNode;
  /** the colour round the cover's picture (the editor's data: a photo's own white) */
  coverGround?: string;
  /** with no editing, a spoken name for the stage as a picture */
  label?: string;
  holdRef?: Ref<HTMLDivElement>;
  stageRef?: Ref<HTMLDivElement>;
  onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerLeave?: (e: PointerEvent<HTMLDivElement>) => void;
  onDoubleClick?: (e: { clientX: number; clientY: number }) => void;
  onDragOver?: (e: DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: DragEvent<HTMLDivElement>) => void;
  /** the drawing (a <canvas>) first, then its marks */
  children: ReactNode;
}) {
  const own = { "--w": `${w}px`, "--h": `${h}px`, "--z": zoom, "--hold-h": `${h * fit}px`, ...(width ? { "--hold-w": `${width}px` } : {}) } as CSSProperties;
  return (
    <div ref={holdRef} className={c.hold} data-scroll={zoom > fit + 0.001 || undefined} style={own} role={label ? "img" : undefined} aria-label={label}>
      <div
        ref={stageRef}
        className={c.stage}
        data-cursor={cursor}
        data-hidden={hidden || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        onDoubleClick={onDoubleClick}
        onDragOver={onDragOver}
        onDrop={onDrop}
      >
        {children}
      </div>
      {cover && (
        <div className={c.cover} style={coverGround ? ({ "--cover-ground": coverGround } as CSSProperties) : undefined}>
          {cover}
        </div>
      )}
    </div>
  );
}

export function PickFrame({
  many,
  readout,
  snap,
  onTurn,
  onSize,
  ...place
}: Place & {
  /** a group or several things: the frame stands further off */
  many?: boolean;
  /** the figure while turning or sizing */
  readout?: ReactNode;
  /** the turn has snapped to a round angle */
  snap?: boolean;
  onTurn: (e: PointerEvent<HTMLDivElement>) => void;
  onSize: (e: PointerEvent<HTMLDivElement>) => void;
}) {
  return (
    <div className={c.frame} data-many={many || undefined} style={at(place)}>
      <div className={c.stalk} />
      <div className={c.turn} onPointerDown={onTurn} title="Turn it" />
      <div className={c.size} onPointerDown={onSize} title="Size it" />
      {readout && (
        <div className={c.readout} data-snap={snap || undefined}>
          {readout}
        </div>
      )}
    </div>
  );
}

const EDGES = ["n", "s", "e", "w", "nw", "ne", "sw", "se"] as const;
export type CropEdge = (typeof EDGES)[number];

export function CropFrame({ whole, onEdge, ...place }: Place & { whole: Place; onEdge: (edge: CropEdge, e: PointerEvent<HTMLDivElement>) => void }) {
  return (
    <>
      <div className={c.outline} data-look="whole" style={at(whole)} />
      <div className={c.crop} style={at(place)}>
        {EDGES.map((edge) => (
          <div key={edge} className={c.edge} data-edge={edge} title="Pull to crop" onPointerDown={(e) => onEdge(edge, e)} />
        ))}
      </div>
    </>
  );
}

export function CanvasOutline({ look, ...place }: Place & { look: "hover" | "member" }) {
  return <div className={c.outline} data-look={look} style={at(place)} />;
}

/** from its top left corner */
export function Marquee(place: Omit<Place, "turn">) {
  return <div className={c.marquee} style={at(place)} />;
}

export function Guide({ along, at: where, length }: { along: "x" | "y"; at: number; length: number }) {
  return <div className={c.guide} data-along={along} style={{ "--at": `${where}px`, "--length": `${length}px` } as CSSProperties} />;
}

export function CanvasTag({ x, y, tone, children }: { x: number; y: number; tone: "joins" | "seam" | "cut"; children: ReactNode }) {
  return (
    <div className={c.tag} data-tone={tone} style={{ "--x": `${x}px`, "--y": `${y}px` } as CSSProperties}>
      {children}
    </div>
  );
}

export function CanvasGhost({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div className={c.ghost} style={{ "--x": `${x}px`, "--y": `${y}px` } as CSSProperties}>
      {children}
    </div>
  );
}

export function CanvasWords({
  x,
  y,
  turn = 0,
  face,
  size,
  ink,
  width,
  value,
  label,
  onChange,
  onDone,
}: {
  x: number;
  y: number;
  turn?: number;
  /** the words' own typeface */
  face: string;
  /** their letters' size, in the drawing's pixels */
  size: number;
  /** their own ink */
  ink: string;
  width: number;
  value: string;
  label: string;
  onChange: (text: string) => void;
  onDone: () => void;
}) {
  const own = { "--x": `${x}px`, "--y": `${y}px`, "--turn": `${turn}deg`, "--face": `"${face}"`, "--size": `${size}px`, "--ink": ink, "--words-w": `${width}px` } as CSSProperties;
  return (
    <input
      className={c.words}
      style={own}
      autoFocus
      value={value}
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          onDone();
        }
      }}
      onBlur={onDone}
    />
  );
}
