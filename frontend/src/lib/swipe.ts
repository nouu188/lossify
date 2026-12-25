export type Direction = 1 | -1

const SWIPE_PX = 48
/** How far a finger has to go down to put a picture away. */
const DOWN_PX = 80
/** Touches that begin this close to the edge of the screen belong to the browser: they go back a page. */
const EDGE_PX = 24

/** A swipe to one side: 1 is to the left, which brings the next one. */
export function swipeOf({
  dx,
  dy,
}: {
  dx: number
  dy: number
}): Direction | null {
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) <= Math.abs(dy) * 1.5) return null
  return dx < 0 ? 1 : -1
}

export const isSwipeDown = ({ dx, dy }: { dx: number; dy: number }): boolean =>
  dy >= DOWN_PX && dy > Math.abs(dx) * 1.5

export const isAtEdge = (x: number, width: number): boolean =>
  x <= EDGE_PX || x >= width - EDGE_PX
