/**
 * Every choice the same size, on one grid, so faces, letters, the photo and More faces line up (2026-11-27): twelve
 * across where twelve fit at 48 or more, otherwise two whole lines of six; as big as the line lets them be, at most 72,
 * and on a narrow phone's dialog smaller than 40 before they'd spill out of it (round Panes' build, review 1: 32 at
 * least where 32 fits). A line never runs past its width: in a 320 phone's dialog, 224 wide, six at 32 would run 8px
 * past it, so there they take what the line leaves (30; card #1440).
 */
export function choiceGrid(width: number): { cols: 12 | 6; size: number; gap: 12 | 8 } {
  const fit = (cols: number, gap: number) => Math.floor((width - (cols - 1) * gap) / cols);
  const cols = fit(12, 12) >= 48 ? 12 : 6;
  // the dialog on a phone holds six faces only a step closer together (round Panes): the gap steps down before a face
  const gap = fit(cols, 12) >= 44 ? 12 : 8;
  return { cols, gap, size: Math.min(72, fit(cols, gap)) };
}
