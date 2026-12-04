/**
 * The arrow link's class (arrow.module.css), from a file with no "use client", so the website's server pages can draw
 * their ArrowLink and ArrowButton with it (apps/cassette/src/app/_taste/Button.tsx) and the kit's NextStepCard shares
 * the one drawing. Never for a key: that's the Button.
 */
import a from "./arrow.module.css";

export const ARROW: string = a.arrow;
