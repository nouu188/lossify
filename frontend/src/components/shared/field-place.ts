/** Between a field and what opens from it. */
const GAP = 4
/** Between that and the edge of the screen. */
const EDGE = 5

type Field = HTMLInputElement | HTMLButtonElement

/** How far above a field its label begins. */
function labelRoom(field: Field) {
  const [label] = field.labels ?? []
  if (!label) return 0
  const { top } = label.getBoundingClientRect()
  return Math.max(0, field.getBoundingClientRect().top - top)
}

/** What opens upwards starts above the label, so that both can still be read. */
export const offsetFrom = (field: Field | null, side: "top" | "bottom") =>
  GAP + (side === "top" && field ? labelRoom(field) : 0)

/** Brings the field up by `px`, or as far as its label stays in sight. A form in a dialog never moves the page. */
function bringUp(field: HTMLInputElement, px: number) {
  let box = field.parentElement
  while (box) {
    const { overflowY, position } = getComputedStyle(box)
    if (/auto|scroll/.test(overflowY) && box.scrollHeight > box.clientHeight)
      break
    if (position === "fixed") return
    box = box.parentElement
  }
  const top = box?.getBoundingClientRect().top ?? 0
  const label = field.getBoundingClientRect().top - labelRoom(field)
  const most = Math.max(0, label - top - 3 * GAP)
  ;(box ?? document.scrollingElement)?.scrollBy({
    top: Math.min(px, most),
    behavior: "instant",
  })
}

export interface CalendarPlace {
  side: "top" | "bottom"
  sideOffset: number
  /** There is no room on either side: it lies over the field with this name. */
  over?: string
}

/**
 * Settled once, when it opens, so that no month moves it: under the field, or above it near the lower edge. If six
 * weeks fit in neither place, the field comes up first. A finger can do without seeing the field, a keyboard can't.
 */
export function placeCalendar(
  field: HTMLInputElement,
  isTouch: boolean,
  hasLegend: boolean
): CalendarPlace {
  const rem =
    parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  // As in month-picker.tsx: six weeks, the name of the month, the weekdays, the edges, the legend.
  const height =
    6 * Math.max(isTouch ? 44 : 36, 1.75 * rem) +
    Math.max(isTouch ? 44 : 32, 2 * rem) +
    2 * rem +
    16 +
    (hasLegend ? 2.5 * rem : 0)
  const rooms = () => {
    const { top, bottom } = field.getBoundingClientRect()
    return {
      above: top - labelRoom(field) - GAP - EDGE,
      below: window.innerHeight - bottom - GAP - EDGE,
    }
  }
  const before = rooms()
  if (Math.max(before.above, before.below) < height)
    // Whole pixels: the browser would round down, and a quarter of one would be missing.
    bringUp(field, Math.ceil(height - before.below))
  const { above, below } = rooms()
  if (isTouch && Math.max(above, below) < height) {
    // Over the label as well: half of it would peek out. Its name needs a line more.
    const { top, bottom } = field.getBoundingClientRect()
    const place = Math.min(
      top - labelRoom(field) - 2 * GAP,
      window.innerHeight - EDGE - height - 1.5 * rem
    )
    return {
      side: "bottom",
      sideOffset: Math.max(EDGE, place) - bottom,
      over: field.labels?.[0]?.textContent ?? "",
    }
  }
  const side = below >= height || below >= above ? "bottom" : "top"
  return { side, sideOffset: offsetFrom(field, side) }
}
