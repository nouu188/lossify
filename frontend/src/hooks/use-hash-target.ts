import { useEffect } from "react"
import { useLocation } from "react-router-dom"

/**
 * For links to a part of a page (`#members`). The router scrolls there before the page has its data; this does it
 * again once it has, and takes the keyboard along. The target needs tabIndex -1.
 */
export function useHashTarget(ready: boolean) {
  const { hash, key } = useLocation()
  useEffect(() => {
    if (!ready || !hash) return
    const target = document.getElementById(hash.slice(1))
    target?.scrollIntoView()
    target?.focus({ preventScroll: true })
  }, [ready, hash, key])
}
