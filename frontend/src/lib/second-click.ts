import type { MouseEvent } from "react"

/** Faster than anybody can read what is there now and tap it. */
const DOUBLE_CLICK_MS = 250
let last = -Infinity

/**
 * The second half of a double click, which would hit whatever has moved under the pointer since the first. Browsers
 * count a quick tap on the next button at the same spot as a double click too: only the time tells them apart.
 */
export function isSecondClick({ detail }: MouseEvent): boolean {
  const now = performance.now()
  if (detail > 1 && now - last < DOUBLE_CLICK_MS) return true
  last = now
  return false
}
