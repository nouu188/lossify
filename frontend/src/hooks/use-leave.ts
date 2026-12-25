import { useEffect, useLayoutEffect, useRef } from "react"

/**
 * Calls the newest `onLeave` when the component goes, however that happens: closed, Escape, or the browser's Back.
 * Answers with a ref that says whether it is still there, for what a request was waiting for.
 */
export function useLeave(onLeave: () => void) {
  const isHere = useRef(true)
  const newest = useRef(onLeave)
  useLayoutEffect(() => {
    newest.current = onLeave
  })
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
      newest.current()
    }
  }, [])
  return isHere
}
