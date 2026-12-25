import { swipeOf, type Direction } from "@/lib/swipe"

/** A page-turn pedal is a keyboard that sends one of these. Up and down scroll first when a long note needs it. */
const KEYS: Record<string, Direction> = {
  ArrowRight: 1,
  ArrowDown: 1,
  PageDown: 1,
  " ": 1,
  ArrowLeft: -1,
  ArrowUp: -1,
  PageUp: -1,
}

export function directionOfKey(
  event: Pick<
    KeyboardEvent,
    "key" | "repeat" | "ctrlKey" | "altKey" | "metaKey"
  >
): Direction | null {
  // A pedal held down for a moment must not run through the show.
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey)
    return null
  return KEYS[event.key] ?? null
}

const TAP_PX = 10
/** Forward is what a performer needs most, so it gets most of the screen. */
const BACK_ZONE = 0.3

/**
 * What a touch or click on the song means: a sideways swipe, a tap on one side, or nothing. A tap that began on a
 * button belongs to the button, a swipe does not.
 */
export function directionOfTouch(touch: {
  dx: number
  dy: number
  x: number
  width: number
  onControl: boolean
}): Direction | null {
  const across = Math.abs(touch.dx)
  const down = Math.abs(touch.dy)
  const swiped = swipeOf(touch)
  if (swiped) return swiped
  if (!touch.onControl && across <= TAP_PX && down <= TAP_PX)
    return touch.x < touch.width * BACK_ZONE ? -1 : 1
  return null
}
