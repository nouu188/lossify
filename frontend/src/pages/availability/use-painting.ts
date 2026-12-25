import {
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react"

import { type Spot, spotOf } from "@/components/shared/hour-spot"
import {
  type Stroke,
  strokeCounts,
  strokeOf,
  strokeRow,
} from "@/pages/availability/stroke"

function onZoom(notify: () => void) {
  window.visualViewport?.addEventListener("resize", notify)
  return () => window.visualViewport?.removeEventListener("resize", notify)
}
const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01

interface Painting {
  /** It has reached another cell. Nothing is saved yet. */
  show: (from: Spot, to: Spot) => void
  save: (from: Spot, to: Spot) => void
  /** Nothing is marked. */
  drop: () => void
}

/**
 * Marks several cells of an HourGrid with one stroke of a finger, a pen or a mouse. What a stroke means is in stroke.ts.
 * `props` are for the grid. A press on one cell stays a click of that cell.
 */
export function usePainting(
  grid: RefObject<HTMLDivElement | null>,
  painting: Painting
) {
  // They have enlarged the page: one finger moves it now, and only taps mark.
  const zoomed = useSyncExternalStore(onZoom, isZoomed)
  /** What the last render can do: more may be marked while a finger is down. */
  const latest = useRef(painting)
  useEffect(() => {
    latest.current = painting
  })
  const active = useRef<
    (Stroke & { isFlat: boolean; stop: () => void }) | null
  >(null)
  /** The end of a stroke is no click. */
  const isStroke = useRef(false)

  useEffect(() => {
    const board = grid.current
    // Without this Chromium takes a flat movement for a swipe and swallows a tap that follows soon after. From the moment
    // it is flat: once a swipe has begun, holding it back changes nothing.
    const hold = (event: TouchEvent) => {
      if (
        active.current?.isFlat &&
        event.touches.length === 1 &&
        event.cancelable
      )
        event.preventDefault()
    }
    board?.addEventListener("touchmove", hold, { passive: false })
    return () => {
      board?.removeEventListener("touchmove", hold)
      active.current?.stop()
    }
  }, [grid])

  const begin = (event: ReactPointerEvent) => {
    isStroke.current = false
    const from = spotOf(event.target)
    const touch = event.pointerType !== "mouse"
    if (!from || from.row === 0 || event.button !== 0) return
    if (active.current || (touch && isZoomed())) return

    const listening = new AbortController()
    const stop = () => {
      listening.abort()
      active.current = null
    }
    const stroke = { touch, painting: false, isFlat: false, stop }
    active.current = stroke
    let to = from
    const drop = () => {
      stop()
      latest.current.drop()
    }
    const listen = <T extends "pointermove" | "pointerup" | "pointercancel">(
      type: T,
      react: (next: PointerEvent) => void
    ) =>
      window.addEventListener(
        type,
        (next) => next.pointerId === event.pointerId && react(next),
        { signal: listening.signal }
      )
    const wayTo = (next: PointerEvent) =>
      [next.clientX - event.clientX, next.clientY - event.clientY] as const

    listen("pointermove", (move) => {
      const what = strokeOf(stroke, ...wayTo(move))
      if (what === "scroll") stop()
      if (what === "drop") {
        isStroke.current = true
        drop()
      }
      if (what !== "paint") return
      stroke.isFlat = true
      // From an hour at the left nothing is marked, but the next tap has to count there as well.
      if (from.col < 0) return
      const under = document.elementFromPoint(
        move.clientX,
        strokeRow(stroke, event.clientY, move.clientY)
      )
      const over = grid.current?.contains(under) ? spotOf(under) : null
      if (!over || over.row === 0 || over.col < 0) return
      if (over.row === to.row && over.col === to.col) return
      to = over
      stroke.painting = true
      latest.current.show(from, to)
    })
    listen("pointerup", (up) => {
      if (!stroke.painting) return stop()
      isStroke.current = true
      if (!strokeCounts(stroke, ...wayTo(up))) return drop()
      stop()
      latest.current.save(from, to)
    })
    listen("pointercancel", drop)
    // A second finger: they are enlarging the page.
    window.addEventListener(
      "pointerdown",
      (next) => {
        if (next.pointerId === event.pointerId) return
        isStroke.current = true
        drop()
      },
      { signal: listening.signal }
    )
    window.addEventListener(
      "keydown",
      (key) => {
        if (key.key !== "Escape") return
        // Not for the sheet around it.
        key.stopPropagation()
        isStroke.current = true
        drop()
      },
      { signal: listening.signal, capture: true }
    )
  }

  return {
    onPointerDown: begin,
    onClickCapture: (event: MouseEvent) => {
      // The keyboard clicks too, without a count.
      if (isStroke.current && event.detail > 0) event.stopPropagation()
      isStroke.current = false
    },
    // A finger that rests on a cell opens no menu.
    onContextMenu: (event: MouseEvent) => {
      if (active.current?.touch) event.preventDefault()
    },
    className: zoomed ? "touch-auto" : "touch-pan-y touch-pinch-zoom",
  }
}
