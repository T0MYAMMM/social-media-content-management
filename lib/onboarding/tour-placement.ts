// Where a tour step's popover goes relative to its target. Pure, tested in
// tests/tours.test.ts.

export type Side = "top" | "right" | "bottom" | "left";
export type Box = { top: number; left: number; width: number; height: number };

/** Room the popover needs: its height for top/bottom, its width for left/right. */
export const POPOVER_SPACE = { height: 230, width: 380 };

/**
 * The first side in preference order with room for the popover (sidebar
 * targets prefer the right), else the side with the most room. Only the
 * on-screen part of a tall target counts.
 */
export function pickSide(
  target: Box,
  viewport: { width: number; height: number },
  { sidebar = false }: { sidebar?: boolean } = {},
): Side {
  const top = Math.max(target.top, 0);
  const bottom = Math.min(target.top + target.height, viewport.height);
  const room: Record<Side, number> = {
    bottom: viewport.height - bottom,
    top,
    right: viewport.width - (target.left + target.width),
    left: target.left,
  };
  const needs = (side: Side) => (side === "top" || side === "bottom" ? POPOVER_SPACE.height : POPOVER_SPACE.width);
  const order: Side[] = sidebar ? ["right", "bottom", "top", "left"] : ["bottom", "top", "right", "left"];
  const fits = order.find((side) => room[side] >= needs(side));
  if (fits) return fits;
  return order.reduce((best, side) => (room[side] / needs(side) > room[best] / needs(best) ? side : best));
}
