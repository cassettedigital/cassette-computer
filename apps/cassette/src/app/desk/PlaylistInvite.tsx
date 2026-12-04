/**
 * An empty playlist in the window (design wave 5 stop 3; the founder 11-26: "a brief, simple tutorial on how to add to
 * playlists (right click, drag and drop - simple wireframe tutorial type of thing)", and of the loop 11-27: "looking
 * really great"): Empty's Invite for a thing people already want. The two ways that really work in the window, each a
 * drawing that shows it (the computer's own right-click menu, wave 4; dragging by pointer events, drag.tsx), its words
 * under it, and one key to the albums. The whole block still takes music dropped on it, as its row in the sidebar does.
 *
 * The drawings move by CSS alone (playlist-invite.module.css): every moving piece is a keyframe on one turn of the
 * `tutorial` motion (8s), its travel on the window's slow curve, and what appears does so at once, never a fade. With
 * motion off every duration is 0 and each piece rests at its style: the still drawing, each at its telling moment.
 * The aims are stop 0e's: every pointer tip sits inside what it chooses, and the tag is centred on its row.
 */
import { Button, Glyph, ICON } from "@discovery/cassette-kit";
import { deskAlbums } from "./types";
import p from "./playlist-invite.module.css";

const ARROW = "M0 0 L0 17 L4.5 13 L7.5 20 L10.5 18.6 L7.6 12 L13 12 Z";
const GRAB =
  "M-6 -2 q0 -5 3 -5 q3 0 3 4 v-6 q0 -3 3 -3 q3 0 3 3 v6 v-4 q0 -3 3 -3 q3 0 3 3 v5 q0 -2 2.5 -2 q2.5 0 2.5 3 v8 q0 9 -9 9 h-3 q-6 0 -10 -7 z";
/** The drawings' words, in the drawing's own units (they scale with it). */
const WORDS = { fontSize: 11 } as const;

const on = (...names: string[]) => names.map((n) => p[n]).join(" ");
/** The playlist's own name, as the drawing's small rows can hold it: ten letters, then an ellipsis. */
const held = (name: string) => (name.length > 10 ? `${name.slice(0, 9).trimEnd()}…` : name);

/** Right-click a song: the computer's own menu, then Add to playlist, then Road trip; the song is on it. */
function RightClick({ name }: { name: string }) {
  const chip = Math.max(78, Math.round(18 + 6.2 * (name.length + 3)));
  return (
    <svg viewBox="0 0 360 214" className={p.wire} role="img" aria-label={`Right-click a song, choose Add to playlist, then ${name}`}>
      {[0, 1, 2, 3].map((i) => {
        const y = 22 + i * 42;
        return (
          <g key={i}>
            {i === 1 && <rect x="10" y={y - 7} width="340" height="38" rx="6" className={on("rowLit", "a", "rcLit")} />}
            <rect x="20" y={y} width="24" height="24" rx="3" className={p.art} />
            <rect x="54" y={y + 5} width={[120, 96, 132, 104][i]} height="5" rx="2.5" className={p.ink} />
            <rect x="54" y={y + 15} width={[70, 84, 60, 76][i]} height="4" rx="2" className={p.faint} />
            <rect x="312" y={y + 10} width="26" height="4" rx="2" className={p.faint} />
          </g>
        );
      })}
      <g className={on("a", "rcMenu")}>
        <rect x="132" y="80" width="134" height="104" rx="7" className={p.menu} />
        {["Play", "Play next", "Add to queue"].map((w, i) => (
          <text key={w} x="146" y={100 + i * 20} className={p.text} {...WORDS}>
            {w}
          </text>
        ))}
        <line x1="140" x2="258" y1="152" y2="152" className={p.sep} />
        <rect x="137" y="157" width="124" height="20" rx="4" className={on("pick", "a", "rcAdd")} />
        <text x="146" y="171" className={on("text", "a", "rcAddOff")} {...WORDS}>
          Add to playlist
        </text>
        <text x="248" y="171" className={on("text", "a", "rcAddOff")} {...WORDS}>
          ›
        </text>
        <text x="146" y="171" className={on("textOn", "a", "rcAdd")} {...WORDS}>
          Add to playlist
        </text>
        <text x="248" y="171" className={on("textOn", "a", "rcAdd")} {...WORDS}>
          ›
        </text>
        <g className={on("a", "rcAdd")}>
          <rect x="262" y="140" width="92" height="64" rx="7" className={p.menu} />
          <text x="274" y="160" className={p.text} {...WORDS}>
            New playlist
          </text>
          <line x1="270" x2="346" y1="170" y2="170" className={p.sep} />
          <rect x="267" y="175" width="82" height="20" rx="4" className={on("pick", "a", "rcRoad")} />
          <text x="274" y="189" className={on("text", "a", "rcRoadOff")} {...WORDS}>
            {name}
          </text>
          <text x="274" y="189" className={on("textOn", "a", "rcRoad")} {...WORDS}>
            {name}
          </text>
        </g>
      </g>
      <g className={on("a", "rcChip")}>
        {/* centred on its row (57 to 95), as wide as its words */}
        <rect x={265 - chip / 2} y="65" width={chip} height="22" rx="11" className={p.chip} />
        <text x="265" y="80" textAnchor="middle" className={p.chipText} {...WORDS}>
          On {name}
        </text>
      </g>
      <g className={on("a", "rcPointer")}>
        <g className={on("pointer", "a", "rcCursor")}>
          <path d={ARROW} />
        </g>
      </g>
    </svg>
  );
}

