"use client";

/**
 * ProfileHead's name when the page couldn't measure it (a character the display face hasn't got): fitted to its column
 * in the browser by useFitName. Every other name is fitted by the stylesheet from the widths the page was built with.
 */

import { useRef, type CSSProperties } from "react";
import { useFitName } from "@/app/(taste)/artist/[slug]/useFitName";
import h from "./profile-head.module.css";

export function ProfileName({ name }: { name: string }) {
  const nameRef = useRef<HTMLHeadingElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const lines = useFitName(nameRef, measureRef, name, false);
  return (
    <>
      <h1 ref={nameRef} className={h.name} style={{ "--L": name.length } as unknown as CSSProperties} data-anchor="name">
        {lines.map((l) => (
          <span key={l} className={h.nameLine}>
            {l}
          </span>
        ))}
      </h1>
      <span ref={measureRef} className={h.measure} aria-hidden="true" />
    </>
  );
}
