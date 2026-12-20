/**
 * The one icon part (design wave 4: the website's Icon and the kit's TransportGlyph fold in): every glyph on the
 * website, in the account panes and in the Mac and Windows windows, by name, one drawing per name, all on a 24 grid at
 * a 2px stroke.
 *
 * - The house's own drawings, made for the website (P14): the arrow and out, the masthead's places and menu (compass,
 *   radio, book, signpost, how, devices, leave), check, plus, close, search, the chevron, list, share, help, the eye and
 *   the rest. Radio is the transistor on every surface (D18; the founder, 2026-11-22: "I like the assymetrical radio
 *   more"); the two-reel boombox is retired.
 * - The transport (play, pause, stop, next, previous): the kit's own filled, rounded shapes (SF Symbols on the
 *   iPhone, which may not ship anywhere else).
 * - Everything else is Lucide, the drawings the iPhone app ships as its cassette-lucide-* assets
 *   (AmperfyKit/CassetteIcons.swift), plus the kit's house without its door and Eject.
 *
 * `size` is the box the glyph is drawn in, in pixels, the same for every drawing (the kit's Lucide box used to be 1.2x
 * a nominal size, as the iPhone's is; its callers' numbers were turned into boxes, so nothing changed size). The four
 * sizes by job are ICON's, as boxes. Illustrations (the PSA's wireframes, the device drawings) are pictures, not
 * glyphs, and keep their own drawing.
 */
import {
  Airplay,
  AudioLines,
  Check,
  ChevronRight,
  CircleHelp,
  Compass,
  Ellipsis,
  Laptop,
  Library,
  List,
  ListMusic,
  Maximize2,
  Mic,
  Minimize2,
  Monitor,
  Music,
  PanelLeft,
  Plus,
  Repeat,
  Repeat1,
  ImagePlus,
  Infinity as InfinityIcon,
  Search,
  Shuffle,
  Smartphone,
  Usb,
  Volume,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
  Pencil,
  createLucideIcon,
  Disc,
  Disc3,
  CassetteTape,
  Sparkle,
} from "lucide-react";
import type { ReactNode } from "react";
import { PLAY } from "./play.generated";

export type Concept =
  // the format marks (the kit's Marks; Buy's store rows, the founder 2026-12-18): a record's format at a glance, and a copy
  // that is special (an exclusive, signed or limited copy). The CD is the house's own jewel case, below.
  | "vinyl"
  | "cassette"
  | "special"
  | "home"
  | "library"
  | "album"
  | "artist"
  | "song"
  | "playlist"
  | "radio"
  | "discover"
  | "search"
  | "plus"
  | "more"
  | "list"
  | "shuffle"
  | "repeat"
  | "repeatOne"
  | "keepPlaying"
  | "volumeLow"
  | "volumeHigh"
  | "volumeMute"
  | "chevronRight"
  | "laptop"
  | "desktop"
  | "iphone"
  | "usb"
  | "airplay"
  | "expand"
  | "collapse"
  | "close"
  | "waveform"
  | "check"
  | "edit"
  | "eject"
  | "help"
  /** a picture to add (the note box's screenshot key, short of room: the founder's "+ image icon", 2026-11-27) */
  | "addImage"
  /** the window's sidebar, shown or put away (the desktop window's header, its key beside back and forward: a sidebar
      icon, never a chevron; the founder, 2026-12-19) */
  | "sidebar";

/* The kit's own, drawn on Lucide's grid and stroke so they sit with the rest (the founder's picks for
   the desk's places, 2026-10-22): the house without its door. Albums is Lucide's plain Disc (a sleeve with its disc peeking out read as a
   coffee mug; a record on a square sleeve was confusing). */
const HomeSimple = createLucideIcon("home-simple", [["path", { d: "M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z", key: "h" }]]);

/* Eject, which Lucide doesn't draw: the triangle over its bar, on Lucide's grid and stroke (the disc's
   row and page in the desktop app; iTunes kept eject beside a disc) */
const Eject = createLucideIcon("eject", [
  ["path", { d: "M12 5 4.5 14h15z", key: "t" }],
  ["path", { d: "M4.5 18.5h15", key: "b" }],
]);

const LUCIDE: Partial<Record<GlyphName, LucideIcon>> = {
  home: HomeSimple,
  library: Library,
  album: Disc,
  artist: Mic,
  song: Music,
  playlist: ListMusic,
  // the website's own sign for Discover (its masthead's compass), so the place reads the same in both
  discover: Compass,
  more: Ellipsis,
  shuffle: Shuffle,
  repeat: Repeat,
  repeatOne: Repeat1,
  keepPlaying: InfinityIcon,
  volumeLow: Volume,
  volumeHigh: Volume2,
  volumeMute: VolumeX,
  chevronRight: ChevronRight,
  laptop: Laptop,
  desktop: Monitor,
  iphone: Smartphone,
  usb: Usb,
  airplay: Airplay,
  waveform: AudioLines,
  edit: Pencil,
  eject: Eject,
  addImage: ImagePlus,
  sidebar: PanelLeft,
  vinyl: Disc3,
  cassette: CassetteTape,
  special: Sparkle,
};

