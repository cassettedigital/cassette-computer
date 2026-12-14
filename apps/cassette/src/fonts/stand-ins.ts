/**
 * Each face's stand-in, drawn until the face has arrived (a first visit, a slow line): the rule next/font/google drew
 * from next's own table, as the site drew it until 2026-12-11. next/font/local measures one from the face's file
 * instead, up to 9.8% off (Fraunces; DM Mono's 2.3%), so a line jumped as its face arrived (board card 1463). Each
 * family's calls say adjustFontFallback: false and name its 'X Fallback'; the root layout draws these in its head with
 * the display and didone stand-ins (board card 1310). Drawn there they change no stylesheet: as stylesheets imported
 * beside their calls they moved the order of the kit's sheets on 17 pages (webpack breaks its ordering ties by the
 * modules it is given).
 *
 * The avatar letters' faces (lib/avatar-letters/faces.ts) keep next/font/local's own: a letter is drawn into its
 * picture only once its face has loaded (loadLetterFaces), so no stand-in of theirs is ever on screen, and moving
 * theirs here moved the avatar picker's sheets on two pages.
 *
 * Written by scripts/fonts-from-google.mjs from next's own table. The speed check's stand-ins rule fails if one drifts
 * from it, if a call names one this doesn't draw, or if a stylesheet draws one.
 */
export const TABLE_STAND_INS =
  '@font-face{font-family:"Barlow Condensed Fallback";src:local("Arial");ascent-override:130.73%;descent-override:26.15%;line-gap-override:0.00%;size-adjust:76.49%}' +
  '@font-face{font-family:"DM Mono Fallback";src:local("Arial");ascent-override:73.71%;descent-override:23.03%;line-gap-override:0.00%;size-adjust:134.59%}' +
  '@font-face{font-family:"Figtree Fallback";src:local("Arial");ascent-override:94.32%;descent-override:24.82%;line-gap-override:0.00%;size-adjust:100.72%}' +
  '@font-face{font-family:"Flow Circular Fallback";src:local("Arial");ascent-override:90.24%;descent-override:18.05%;line-gap-override:0.00%;size-adjust:110.81%}' +
  '@font-face{font-family:"Fraunces Fallback";src:local("Times New Roman");ascent-override:84.71%;descent-override:22.09%;line-gap-override:0.00%;size-adjust:115.45%}' +
  '@font-face{font-family:"Jost Fallback";src:local("Arial");ascent-override:111.45%;descent-override:39.06%;line-gap-override:0.00%;size-adjust:96.01%}' +
  '@font-face{font-family:"Newsreader Fallback";src:local("Times New Roman");ascent-override:69.68%;descent-override:25.12%;line-gap-override:0.00%;size-adjust:105.48%}' +
  '@font-face{font-family:"Permanent Marker Fallback";src:local("Arial");ascent-override:97.58%;descent-override:27.92%;line-gap-override:2.66%;size-adjust:113.69%}' +
  '@font-face{font-family:"VT323 Fallback";src:local("Arial");ascent-override:89.16%;descent-override:22.29%;line-gap-override:0.00%;size-adjust:89.73%}';
