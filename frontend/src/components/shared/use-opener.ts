import { useLayoutEffect, useRef } from "react"

/**
 * Where focus was when a dialog opened, for its `finalFocus`. An `autoFocus` field takes the focus as it appears,
 * before the dialog itself could note where it came from. `fallback`: where to go when the opener is gone by then.
 */
export function useOpener(open: boolean, fallback?: () => HTMLElement | null) {
  const opener = useRef<Element | null>(null)
  useLayoutEffect(() => {
    const { activeElement, body } = document
    // Nothing had the focus when a link opened the page together with the dialog.
    if (open) opener.current = activeElement === body ? null : activeElement
  }, [open])
  // true: the dialog decides, because the opener is gone.
  return () =>
    opener.current instanceof HTMLElement && opener.current.isConnected
      ? opener.current
      : (fallback?.() ?? true)
}
