import { use, useEffect, useEffectEvent } from "react"
import { UNSAFE_DataRouterContext, useBlocker } from "react-router-dom"

import { isOwnStep } from "@/lib/step-back"

declare global {
  interface Window {
    /** Not in every browser, and not known to TypeScript yet. */
    CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void }
  }
}

/** Lies beside what is open: Back closes only that, as it does with the lists of the browser. The last one comes first. */
export function CloseOnBack({ onBack }: { onBack: () => void }) {
  const close = useEffectEvent(onBack)
  const hasHistory = use(UNSAFE_DataRouterContext) !== null
  // Chrome on Android leaves no page while something is watching, and asks what began last. A sheet watches too.
  // Elsewhere only Escape would ask, and what is open knows better which list that is for.
  useEffect(() => {
    if (!window.CloseWatcher || !navigator.userAgent.includes("Android")) return
    const watcher = new window.CloseWatcher()
    watcher.onclose = () => close()
    return () => watcher.destroy()
  }, [])
  return hasHistory && <HoldBack onBack={onBack} />
}

function HoldBack({ onBack }: { onBack: () => void }) {
  const close = useEffectEvent(onBack)
  const blocker = useBlocker(
    ({ historyAction }) => historyAction === "POP" && !isOwnStep()
  )
  useEffect(() => {
    if (blocker.state !== "blocked") return
    blocker.reset()
    close()
  }, [blocker])
  return null
}
