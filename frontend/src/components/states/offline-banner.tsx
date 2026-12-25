import { useEffect, useRef, useState } from "react"

import { useOnline } from "@/hooks/use-online"
import { useTexts } from "@/texts"

/**
 * Shown under the header while offline. Shows "Back online." for three
 * seconds after reconnecting. Role status so screen readers hear it once.
 */
export function OfflineBanner() {
  const t = useTexts()
  const online = useOnline()
  const wasOffline = useRef(false)
  const [backOnline, setBackOnline] = useState(false)

  useEffect(() => {
    if (!online) {
      wasOffline.current = true
      return
    }
    if (!wasOffline.current) return
    wasOffline.current = false
    // Timer callback, not a synchronous state write in the effect body.
    const show = window.setTimeout(() => setBackOnline(true), 0)
    const hide = window.setTimeout(() => setBackOnline(false), 3000)
    return () => {
      window.clearTimeout(show)
      window.clearTimeout(hide)
    }
  }, [online])

  if (!online) {
    return (
      <div
        role="status"
        className="border-b border-warning/40 bg-warning/15 px-4 py-2 text-sm text-warning-text md:px-6"
      >
        {t.shared.state.offline}
      </div>
    )
  }

  if (backOnline) {
    return (
      <div
        role="status"
        className="border-b border-success/30 bg-success/10 px-4 py-2 text-sm text-success-text md:px-6"
      >
        {t.shared.state.backOnline}
      </div>
    )
  }

  return null
}
