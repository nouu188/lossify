import { Play, Square } from "lucide-react"
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react"

import { BeatSwing } from "@/components/shared/beat-swing"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { LIMITS } from "@/contracts/constants"
import { rhythmOf } from "@/contracts/logic"
import { useDelayed } from "@/hooks/use-delayed"
import { useMetronome } from "@/hooks/use-metronome"
import { useStoredOptions } from "@/hooks/use-stored-options"
import { useWakeLock } from "@/hooks/use-wake-lock"
import { clampTempo, FIRST_CLICK_SEC, type Pace } from "@/lib/metronome"
import { cn } from "@/lib/utils"
import { MeterSelect } from "@/pages/song/meter-select"
import { TapButton } from "@/pages/song/tap-button"
import { useTexts } from "@/texts"

const SETTLE_MS = 900

export interface MetronomeControl {
  stop(): void
  /** Puts the focus on the button that starts and stops it. */
  focus(): void
}

/**
 * Something to see and hear the tempo with. In one column the fan would push the cast a whole screen down, so it stays
 * folded behind a button, which then starts and stops it: whoever hears clicks finds the way to stop them under the
 * same finger.
 */
export function Metronome({
  ref,
  children,
  pace,
  tapFirst,
  onChange,
  onTap,
  onSound,
}: {
  ref?: Ref<MetronomeControl>
  /** Stands in front of that button. */
  children: ReactNode
  pace: Pace
  /** Nobody knows the tempo yet: tapping is what helps. */
  tapFirst: boolean
  onChange: (part: Partial<Pace>) => void
  onTap: (tempo: number) => void
  /** The clicks begin to sound: whatever else plays has to stop. */
  onSound: () => void
}) {
  const t = useTexts("show")
  const words = t.song.metronome
  const [{ sound }, setOptions] = useStoredOptions("Lossify.metronome.v1", {
    sound: true,
  })
  const { running, picture, refused, status, start, stop, changeSound } =
    useMetronome(pace)
  /** Somebody taps over the running count, which waits: two pulses that do not match help nobody. */
  const [waiting, setWaiting] = useState<object | null>(null)
  const on = running || waiting !== null
  const [unfolded, setUnfolded] = useState(false)
  useWakeLock(on)

  const begin = () => {
    setWaiting(null)
    setUnfolded(true)
    if (sound) onSound()
    start(sound)
  }
  const end = () => {
    setWaiting(null)
    stop()
  }
  const goOn = useEffectEvent(begin)
  useEffect(() => {
    if (!waiting) return
    // Two beats after the last tap, so the count begins again on the beat of the taps.
    const twoBeats = 120_000 / pace.tempo - FIRST_CLICK_SEC * 1000
    const timer = window.setTimeout(() => goOn(), twoBeats)
    return () => window.clearTimeout(timer)
  }, [waiting, pace.tempo])

  const switchSound = (sound: boolean) => {
    setOptions({ sound })
    if (running && sound) onSound()
    changeSound(sound)
  }
  const step = (by: number) => onChange({ tempo: clampTempo(pace.tempo + by) })

  const opener = useRef<HTMLButtonElement>(null)
  const startButton = useRef<HTMLButtonElement>(null)
  useImperativeHandle(ref, () => ({
    stop: end,
    // One of the two is there to take it.
    focus: () =>
      [opener, startButton].forEach((button) =>
        button.current?.focus({ preventScroll: true })
      ),
  }))
  const id = useId()
  /** Said once a held button or a round of taps has come to rest. */
  const settled = useDelayed(pace.tempo, SETTLE_MS)
  const { beats, clicksPerBeat } = rhythmOf(pace.meter)

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
        {children}
        <Button
          ref={opener}
          variant="outline"
          className="touch-manipulation lg:hidden"
          onClick={() => {
            if (on) end()
            // Without a tempo it opens in silence: tapping is what helps.
            else if (tapFirst && !unfolded) setUnfolded(true)
            else begin()
          }}
        >
          {on
            ? words.stopIt
            : tapFirst && !unfolded
              ? words.open
              : words.startIt}
        </Button>
      </div>
      <div className={cn("@container mt-5", !unfolded && "max-lg:hidden")}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-8 gap-y-6 @lg:grid-cols-[12rem_minmax(0,1fr)] @xl:grid-cols-[15rem_minmax(0,1fr)]">
          {/* The numbers take their size from the fan above them: twelve marks in 12/8 are just as wide. */}
          <div className="@container mx-auto w-full max-w-72">
            <BeatSwing
              ref={picture}
              fan
              pace={pace}
              className="gap-3 text-[min(1.625rem,9.9cqw)] text-ink-text [--paper:var(--background)]"
            />
          </div>
          <div className="mx-auto grid w-full max-w-96 grid-cols-[minmax(0,1fr)] gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <StepButton onStep={() => step(-1)}>{words.slower}</StepButton>
              <TempoInput
                tempo={pace.tempo}
                onTempo={(tempo) => onChange({ tempo })}
              />
              <StepButton onStep={() => step(1)}>{words.faster}</StepButton>
            </div>
            <div className="grid gap-2 *:h-14 *:touch-manipulation *:px-3 *:text-base lg:grid-cols-2">
              <Button
                ref={startButton}
                variant={tapFirst ? "outline" : "default"}
                onClick={on ? end : begin}
                className="max-lg:hidden"
              >
                {on ? (
                  <Square className="fill-current" aria-hidden="true" />
                ) : (
                  <Play className="fill-current" aria-hidden="true" />
                )}
                {on ? words.stop : words.start}
              </Button>
              <TapButton
                variant={tapFirst ? "default" : "outline"}
                onTap={() => {
                  if (!on) return
                  stop()
                  setWaiting({})
                }}
                onTempo={onTap}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm font-semibold">
              <label
                htmlFor={`${id}-sound`}
                className="flex min-h-11 cursor-pointer items-center gap-2"
              >
                {words.sound}
                <Switch
                  id={`${id}-sound`}
                  checked={sound}
                  onCheckedChange={switchSound}
                />
              </label>
              <span className="flex flex-wrap items-center gap-2">
                <label htmlFor={`${id}-meter`}>{words.meter}</label>
                <MeterSelect
                  id={`${id}-meter`}
                  empty="4/4"
                  value={pace.meter}
                  onChange={(meter) => onChange({ meter })}
                  className="w-22"
                />
              </span>
            </div>
          </div>
        </div>
        <p role="status" className="sr-only">
          {status}
        </p>
        <p aria-live="polite" className="sr-only">
          {t.song.tempo.withUnit(settled)}
        </p>
        {refused && (
          <p role="alert" className="mt-4 text-pretty">
            {words.soundRefused}
          </p>
        )}
        {pace.meter && clicksPerBeat === 3 && (
          <p className="mt-4 text-sm text-pretty text-muted-foreground">
            {words.threeClicks({ meter: pace.meter, beats })}
          </p>
        )}
      </div>
    </>
  )
}

