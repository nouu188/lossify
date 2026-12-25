import { formatLength } from "@/lib/duration"
import type { Loop, Section } from "@/pages/song/practice/loop"
import { useTexts } from "@/texts"

const percent = (value: number, duration: number) =>
  `${(100 * value) / Math.max(duration, 1)}%`

/** Position in the song: a native slider, with the marked parts as ticks and the repeated passage filled in. */
export function ProgressSlider({
  time,
  duration,
  sections,
  loop,
  disabled,
  onSeek,
}: {
  time: number
  duration: number
  sections: Section[]
  loop: Loop | null
  disabled: boolean
  onSeek: (seconds: number) => void
}) {
  const { practice } = useTexts("show")
  return (
    <div className="flex items-center gap-3 text-sm font-medium">
      <span className="w-10 text-right">{formatLength(time)}</span>
      <div className="relative h-8 flex-1">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-on-ink/25"
        >
          <div
            className="absolute inset-y-0 left-0 bg-on-ink"
            style={{ width: percent(time, duration) }}
          />
          {loop && (
            <div
              className="absolute inset-y-0 bg-pop"
              style={{
                left: percent(loop.start, duration),
                width: percent(
                  (loop.end ?? Math.max(time, loop.start)) - loop.start,
                  duration
                ),
              }}
            />
          )}
        </div>
        {sections.map(
          (section) =>
            section.start > 0 && (
              <span
                key={section.id}
                aria-hidden="true"
                className="absolute top-1/2 h-3.5 w-0.5 -translate-1/2 bg-on-ink"
                style={{ left: percent(section.start, duration) }}
              />
            )
        )}
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.floor(duration))}
          step={1}
          value={Math.floor(time)}
          disabled={disabled}
          onChange={(event) => onSeek(Number(event.target.value))}
          aria-label={practice.position}
          aria-valuetext={practice.positionOf({
            time: formatLength(time),
            length: formatLength(duration),
          })}
          className="ink-range absolute inset-0 size-full"
        />
      </div>
      <span className="w-10">{duration > 0 ? formatLength(duration) : ""}</span>
    </div>
  )
}
