import type { Ref } from "react"
import { ChevronLeft } from "lucide-react"

import { TempoMark } from "@/components/shared/tempo-mark"
import { ToneShift } from "@/components/shared/tone-shift"
import { cn } from "@/lib/utils"
import type { OrderSong } from "@/pages/show/setlist/running-order"
import type { Direction } from "@/lib/swipe"
import type { Surface } from "@/pages/show/stage/stage-sheet"
import { useTexts } from "@/texts"

const EDGE =
  "min-h-20 landscape:max-lg:min-h-16 pb-[env(safe-area-inset-bottom)] focus-visible:-outline-offset-4"

/** What comes after this song, printed in its own ink. The whole bar is the button. */
export function NextBar({
  label,
  current,
  next,
  canGoBack,
  surface,
  onTurn,
  nextRef,
}: {
  label: string
  current: OrderSong
  next: OrderSong | undefined
  canGoBack: boolean
  surface: Surface
  onTurn: (direction: Direction) => void
  nextRef: Ref<HTMLButtonElement>
}) {
  const t = useTexts()
  const colour = surface === "colour"
  return (
    <div
      data-ink={current.cover.ink}
      className={cn(
        "relative z-10 flex shrink-0 border-t",
        colour ? "border-on-ink/25" : "bg-(--stage-dim)"
      )}
    >
      <button
        type="button"
        aria-label={t.music.previousSong}
        aria-disabled={!canGoBack}
        onClick={() => onTurn(-1)}
        className={cn(
          EDGE,
          "flex w-[min(5rem,24vw)] shrink-0 items-center justify-center border-r aria-disabled:cursor-default aria-disabled:[&>svg]:opacity-35",
          colour &&
            "border-on-ink/25 bg-[color-mix(in_oklab,var(--ink),black_12%)] text-on-ink [--ring:var(--on-ink)]"
        )}
      >
        <ChevronLeft className="size-9" aria-hidden="true" />
      </button>
      <button
        ref={nextRef}
        type="button"
        data-ink={next?.cover.ink}
        aria-disabled={!next}
        onClick={() => onTurn(1)}
        className={cn(
          EDGE,
          "grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 pr-[max(1.25rem,env(safe-area-inset-right))] pl-4 text-left aria-disabled:cursor-default sm:pr-8 @max-3xs:grid-cols-[minmax(0,1fr)] @max-3xs:py-2",
          colour &&
            (next
              ? "ink-field"
              : "bg-[color-mix(in_oklab,var(--ink),black_12%)] text-on-ink")
        )}
      >
        <span className="min-w-0">
          <span
            className={cn("block truncate", !colour && "text-muted-foreground")}
          >
            {label}
          </span>
          {next && (
            <span
              className={cn(
                "block truncate font-poster text-[clamp(1.375rem,0.9rem+1.8vmin,2.25rem)] leading-[1.15] whitespace-nowrap! @max-3xs:line-clamp-2 @max-3xs:whitespace-normal!",
                !colour && "text-ink-text"
              )}
            >
              {next.title}
            </span>
          )}
        </span>
        {next && (
          <span className="grid justify-items-end @max-3xs:justify-items-start">
            {(next.tone || next.toneChange) && (
              <ToneShift
                from={next.tone}
                to={next.toneChange}
                className="text-[clamp(1.5rem,1rem+1.8vmin,2.25rem)] leading-tight"
              />
            )}
            {/* Whoever counts in needs it during the last bars. On a phone the title needs the room. */}
            <TempoMark
              tempo={next.tempo}
              meter={next.meter}
              className="font-semibold max-sm:hidden"
            />
          </span>
        )}
      </button>
    </div>
  )
}