/** The eye (show and hide): its lids and its pupil, one stroke on the 24 grid. */
const EYE = "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z";

/** The house's own drawings (the website's set, P14), at a 2px stroke on the 24 grid. */
const line = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};
const HOUSE = {
  // a CD in its jewel case (the founder, 2026-12-18: "What if the CD is a jewel case with a CD inside?"): the square case,
  // its hinge down the left, the disc inside, so it never reads as the round record beside it
  cd: (
    <g {...line}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M7 3v18" />
      <circle cx="14" cy="12" r="4.25" />
      <circle cx="14" cy="12" r="0.6" fill="currentColor" />
    </g>
  ),
  arrow: <path d="M5 12h13M13 6.5 18.5 12 13 17.5" {...line} />,
  // other people's words open here (the reading kit's quotes, design wave 5 stop 4): the opening double mark, filled,
  // drawn rather than set as a letter so its size is the quote's own and never a type size off the roles
  quote: <path d="M10.2 5.5C6.4 6.6 3.5 9.7 3.5 14v4.5h6.3v-6.3H6.6c.2-2.6 1.6-4.4 4.2-5.3zM20.5 5.5c-3.8 1.1-6.7 4.2-6.7 8.5v4.5h6.3v-6.3h-3.2c.2-2.6 1.6-4.4 4.2-5.3z" fill="currentColor" />,
  out: <path d="M7 17 17 7M8 7h9v9" {...line} />,
  // undo and redo: the hooked arrow back and on (an editor's or a picker's history)
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" {...line} />,
  redo: <path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" {...line} />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" {...line} />,
  plus: <path d="M12 5v14M5 12h14" {...line} />,
  share: <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8" {...line} />,
  // a list that opens below and closes back up (a "more" under a row)
  chevronDown: <path d="M6 9.5l6 6 6-6" {...line} />,
  chevronUp: <path d="M6 14.5l6-6 6 6" {...line} />,
  // a head in profile, the avatar faces' own shape (skull, brow, nose, chin, neck): a face to make
  profile: <path d="M16.4 6.2 19.6 13.3Q19.9 14.3 18.9 14.3H17.9V18.2Q17.9 19.4 16.7 19.4H14.6V22M7.7 22V15.7A6.6 6.6 0 1 1 16.4 6.2" {...line} />,
  // a picture of your own going up: the arrow rising out of an open tray (share's arrow leaves a closed box)
  upload: <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4" {...line} />,
  close: <path d="M6 6l12 12M18 6 6 18" {...line} />,
  search: (
        <g {...line}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20.5 20.5-4.6-4.6" />
        </g>
      ),
  chevron: <path d="m6 9 6 6 6-6" {...line} />,
  photos: (
        <g {...line}>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M4 15.5l4.5-4.5 4 4 2.5-2.5 5 5" />
        </g>
      ),
  sliders: (
        <g {...line}>
          <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
          <circle cx="15" cy="6" r="2" />
          <circle cx="9" cy="12" r="2" />
          <circle cx="17" cy="18" r="2" />
        </g>
      ),
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" {...line} />,
  code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5" {...line} />,
  idea: (
        <g {...line}>
          <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
          <path d="M9 18h6M10 22h4" />
        </g>
      ),
  circleCheck: (
        <g {...line}>
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
        </g>
      ),
  heart: (
        <path
          d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"
          {...line}
        />
      ),
  bag: (
        <g {...line}>
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
        </g>
      ),
  expand: <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" {...line} />,
  collapse: <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" {...line} />,
  person: (
        <g {...line}>
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="10" r="3.2" />
          <path d="M6.4 18.6c1.4-2.1 3.3-3.2 5.6-3.2s4.2 1.1 5.6 3.2" />
        </g>
      ),
  compass: (
        <g {...line}>
          <circle cx="12" cy="12" r="10" />
          <path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4Z" />
        </g>
      ),
  radio: (
        <g {...line}>
          <rect x="2.5" y="8" width="19" height="13" rx="3" />
          <circle cx="15.5" cy="14.5" r="2.6" />
          <path d="M6.5 13h3.5M6.5 16h3.5M6.5 8l10-5" />
        </g>
      ),
  menu: <path d="M4.5 9h15M4.5 15h15" {...line} />,
  book: (
        <g {...line}>
          <path d="M12 6.5C10 5 7 4.5 3 5v13.5c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Z" />
          <path d="M12 6.5V20" />
        </g>
      ),
  signpost: <path d="M12 2.5v19M5 5h11l3 3-3 3H5zM19 13H8l-3 3 3 3h11z" {...line} />,
  how: (
        <g {...line}>
          <circle cx="12" cy="12" r="10" />
          <path d="m10 8.5 5.5 3.5-5.5 3.5Z" />
        </g>
      ),
  help: (
        <g {...line}>
          <circle cx="12" cy="12" r="10" />
          <path d="M9.4 9.3a2.7 2.7 0 1 1 3.7 2.5c-.7.3-1.1.9-1.1 1.6v.4M12 17.3v.1" />
        </g>
      ),
  computer: (
        <g {...line}>
          <rect x="4" y="5" width="16" height="11" rx="1.5" />
          <path d="M2 19.5h20" />
        </g>
      ),
  phone: (
        <g {...line}>
          <rect x="6.5" y="2.5" width="11" height="19" rx="2" />
          <path d="M11 18.5h2" />
        </g>
      ),
  devices: (
        <g {...line}>
          <rect x="2" y="5" width="13.5" height="10" rx="1.5" />
          <path d="M1.5 18.5h15" />
          <rect x="17.5" y="9" width="5" height="11" rx="1.2" />
        </g>
      ),
  leave: <path d="M14 3.5h4.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H14M9.5 16.5 14 12 9.5 7.5M14 12H3.5" {...line} />,
  note: <path d="M12 3a9 9 0 1 1-4.2 16.96L3 21l1.1-4.6A9 9 0 0 1 12 3z" {...line} />,
  sound: <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4" {...line} />,
  muted: <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9.5l5 5M20.5 9.5l-5 5" {...line} />,
  list: <path d="M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01" {...line} />,
  loading: <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" {...line} />,
  // a password shown or hidden, a password field's Show key (the founder, 2026-12-18: "the standard eye icon"): the eye,
  // and the eye struck through
  show: <path d={EYE} {...line} />,
  hide: <path d={`${EYE}M4 4l16 16`} {...line} />,
  // filled when the thing is kept (a saved station), its outline otherwise (`filled`)
  bookmark: <path d="M18 21 12 17 6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5Z" {...line} />,
} satisfies Record<string, ReactNode>;
type House = keyof typeof HOUSE;

