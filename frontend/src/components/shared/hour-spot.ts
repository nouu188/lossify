/** A place in an HourGrid. Row 0 holds the days, row 1 is `rows[0]`. Column -1 holds the hours, column 0 is Monday. */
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
  // "3-0", "3--1"
  const [, row, col] = /^(\d+)-(-?\d+)$/.exec(spot ?? "") ?? []
  return row ? { row: Number(row), col: Number(col) } : null
}
