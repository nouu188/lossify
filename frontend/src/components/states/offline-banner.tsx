import { useEffect, useRef, useState } from "react"

import { useStarting } from "@/app/api/server-watch"
import { useOnline } from "@/hooks/use-online"
import { useTexts } from "@/texts"

/**
 * Shown under the header while offline, and while the server is still starting. Shows "Back online." for three
 * seconds after reconnecting. Role status so screen readers hear it once.
 */
export function OfflineBanner() {
  const t = useTexts()
  const online = useOnline()
  const starting = useStarting()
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

  if (starting === "said" || starting === "long") {
    const { startingHere, startingLong } = t.shared.state
    return (
      <div
        role="status"
        className="border-b bg-muted px-4 py-2 text-sm text-pretty md:px-6"
      >
        {starting === "said" ? startingHere : startingLong}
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
