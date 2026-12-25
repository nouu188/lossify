import { useEffect, useEffectEvent } from "react"
import { useBlocker } from "react-router-dom"

declare global {
  interface Window {
    /** Not in every browser, and not known to TypeScript yet. */
    CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void }
  }
}

/** Lies in a list that is open: Back closes only the list, as it does with those of the browser. */
export function CloseOnBack({ onBack }: { onBack: () => void }) {
  const close = useEffectEvent(onBack)
  const blocker = useBlocker(({ historyAction }) => historyAction === "POP")
  useEffect(() => {
    if (blocker.state !== "blocked") return
    blocker.reset()
    close()
  }, [blocker])
  // Chrome on Android leaves no page while something is watching, and asks what began last. A sheet watches too.
  useEffect(() => {
    if (!window.CloseWatcher) return
    const watcher = new window.CloseWatcher()
    watcher.onclose = () => close()
    return () => watcher.destroy()
  }, [])
  return null
}
