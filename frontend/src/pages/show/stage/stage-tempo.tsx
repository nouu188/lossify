import { Play } from "lucide-react"

import { BeatSwing } from "@/components/shared/beat-swing"
import { TempoMark } from "@/components/shared/tempo-mark"
import type { Meter } from "@/contracts/api"
import { useMetronome } from "@/hooks/use-metronome"
import { cn } from "@/lib/utils"
import type { Surface } from "@/pages/show/stage/stage-sheet"
import { useTexts } from "@/texts"

/** Never wider than the song's column, also in 12/8 and with large text. */
const SIZE =
  "text-[min(clamp(1.625rem,8.5cqmin,4rem),var(--w)/11.7)] leading-[1.1] font-semibold"

/**
 * The tempo as it stands on the song sheet. A touch turns it into the beat, in the same place: the pill grows to the
 * right, over room that is kept for it, and nothing else moves. Always silent: a phone must never click in front of an
 * audience.
 */
export function StageTempo({
  tempo,
  meter,
  surface,
}: {
  tempo: number | null
  meter: Meter | null
  surface: Surface
}) {
  const { stage: t } = useTexts("show")
  const pace = { tempo: tempo ?? 0, meter }
  const { running, picture, status, start, stop } = useMetronome(pace)
  if (tempo === null)
    return <TempoMark tempo={null} meter={meter} className={SIZE} />

  return (
    <div className={cn(SIZE, "grid *:col-start-1 *:row-start-1")}>
      <button
        type="button"
        aria-pressed={running}
        // Keeps the focus where it was: a pedal that sends a space must turn the page, not stop the beat.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (running ? stop() : start(false))}
        className={cn(
          "flex min-h-11 touch-manipulation items-center gap-[0.4em] rounded-full border border-current/35 pr-[0.6em] pl-[0.5em]",
          !running && "justify-self-start"
        )}
      >
        <span className={cn("contents", running && "*:opacity-0")}>
          <Play
            className="size-[0.5em] shrink-0 fill-current"
            aria-hidden="true"
          />
          <TempoMark tempo={tempo} meter={meter} />
        </span>
        <span className="sr-only">{t.showBeat}</span>
      </button>
      <BeatSwing
        ref={picture}
        pace={pace}
        className={cn(
          "pointer-events-none px-[0.3em] text-[0.85em]",
          surface === "colour"
            ? "[--paper:var(--ink)]"
            : "text-ink-text [--paper:var(--stage-dim)]",
          !running && "opacity-0"
        )}
      />
      <span role="status" className="sr-only">
        {status}
      </span>
    </div>
  )
}
