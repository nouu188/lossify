import { useEffect, useSyncExternalStore } from "react"

function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange)
  return () => document.removeEventListener("fullscreenchange", onChange)
}

/** Hides the browser's own bars. Not offered where the browser cannot do it (iPhone). */
export function useFullScreen() {
  const active = useSyncExternalStore(
    subscribe,
    () => document.fullscreenElement !== null
  )

  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen()
    },
    []
  )

  const toggle = () =>
    void (
      active
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => undefined)
  return { supported: document.fullscreenEnabled, active, toggle }
}