/** Drag an album onto the playlist in the sidebar; the playlist takes it. */
function Drag({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 360 214" className={p.wire} role="img" aria-label={`Drag an album onto ${name} in the sidebar`}>
      <rect x="0" y="0" width="112" height="214" className={p.side} />
      {[0, 1, 2].map((i) => (
        <rect key={i} x="16" y={22 + i * 24} width={[48, 42, 40][i]} height="5" rx="2.5" className={p.faint} />
      ))}
      <text x="16" y="112" className={p.kicker} fontSize={8} letterSpacing="0.1em">
        PLAYLISTS
      </text>
      <rect x="18" y="132" width="46" height="5" rx="2.5" className={p.faint} />
      <rect x="10" y="160" width="94" height="28" rx="5" className={on("target", "a", "drOver")} />
      <rect x="10" y="160" width="94" height="28" rx="5" className={on("rowLit", "a", "drLand")} />
      <text x="20" y="178" className={p.text} {...WORDS}>
        {name}
      </text>
      <text x="92" y="178" textAnchor="end" className={on("text", "a", "drLand")} {...WORDS}>
        10
      </text>
      {[0, 1, 2].map((i) => {
        const x = 136 + i * 74;
        return (
          <g key={i}>
            {i === 1 ? (
              <>
                <rect x={x} y="30" width="62" height="62" rx="3" className={on("art", "a", "drDragOff")} />
                <rect x={x} y="30" width="62" height="62" rx="3" className={on("ghost", "a", "drDrag")} />
              </>
            ) : (
              <rect x={x} y="30" width="62" height="62" rx="3" className={p.art} />
            )}
            <rect x={x} y="100" width={[50, 44, 54][i]} height="5" rx="2.5" className={p.ink} />
            <rect x={x} y="110" width={[34, 40, 30][i]} height="4" rx="2" className={p.faint} />
          </g>
        );
      })}
      <g className={on("a", "drPointer")}>
        <g className={on("a", "drCursor")}>
          <g transform="translate(14 -30)" className={on("a", "drDrag")}>
            <rect x="0" y="0" width="58" height="22" rx="11" className={p.chip} />
            <text x="29" y="15" textAnchor="middle" className={p.chipText} {...WORDS}>
              Kid A
            </text>
          </g>
          <g className={on("pointer", "a", "drDragOff")}>
            <path d={ARROW} />
          </g>
          <g className={on("pointer", "a", "drDrag")}>
            <path d={GRAB} />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** The empty playlist's invite: the two ways in, their words, one key. `dropping` while music is dragged over it. */
export function PlaylistInvite({ id, name, dropping }: { id: string; name: string; dropping?: boolean }) {
  return (
    // takes music dragged onto it, as its row in the sidebar does (drag.tsx)
    <section className={p.block} aria-label="Add songs" data-drop-playlist={id} data-drop={dropping || undefined}>
      <ol className={p.ways}>
        <li className={p.way}>
          <span className={p.pic}>
            <RightClick name={held(name)} />
          </span>
          <span className={p.words}>
            <b>Right-click</b> a song or an album, then choose Add to playlist.
          </span>
        </li>
        <li className={p.way}>
          <span className={p.pic}>
            <Drag name={held(name)} />
          </span>
          <span className={p.words}>
            <b>Drag</b> songs or an album here, or onto the playlist in the sidebar.
          </span>
        </li>
      </ol>
      <div className={p.key}>
        <Button look="fill" href={deskAlbums} icon={<Glyph name="album" size={ICON.small} />}>
          Open your albums
        </Button>
      </div>
    </section>
  );
}
