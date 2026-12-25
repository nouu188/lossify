/** A finger or a mouse that is down on the board. `painting`: it has reached another cell than the first one. */
export interface Stroke {
  touch: boolean
  painting: boolean
}

/** px. Before that a finger has no direction yet. */
const SLOP = 10
/** px. Further up or down than this, and further than sideways, a finger is scrolling and has only begun flat. */
const TURNED = 48

/**
 * What it means so far, `dx` and `dy` from where it began. "wait": nothing yet. "paint": the cells from the first one to
 * this one. "scroll": the page has the finger, let go. "drop": it had begun to paint and turned up or down. Then nothing
 * is marked, and its end is no tap.
 */
export function strokeOf(
  { touch, painting }: Stroke,
  dx: number,
  dy: number
): "wait" | "paint" | "scroll" | "drop" {
  if (!touch) return "paint"
  const isUpright = Math.abs(dy) >= Math.abs(dx)
  if (painting) return isUpright && Math.abs(dy) > TURNED ? "drop" : "paint"
  if (Math.hypot(dx, dy) < SLOP) return "wait"
  return isUpright ? "scroll" : "paint"
}

/** Whether it marks something when it is lifted there: a stroke that ends more upright than flat was none. */
export const strokeCounts = (
  { touch, painting }: Stroke,
  dx: number,
  dy: number
) => painting && (!touch || Math.abs(dy) < Math.abs(dx))

/** The height at which to look for the cell: a finger stays in the row it began in, a mouse makes a block of rows. */
export const strokeRow = (
  { touch }: Pick<Stroke, "touch">,
  startY: number,
  y: number
) => (touch ? startY : y)