const HOLD_MS = 400
const REPEAT_MS = 70

/** One step per press, counted on release so that scrolling from here changes nothing; holding it goes on. */
function StepButton({
  onStep,
  children,
}: {
  onStep: () => void
  children: ReactNode
}) {
  const timer = useRef(0)
  /** The steps of a held button are done: its release is not one more. */
  const repeated = useRef(false)
  const step = useEffectEvent(onStep)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!held) return
    const repeat = () => {
      repeated.current = true
      step()
      timer.current = window.setTimeout(repeat, REPEAT_MS)
    }
    timer.current = window.setTimeout(repeat, HOLD_MS)
    return () => window.clearTimeout(timer.current)
  }, [held])
  const release = () => setHeld(false)

  return (
    <Button
      variant="outline"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        repeated.current = false
        setHeld(true)
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      // A long press opens a menu on some phones.
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.detail === 0 || !repeated.current) onStep()
      }}
      className="h-12 min-w-20 touch-manipulation px-3 @max-[16rem]:min-w-0 @max-[16rem]:flex-1 @max-[16rem]:px-0"
    >
      {children}
    </Button>
  )
}

/** How far a finger moves before it means dragging, and then for one step more. */
const DRAG_FROM_PX = 8
const DRAG_STEP_PX = 4

/**
 * The number itself, to type over or to drag: left is slower and right is faster, like the buttons beside it. It is
 * as wide as three digits, so those stay in place.
 */
function TempoInput({
  tempo,
  onTempo,
}: {
  tempo: number
  onTempo: (tempo: number) => void
}) {
  const t = useTexts("show")
  /** What is being typed, which may not be a tempo yet. */
  const [text, setText] = useState<string | null>(null)
  const typed = Number(text ?? Number.NaN)
  const finish = () => {
    if (text?.trim() && !Number.isNaN(typed)) onTempo(clampTempo(typed))
    setText(null)
  }
  const drag = useRef<{ x: number; tempo: number; moved: boolean }>(null)
  const move = (event: PointerEvent<HTMLInputElement>) => {
    const from = drag.current
    if (!from) return
    const way = event.clientX - from.x
    if (!from.moved) {
      if (Math.abs(way) < DRAG_FROM_PX) return
      from.moved = true
      event.currentTarget.setPointerCapture?.(event.pointerId)
      // A press with the mouse has already begun to select the number for typing.
      event.currentTarget.blur()
    }
    onTempo(clampTempo(from.tempo + Math.round(way / DRAG_STEP_PX)))
  }
  const drop = () => {
    drag.current = null
  }
  const id = useId()
  return (
    <div className="grid flex-1 justify-items-center @max-[16rem]:order-first @max-[16rem]:basis-full">
      <input
        id={id}
        role="spinbutton"
        inputMode="numeric"
        autoComplete="off"
        aria-valuenow={tempo}
        aria-valuemin={LIMITS.tempoMin}
        aria-valuemax={LIMITS.tempoMax}
        value={text ?? tempo}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          drag.current = { x: event.clientX, tempo, moved: false }
        }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
        // Otherwise the browser takes the selected digits along instead.
        onDragStart={(event) => event.preventDefault()}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setText(event.target.value)
          const next = Number(event.target.value)
          if (next === clampTempo(next)) onTempo(next)
        }}
        onBlur={finish}
        onKeyDown={(event) => {
          const by = { ArrowUp: 1, ArrowDown: -1 }[event.key]
          if (event.key === "Enter") finish()
          if (!by) return
          event.preventDefault()
          setText(null)
          onTempo(clampTempo(tempo + by))
        }}
        className="w-full max-w-[2em] cursor-ew-resize touch-pan-y rounded-lg bg-transparent text-center font-poster text-7xl leading-[1.1] outline-offset-0 hover:bg-muted"
      />
      <label htmlFor={id} className="text-center text-sm text-muted-foreground">
        {t.song.tempo.unit()}
      </label>
    </div>
  )
}