export type Transport = "play" | "pause" | "stop" | "next" | "previous";
/** Every glyph's name: the house's drawings, the transport, and the concepts Lucide draws. */
export type GlyphName = House | Transport | Concept;

/** The four sizes by job (CassetteIconSize: small 13, row 15, control 17, prominent 25 on the iPhone), as the boxes
    they're drawn in. */
export const ICON = { small: 16, row: 18, control: 20, prominent: 30 } as const;

const TRANSPORT = new Set<string>(["play", "pause", "stop", "next", "previous"]);

/** A glyph by name, drawn in a box of `size` pixels. */
export function Glyph({ name, size = 16, filled }: { name: GlyphName; size?: number; filled?: boolean }) {
  if (name in HOUSE) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {name === "bookmark" && filled ? <path d="M18 21 12 17 6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5Z" {...line} fill="currentColor" /> : HOUSE[name as House]}
      </svg>
    );
  }
  if (TRANSPORT.has(name)) return <Transported name={name as Transport} size={size} />;
  const Lucide = LUCIDE[name];
  if (!Lucide) return null;
  return <Lucide size={size} strokeWidth={2} aria-hidden="true" focusable="false" />;
}

/** The transport: filled, rounded joins. Play, pause and stop are the one play key's (tokens.json play, round play): the
    triangle placed by its optical centre, its corners arcs, pause's bars and stop's square sharing them; drawn in a line
    of words here, and in a key's room by PlayKey. */
function Transported({ name, size }: { name: Transport; size: number }) {
  let d: string;
  switch (name) {
    case "play":
    case "pause":
    case "stop":
      d = PLAY.line[name];
      break;
    case "next":
      d = "M1.5 7.2c0-.9 1-1.4 1.7-.9l7.3 4.8c.7.4.7 1.4 0 1.8l-7.3 4.8c-.7.5-1.7 0-1.7-.9zM12 7.2c0-.9 1-1.4 1.7-.9L21 11.1c.7.4.7 1.4 0 1.8l-7.3 4.8c-.7.5-1.7 0-1.7-.9z";
      break;
    case "previous":
      d = "M22.5 7.2c0-.9-1-1.4-1.7-.9l-7.3 4.8c-.7.4-.7 1.4 0 1.8l7.3 4.8c.7.5 1.7 0 1.7-.9zM12 7.2c0-.9-1-1.4-1.7-.9L3 11.1c-.7.4-.7 1.4 0 1.8l7.3 4.8c.7.5 1.7 0 1.7-.9z";
      break;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={d} fill="currentColor" />
    </svg>
  );
}
