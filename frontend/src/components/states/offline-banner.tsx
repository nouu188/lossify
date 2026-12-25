import { useEffect, useState } from "react"

import { useStarting } from "@/app/api/server-watch"
import { useOnline } from "@/hooks/use-online"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Nobody needs to know of a shorter loss: what was asked for is asked for again meanwhile. */
const LASTS_MS = 2000
const BACK_MS = 3000

/**
 * Says at the lower edge of the page that there is no connection or that the server is still starting, and for a moment
 * that it is back. It lies on the end of the page, so nothing moves when it comes or goes; what else stands at that edge
 * makes room (--offline, index.css).
 */
export function OfflineBanner({
  hasNav,
}: {
  /** On phones the navigation stands under it. */
  hasNav: boolean
}) {
  const { state: t } = useTexts().shared
  const online = useOnline()
  const starting = useStarting()
  const [says, setSays] = useState<"offline" | "back" | null>(null)

  useEffect(() => {
    if (!online) {
      const timer = setTimeout(() => setSays("offline"), LASTS_MS)
      return () => clearTimeout(timer)
    }
    // From one sentence to the other without a gap, and only where the first was there to be read.
    const swap = setTimeout(
      () => setSays((now) => (now === "offline" ? "back" : now)),
      0
    )
    const end = setTimeout(() => setSays(null), BACK_MS)
    return () => {
      clearTimeout(swap)
      clearTimeout(end)
    }
  }, [online])

  const isStarting = starting === "said" || starting === "long"
  const now = says !== "offline" && isStarting ? "starting" : says
  if (!now) return null
  return (
    <div
      role="status"
      data-slot="offline-banner"
      data-says={now}
      data-print="hide"
      className={cn(
        "sticky z-20 border-t px-4 pt-2 text-sm md:bottom-0 md:px-8 md:pb-2",
        hasNav
          ? "bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom)+var(--dock-below))] pb-2"
          : "bottom-(--dock-below) pb-[max(0.5rem,env(safe-area-inset-bottom))]",
        {
          starting: "bg-muted text-pretty",
          offline:
            "border-warning/40 bg-[color-mix(in_oklab,var(--warning)_15%,var(--background))] text-warning-text",
          back: "border-success/30 bg-[color-mix(in_oklab,var(--success)_10%,var(--background))] text-success-text",
        }[now]
      )}
    >
      {now === "offline"
        ? t.offline
        : now === "back"
          ? t.backOnline
          : starting === "long"
            ? t.startingLong
            : t.startingHere}
    </div>
  )
}
