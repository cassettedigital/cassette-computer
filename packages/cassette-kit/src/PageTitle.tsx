/**
 * PageTitle: the one page title, on the website, in the account panes and in the Mac and Windows windows (design
 * wave 5; it folds in the website's PageTitle and PageFrame's title, and the panes' and windows' titles that were a
 * section heading in an h1). The page's name in the display capitals, always the biggest words on the page (D23: the
 * frame's density sets it, the website's display or the windows' page title, above every SectionHead). No label over
 * it (D36). A place's own tile may stand before the name, on its baseline (Discover's and Radio's app-icon tile);
 * `words` stands in for the name when the page draws its own names after the tile (Discover's two). The name is all
 * it draws: the room around it, a line under it and any tools beside it are the frame's head (PageFrame's PageHead,
 * the panes' and windows' page heads).
 */

import type { ReactNode } from "react";
import s from "./heads.module.css";

export function PageTitle({ children, tile, words, id, name }: { children?: ReactNode; tile?: ReactNode; words?: ReactNode; id?: string; name?: boolean }) {
  if (words) {
    return (
      <div className={`${s.title} ${s.words}`}>
        {tile}
        {words}
      </div>
    );
  }
  return (
    <h1 id={id} className={s.title} data-tile={tile ? "" : undefined} data-name={name || undefined}>
      {tile}
      {tile ? <span className={s.name}>{children}</span> : children}
    </h1>
  );
}
