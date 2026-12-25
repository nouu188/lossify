import type { Meter } from "@/contracts/api"
import { rhythmOf } from "@/contracts/logic"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"
import type { Wrap } from "@/texts/say"

/** A quarter note, dotted in 6/8 and 12/8. Drawn, because few typefaces have it. */
function BeatNote({ dotted }: { dotted: boolean }) {
  return (
    <svg
      viewBox={dotted ? "0 0 14 24" : "0 0 10 24"}
      fill="currentColor"
      aria-hidden="true"
      className="h-[1em] w-auto shrink-0"
    >
      <ellipse
        cx="4.6"
        cy="20"
        rx="4.5"
        ry="3.3"
        transform="rotate(-20 4.6 20)"
      />
      <rect x="7.3" y="1" width="1.5" height="18.5" />
      {dotted && <circle cx="12.2" cy="19.4" r="1.6" />}
    </svg>
  )
}

const spoken: Wrap = (words) => <span className="sr-only">{words}</span>

/** How fast a song goes, as it stands above the first bar of a song sheet: "♩ = 92", then "4/4". */
export function TempoMark({
  tempo,
  meter,
  className,
}: {
  tempo: number | null
  meter: Meter | null
  className?: string
}) {
  const t = useTexts()
  if (tempo === null && meter === null) return null
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-[0.6em] whitespace-nowrap",
        className
      )}
    >
      {tempo !== null && (
        <span className="inline-flex items-baseline gap-[0.3em]">
          <BeatNote dotted={rhythmOf(meter).clicksPerBeat === 3} />
          <span aria-hidden="true">=</span>
          {t.music.tempoMark({ tempo, spoken })}
        </span>
      )}
      {meter !== null && <span>{t.music.meterMark({ meter, spoken })}</span>}
    </span>
  )
}
