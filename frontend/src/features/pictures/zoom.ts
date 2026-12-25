export interface Size {
  width: number
  height: number
}
/** The enlarged picture, and how far it is scrolled in its box. */
export interface Zoomed extends Size {
  left: number
  top: number
}

/** `share`: width divided by height. How large the whole picture is in the box. */
function fit(share: number, box: Size): Size {
  const width = Math.min(box.width, box.height * share)
  return { width, height: width / share }
}

/**
 * At least twice as large, and large enough to fill the box. What was under the finger comes to the middle; without a
 * finger the middle stays there. `at`: measured from the upper left corner of the box.
 */
export function zoomOn(
  share: number,
  box: Size,
  at: { x: number; y: number } = { x: box.width / 2, y: box.height / 2 }
): Zoomed {
  const whole = fit(share, box)
  const times = Math.max(2, box.width / whole.width, box.height / whole.height)
  const size = { width: whole.width * times, height: whole.height * times }
  /** Where the finger is on the picture, from 0 to 1. Beside it counts as its edge. */
  const part = (point: number, room: number, length: number) =>
    Math.min(1, Math.max(0, (point - (room - length) / 2) / length))
  return {
    ...size,
    left: size.width * part(at.x, box.width, whole.width) - box.width / 2,
    top: size.height * part(at.y, box.height, whole.height) - box.height / 2,
  }
}
