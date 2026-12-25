import { useEffect, useRef, type RefObject } from "react"

/** Longer than a dialog takes to close and hand the focus back to a button that no longer exists. */
const DIALOG_CLOSED_MS = 250

/**
 * When a row leaves a list and takes the focus with it, the keyboard goes on from `target` (the list's heading). A
 * function that finds it then has to stay the same one.
 */
export function useFocusAfterRemoval(
  count: number,
  target: RefObject<HTMLElement | null> | (() => HTMLElement | null)
) {
  const previous = useRef(count)
  useEffect(() => {
    const shrank = count < previous.current
    previous.current = count
    if (!shrank) return
    const timer = window.setTimeout(() => {
      if (document.activeElement !== document.body) return
      const next = typeof target === "function" ? target() : target.current
      next?.focus({ preventScroll: true })
    }, DIALOG_CLOSED_MS)
    return () => window.clearTimeout(timer)
  }, [count, target])
}
