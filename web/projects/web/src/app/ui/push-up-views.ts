/** The three projections of the push-up and their places on the screen. Mobile has a port, PushUpViews.kt. */
export type Projection = 'side' | 'front' | 'top';

/** What a view shows, in centimetres of its own axes: `left` and `top` are the coordinates of its corner. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A view with its corner on the screen, in pixels. */
export interface PlacedView {
  projection: Projection;
  box: Box;
  x: number;
  y: number;
}

const BOXES: Record<Projection, Box> = {
  side: { left: -20, top: 96, width: 204, height: 102 },
  front: { left: -58, top: 96, width: 116, height: 102 },
  top: { left: -20, top: 60, width: 204, height: 120 },
};
const GAP = 8;

/** Rows of views: one under another, as on a technical drawing, or side by side. */
const LAYOUTS: Projection[][][] = [
  [['side'], ['front'], ['top']],
  [['side', 'front'], ['top']],
  [['side', 'front', 'top']],
];

/** Puts all three views, in one scale (pixels in a centimetre), into the given area as large as they fit. */
export function arrange(
  left: number,
  top: number,
  width: number,
  height: number,
): { scale: number; views: PlacedView[] } {
  const layouts = LAYOUTS.map((rows) => {
    const widths = rows.map((row) => row.reduce((sum, p) => sum + BOXES[p].width + GAP, -GAP));
    const heights = rows.map((row) => Math.max(...row.map((p) => BOXES[p].height)));
    const total = heights.reduce((sum, h) => sum + h + GAP, -GAP);
    return { rows, widths, heights, total, scale: Math.min(width / Math.max(...widths), height / total) };
  });
  // All in one row leaves much of a wide screen empty, so it has to be clearly larger.
  const score = (l: (typeof layouts)[number]) => l.scale * (l.rows.length === 1 ? 0.8 : 1);
  const best = layouts.reduce((a, b) => (score(b) > score(a) ? b : a));
  const { scale } = best;
  const views: PlacedView[] = [];
  let y = top + (height - best.total * scale) / 2;
  // On the technical drawing the view from above stands right under the one from the side.
  const widest = Math.max(...best.widths);
  best.rows.forEach((row, i) => {
    const align = best.rows.length === 2 ? widest : best.widths[i];
    let x = left + (width - align * scale) / 2;
    for (const projection of row) {
      const box = BOXES[projection];
      views.push({ projection, box, x, y });
      x += (box.width + GAP) * scale;
    }
    y += (best.heights[i] + GAP) * scale;
  });
  return { scale, views };
}
