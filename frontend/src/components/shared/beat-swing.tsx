import { useImperativeHandle, useState, type Ref } from "react"

import { rhythmOf } from "@/contracts/logic"
import type { HeardClick, Pace, ShowClick } from "@/lib/metronome"
import { cn } from "@/lib/utils"

/** How far the note leans at the end of its swing. On the fan: the middle of the last fold. */
const REACH_DEG = { fan: 58, hanging: 38 }
/** The arm speeds up and slows down like a pendulum. */
const PENDULUM = "cubic-bezier(0.37, 0, 0.63, 1)"

/** A paper fan with eight folds, opened to 58 degrees on each side. */
const APEX = { x: 146, y: 174 }
const rim = (fold: number) => {
  const angle = ((fold - 4) * 14.5 * Math.PI) / 180
  const x = APEX.x + 172 * Math.sin(angle)
  const y = APEX.y - 172 * Math.cos(angle)
  return `${x.toFixed(1)} ${y.toFixed(1)}`
}
const FAN = `M${APEX.x} ${APEX.y}${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((fold) => `L${rim(fold)}`).join("")}Z`
const SHADED_FOLDS = [0, 2, 4, 6]
  .map((fold) => `M${APEX.x} ${APEX.y}L${rim(fold)}L${rim(fold + 1)}Z`)
  .join("")

function Fan() {
  return (
    <svg viewBox="0 0 292 176" className="absolute inset-0 size-full">
      <path d={FAN} fill="var(--ink)" />
      <path d={SHADED_FOLDS} fill="color-mix(in srgb, var(--ink), black 9%)" />
    </svg>
  )
}

/** Its head is the rivet of the fan. */
function FanNote() {
  return (
    <svg viewBox="0 0 34 160" className="size-full overflow-visible">
      <ellipse
        cx="17"
        cy="144"
        rx="14.5"
        ry="10.5"
        transform="rotate(-24 17 144)"
        fill="currentColor"
      />
      <path
        d="M28.4 139L18 10"
        stroke="currentColor"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Hangs from the end of its stem, so the heavy head is what moves: that can be read from a music stand. */
function HangingNote() {
  return (
    <svg viewBox="0 0 48 88" className="size-full overflow-visible">
      <ellipse
        cx="20"
        cy="71"
        rx="20"
        ry="14.5"
        transform="rotate(-24 20 71)"
        fill="currentColor"
      />
      <path
        d="M34.5 65L25 6"
        stroke="currentColor"
        strokeWidth="9.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Where the note goes next. Every beat sends it to the other side, so it never jumps, also when one was missed. */
function useSwing(click: HeardClick | null, pace: Pace) {
  const beat = click && `${click.bar}.${click.beat}`
  const [swing, setSwing] = useState({ beat, side: 0, seconds: 0 })
  if (swing.beat !== beat) {
    const { clicksPerBeat } = rhythmOf(pace.meter)
    const left = click ? 1 - click.click / clicksPerBeat : 0
    setSwing({
      beat,
      side: click ? (swing.side === 1 ? -1 : 1) : 0,
      // What is left of the beat: the note arrives with the next click, however late this one was shown.
      seconds: click
        ? Math.max(0.05, (60 / pace.tempo) * left - click.late)
        : 0,
    })
  }
  return swing
}

/**
 * The beat to look at: a quarter note that swings from side to side and arrives exactly on the beat, so people see
 * the next one coming, and the beats as numbers, the first one stronger. In 6/8 two dots follow every number.
 * Sized by its font size, printed in the text colour. `--paper` is the colour behind it.
 */
export function BeatSwing({
  ref,
  pace,
  fan = false,
  className,
}: {
  /** Shows a click. It renders with every one, so nothing else belongs in here. */
  ref: Ref<ShowClick>
  pace: Pace
  /** Puts a fan in the cover's ink behind the note, and the numbers under it. */
  fan?: boolean
  className?: string
}) {
  const [click, setClick] = useState<HeardClick | null>(null)
  useImperativeHandle(ref, () => setClick, [])
  const { side, seconds } = useSwing(click, pace)
  const { beats, clicksPerBeat } = rhythmOf(pace.meter)

  return (
    <div
      aria-hidden="true"
      className={cn("flex items-center", fan && "flex-col", className)}
    >
      <div
        className={cn(
          "relative shrink-0",
          fan ? "aspect-[292/176] w-full" : "h-[2.2em] w-[2.9em]"
        )}
      >
        {fan && <Fan />}
        {/* An element of its own: the browser then moves it without waiting for a busy page. */}
        <span
          className={cn(
            "absolute transition-[rotate] motion-reduce:rotate-0!",
            fan
              ? "top-[3.4%] left-[44.2%] h-[90.9%] w-[11.65%] origin-[50%_90%] text-on-ink"
              : "top-[4%] left-[0.88em] h-[92%] w-[1.1em] origin-[52%_6%]"
          )}
          style={{
            rotate: `${side * (fan ? REACH_DEG.fan : REACH_DEG.hanging)}deg`,
            transitionDuration: side ? `${seconds}s` : "var(--duration-spring)",
            transitionTimingFunction: side ? PENDULUM : "var(--ease-spring)",
          }}
        >
          {fan ? <FanNote /> : <HangingNote />}
        </span>
      </div>
      <span className="flex items-center">
        {Array.from({ length: beats }, (_, beat) => (
          <span key={beat} className="flex items-center">
            <span
              className={cn(
                "grid h-[1.8em] place-items-center",
                beat === 0 ? "w-[1.65em]" : "w-[1.45em]"
              )}
            >
              <span
                className={cn(
                  "grid size-[1.3em] place-items-center rounded-full font-poster leading-none",
                  beat === 0 && "text-[1.25em]",
                  click?.beat === beat && "bg-current"
                )}
              >
                <span
                  className={
                    click?.beat === beat ? "text-(--paper)" : undefined
                  }
                >
                  {beat + 1}
                </span>
              </span>
            </span>
            {Array.from({ length: clicksPerBeat - 1 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "mx-[0.12em] size-[0.26em] rounded-full border-[0.07em] border-current",
                  click?.beat === beat && click.click === i + 1 && "bg-current"
                )}
              />
            ))}
          </span>
        ))}
      </span>
    </div>
  )
}
