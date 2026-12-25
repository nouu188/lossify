import { useState, type KeyboardEvent, type PointerEvent } from "react"

const STEP: Record<string, number> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
}

/**
 * Which mark of a chart the reader is at. Pointing, a tap and the keyboard do the same thing, and the last one to act
 * wins. The marks are one tab stop: arrow keys, Home and End move between them. `start` is where the keyboard comes in.
 */
export function useReadout(count: number, start = 0) {
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const [stop, setStop] = useState(start)
  const inRange = (i: number | null) => (i !== null && i < count ? i : null)

  return {
    active: inRange(hovered) ?? inRange(focused),
    group: {
      onPointerLeave: () => setHovered(null),
      onBlur: () => setFocused(null),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const from = Number(
          (event.target as HTMLElement).closest<HTMLElement>("[data-mark]")
            ?.dataset.mark ?? NaN
        )
        const to =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : from + STEP[event.key]
        if (Number.isNaN(from) || Number.isNaN(to)) return
        event.preventDefault()
        event.currentTarget
          .querySelector<HTMLElement>(`[data-mark="${to}"]`)
          ?.focus()
      },
    },
    mark: (i: number) => ({
      type: "button" as const,
      "data-mark": i,
      tabIndex: i === (inRange(stop) ?? count - 1) ? 0 : -1,
      // Moving, not entering: a pointer that only rests there must not take over from the keyboard. And a finger
      // that scrolls past is not pointing at anything.
      onPointerMove: (event: PointerEvent) =>
        event.pointerType !== "touch" && setHovered(i),
      onFocus: () => {
        setHovered(null)
        setFocused(i)
        setStop(i)
      },
      // Safari does not focus a button that is pressed.
      onClick: (event: { currentTarget: HTMLElement }) =>
        event.currentTarget.focus(),
    }),
  }
}
