/** A place in an HourGrid. Row 0 holds the days, row 1 is `rows[0]`. */
export interface Spot {
  row: number
  col: number
}

/** The place of what is pressed or under a finger. null: nothing that can be pressed. */
export function spotOf(target: EventTarget | null): Spot | null {
  const spot =
    target instanceof Element
      ? target.closest<HTMLElement>("[data-spot]")?.dataset.spot
      : undefined
  if (!spot) return null
  const [row, col] = spot.split("-").map(Number)
  return { row, col }
}
