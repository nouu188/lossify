import { useEffect, useState } from "react"
import { ListMusic, Timer, X } from "lucide-react"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { formatLength } from "@/lib/duration"
import { cn } from "@/lib/utils"
import type { Surface } from "@/pages/show/stage/stage-sheet"
import { useTexts } from "@/texts"

/** Minutes and seconds since the show began. On its own so the song does not render every second. */
function Elapsed({ since }: { since: number }) {
  const { stage: t } = useTexts("show")
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  const hours = Math.floor(seconds / 3600)
  return (
    <span className="px-2 text-xl font-semibold @max-3xs:px-0 @max-3xs:text-base">
      {t.elapsed({
        spoken: (words) => <span className="sr-only">{words}</span>,
        time:
          hours > 0
            ? `${hours}:${formatLength(seconds % 3600).padStart(5, "0")}`
            : formatLength(seconds),
      })}
    </span>
  )
}

const ACTION = "h-11 @max-3xs:w-11 @max-3xs:px-0"

/** Exit, how long the show has been running, and the list of songs. With large text on a phone only their icons fit. */
export function StageBar({
  exitTo,
  savedNote,
  clockStartedAt,
  surface,
  onStartClock,
  onOpenList,
}: {
  exitTo: string
  savedNote: string | null
  clockStartedAt: number | null
  surface: Surface
  onStartClock: () => void
  onOpenList: () => void
}) {
  const { stage: t } = useTexts("show")
  const variant = surface === "colour" ? "ink-ghost" : "ghost"
  return (
    <header
      className={cn(
        "absolute inset-x-0 top-0 z-10 flex h-(--stage-bar) items-center gap-1 pt-[env(safe-area-inset-top)] pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(0.5rem,env(safe-area-inset-left))] sm:px-4 @max-3xs:flex-wrap @max-3xs:justify-between",
        surface === "colour" && "text-on-ink [--ring:var(--on-ink)]"
      )}
    >
      <Button
        variant={variant}
        nativeButton={false}
        className={ACTION}
        render={<Link to={exitTo} />}
      >
        <X data-icon="inline-start" className="size-5" aria-hidden="true" />
        <span className="@max-3xs:sr-only">{t.exit}</span>
      </Button>
      <p
        role="status"
        className="min-w-0 flex-1 px-1 text-sm leading-tight text-balance sm:px-3 @max-3xs:order-last @max-3xs:basis-full @max-3xs:text-xs empty:@max-3xs:hidden"
      >
        {/* Beside the clock a phone has no room for it. There it stands below, and nothing moves when it comes. */}
        {savedNote && (
          <span
            className={cn(
              clockStartedAt !== null &&
                "@min-3xs:@max-md:absolute @min-3xs:@max-md:bottom-0 @min-3xs:@max-md:left-[max(1.25rem,env(safe-area-inset-left))] @min-3xs:@max-md:text-xs"
            )}
          >
            {savedNote}
          </span>
        )}
      </p>
      {clockStartedAt === null ? (
        <Button
          variant={variant}
          aria-label={t.startClock}
          className="h-11 max-sm:w-11 max-sm:px-0"
          onClick={onStartClock}
        >
          <Timer
            data-icon="inline-start"
            className="size-5"
            aria-hidden="true"
          />
          <span className="max-sm:hidden">{t.startClock}</span>
        </Button>
      ) : (
        <Elapsed since={clockStartedAt} />
      )}
      <Button variant={variant} className={ACTION} onClick={onOpenList}>
        <ListMusic
          data-icon="inline-start"
          className="size-5"
          aria-hidden="true"
        />
        <span className="@max-3xs:sr-only">{t.songs}</span>
      </Button>
    </header>
  )
}
