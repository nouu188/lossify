import { useCallback, useSyncExternalStore } from "react"

/** Follows a CSS media query. For layouts that would otherwise render twice; prefer Tailwind breakpoints. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener("change", notify)
      return () => list.removeEventListener("change", notify)
    },
    [query]
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
