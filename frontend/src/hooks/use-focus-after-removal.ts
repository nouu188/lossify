import { useEffect, useRef, type RefObject } from "react"

/** Longer than a dialog takes to close and hand the focus back to a button that no longer exists. */
const DIALOG_CLOSED_MS = 250

/** When a row leaves a list and takes the focus with it, the keyboard goes on from `target` (the list's heading). */
export function useFocusAfterRemoval(
  count: number,
  target: RefObject<HTMLElement | null>
) {
  const previous = useRef(count)
  useEffect(() => {
    const shrank = count < previous.current
    previous.current = count
    if (!shrank) return
    const timer = window.setTimeout(() => {
      if (document.activeElement === document.body)
        target.current?.focus({ preventScroll: true })
    }, DIALOG_CLOSED_MS)
    return () => window.clearTimeout(timer)
  }, [count, target])
}
