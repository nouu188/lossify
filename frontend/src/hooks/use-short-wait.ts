import { useEffect, useState } from "react"

/**
 * For something that should appear together with the rest of a page, so that nothing jumps, but is not worth a long
 * wait. `waits` is true for at most `ms`; `gaveUp` stays true for this visit.
 */
export function useShortWait(isLoading: boolean, ms = 1000) {
  const [gaveUp, setGaveUp] = useState(false)
  useEffect(() => {
    if (!isLoading) return
    const timer = setTimeout(() => setGaveUp(true), ms)
    return () => clearTimeout(timer)
  }, [isLoading, ms])
  return { waits: isLoading && !gaveUp, gaveUp }
}
