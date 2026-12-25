import { useEffect, useRef } from "react"
import { useLocation } from "react-router-dom"

/** The button that somebody left with, and the entry of the history that it stands in. */
let left: { key: string; name: string } | null = null

/**
 * For a button that opens a page without the shell. The page it stands on goes, and the place of the keyboard with it:
 * whoever comes back goes on from this button. `name`: which one it is on its page.
 */
export function useFocusAgain(name: string) {
  const { key } = useLocation()
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (left?.key !== key || left.name !== name) return
    left = null
    const { activeElement } = document
    // Whatever somebody has chosen meanwhile stays.
    if (activeElement === document.body || activeElement?.id === "main")
      button.current?.focus({ preventScroll: true })
  }, [key, name])
  return {
    button,
    /** With the press. */
    onLeave: () => {
      left = { key, name }
    },
  }
}
