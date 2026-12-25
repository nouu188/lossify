import { useRef, type TouchEvent } from "react"

import { isAtEdge, isSwipeDown, swipeOf, type Direction } from "@/lib/swipe"

/** Turns a picture with a finger. Not while the page or the picture is enlarged: then the finger moves it. */
export function useSwipe(
  onTurn: (direction: Direction) => void,
  { onDown, isOff = false }: { onDown?: () => void; isOff?: boolean } = {}
) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: ({ touches }: TouchEvent) => {
      const { clientX: x, clientY: y } = touches[0]
      const isEnlarged = (window.visualViewport?.scale ?? 1) > 1.01
      const isOurs =
        !isOff &&
        !isEnlarged &&
        touches.length === 1 &&
        !isAtEdge(x, window.innerWidth)
      start.current = isOurs ? { x, y } : null
    },
    onTouchEnd: ({ changedTouches }: TouchEvent) => {
      const end = changedTouches[0]
      if (!start.current) return
      const way = {
        dx: end.clientX - start.current.x,
        dy: end.clientY - start.current.y,
      }
      start.current = null
      const direction = swipeOf(way)
      if (direction) onTurn(direction)
      else if (isSwipeDown(way)) onDown?.()
    },
    onTouchCancel: () => {
      start.current = null
    },
  }
}
