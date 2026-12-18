/**
 * A colour's numbers, and the show on now's card colour, in a file of their own: a station's page reads
 * nowCardColour, and from colour.ts it would carry the cover-colour hook, the cover reader and the kit's scales with it
 * (about 6 KB of script on /radio/[slug]). colour.ts and colour-pick.ts read their numbers from here and pass them on.
 */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const hexToHsl = (hex: string) => rgbToHsl(...hexToRgb(hex));
export const isHex = (hex: string | null | undefined): hex is string => !!hex && /^#[0-9a-f]{6}$/i.test(hex);

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The dark the show on now's card mixes a station's colour with, as channels (radio/[slug]/air.module.css's mix). */
const NIGHT_RGB = [18, 13, 9] as const;
/** How white words read on a colour: white's luminance is 1. */
const onWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

/**
 * The show on now's card on a station's page, which sets its words in white: the station's colour mixed 82% with the
 * night's dark, as it has always been drawn, then deepened in its own hue only as far as white words need to read at
 * 4.5:1 on it (BUG-1110: dublab's mustard drew them at 2.5:1, and 11 of the dial's written colours fell short). A
 * colour that already reads keeps exactly the mix it had. Null for anything that isn't "#rrggbb" (the sheet's own mix
 * draws then).
 */
export function nowCardColour(station: string | null | undefined): string | null {
  if (!isHex(station)) return null;
  const a = hexToRgb(station);
  const b = NIGHT_RGB;
  const mixed = "#" + a.map((v, i) => Math.round(v * 0.82 + b[i] * 0.18).toString(16).padStart(2, "0")).join("");
  if (onWhite(mixed) >= 4.5) return mixed;
  const [h, sat, l0] = hexToHsl(mixed);
  let l = l0;
  let out = mixed;
  for (let i = 0; i < 80 && onWhite(out) < 4.5; i++) {
    l = Math.max(0, l - 0.01);
    out = hslToHex(h, sat, l);
  }
  return out;
}
