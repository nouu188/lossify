import type { Meter } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { rhythmOf } from "@/contracts/logic"
import { audioOutput, releaseAudio } from "@/lib/audio"

export interface Pace {
  tempo: number
  meter: Meter | null
}

/** One click. In 6/8 every beat has three; `click` 0 is the beat itself. All count from 0. */
export interface Click {
  bar: number
  beat: number
  click: number
  /** Seconds on the clock of the run. */
  at: number
}

/** A click at the moment it is shown. */
export interface HeardClick extends Click {
  /** Seconds since it was heard: a busy page, or one that was hidden, shows it late. */
  late: number
}

/** Puts a click on show; null is the metronome at rest. */
export type ShowClick = (click: HeardClick | null) => void

const clickSec = ({ tempo, meter }: Pace) =>
  60 / tempo / rhythmOf(meter).clicksPerBeat

/** The click after this one. */
export function clickAfter(last: Click, pace: Pace): Click {
  const { beats, clicksPerBeat } = rhythmOf(pace.meter)
  const at = last.at + clickSec(pace)
  if (last.click + 1 < clicksPerBeat)
    return { ...last, click: last.click + 1, at }
  if (last.beat + 1 < beats)
    return { bar: last.bar, beat: last.beat + 1, click: 0, at }
  return { bar: last.bar + 1, beat: 0, click: 0, at }
}

/**
 * Where the count goes on when the pace changes after `last`. Somebody who holds "Faster" must not lose a beat: one
 * that would be over already comes at once. Only the small clicks inside a beat are dropped.
 */
export function clickAfterChange(
  last: Click,
  from: Pace,
  to: Pace,
  now: number
): Click {
  const sameClicks =
    rhythmOf(from.meter).clicksPerBeat === rhythmOf(to.meter).clicksPerBeat
  // Another kind of beat has other clicks in it: count from where this beat began.
  const base = sameClicks
    ? last
    : { ...last, click: 0, at: last.at - last.click * clickSec(from) }
  let next = clickAfter(base, to)
  while (next.click > 0 && next.at < now) next = clickAfter(next, to)
  return next.at < now ? { ...next, at: now + 0.01 } : next
}

/**
 * The clicks due before `until`, and the first one after it. Clicks that are already over are dropped, not
 * played in a burst: after a pause of the computer the count goes on where it would be.
 */
export function clicksDue(
  next: Click,
  pace: Pace,
  now: number,
  until: number
): { due: Click[]; next: Click } {
  const due: Click[] = []
  while (next.at < until) {
    if (next.at >= now) due.push(next)
    next = clickAfter(next, pace)
  }
  return { due, next }
}

/**
 * Clicks are handed to the audio clock this long ahead. A page that opens a large form can stand still for more
 * than half a second, and browsers wake a hidden page only once a second: neither may leave a hole in the count.
 */
const AHEAD_SEC = 1.6
const WAKE_MS = 200
/** From the start to the first beat. */
export const FIRST_CLICK_SEC = 0.08
const REFUSED_MS = 1500

/** null when the browser refuses. Some say no, others never answer. */
function answerOf<T>(asked: Promise<T>): Promise<T | null> {
  const noAnswer = new Promise<null>((resolve) =>
    window.setTimeout(resolve, REFUSED_MS, null)
  )
  return Promise.race([asked.catch(() => null), noAnswer])
}

/** Hands one click to the audio clock. Answers with the way to take it back. */
function sound(
  output: AudioContext,
  into: AudioNode,
  { beat, click, at }: Click
): () => void {
  const [frequency, level] =
    click > 0 ? [880, 0.16] : beat > 0 ? [1175, 0.42] : [1760, 0.62]
  const oscillator = new OscillatorNode(output, { type: "triangle", frequency })
  const gain = new GainNode(output, { gain: 0 })
  oscillator.frequency.setValueAtTime(frequency, at)
  oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.7, at + 0.03)
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(level, at + 0.001)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05)
  oscillator.connect(gain).connect(into)
  oscillator.start(at)
  oscillator.stop(at + 0.06)
  return () => gain.disconnect()
}

/** A click that was handed over and is not shown yet. */
interface Planned extends Click {
  takeBack?: () => void
}

export interface Run {
  changePace(pace: Pace): void
  /** With or without sound: the count goes on where it is. */
  changeSound(audible: boolean): void
  stop(): void
}

/**
 * Starts counting. `onClick` is called when a click is heard, or would be: earphones without a cable are
 * late, and the picture waits for them. Without sound no audio is opened at all. Sound that the browser refuses,
 * now or in the middle, does not stop the count: `onRefused` tells, and it goes on in silence.
 */
export function startMetronome(
  pace: Pace,
  {
    audible,
    onClick,
    onRefused,
  }: {
    audible: boolean
    onClick: (click: HeardClick) => void
    onRefused?: () => void
  }
): Run {
  /** What is heard sets the time. In silence there is none, and the page's clock does it. */
  let output: AudioContext | null = null
  let speaker: GainNode | null = null
  const now = () => output?.currentTime ?? performance.now() / 1000
  const heard = () => now() - (output?.outputLatency ?? 0)

  let next: Click = { bar: 0, beat: 0, click: 0, at: 0 }
  let last: Click | null = null
  let planned: Planned[] = []
  /** 0 until the first beat is planned, which waits for the audio to open. */
  let timer = 0
  let frame = 0
  let stopped = false

  const schedule = () => {
    if (!timer) return
    const step = clicksDue(next, pace, heard(), now() + AHEAD_SEC)
    next = step.next
    // Nothing is shown while the page is hidden: of all that is over, only the last click matters.
    const over = planned.findLastIndex((click) => click.at <= heard())
    planned = [
      ...planned.slice(Math.max(over, 0)),
      ...step.due.map((click) => ({
        ...click,
        takeBack: output && speaker ? sound(output, speaker, click) : undefined,
      })),
    ]
  }
  /** What is planned but not due yet. */
  const takeBack = () => {
    const due = planned.filter((click) => click.at <= now())
    const early = planned.slice(due.length)
    early.forEach((click) => click.takeBack?.())
    next = early[0] ?? next
    planned = due
  }
  const show = () => {
    const over = planned.filter((click) => click.at <= heard())
    if (over.length > 0) {
      planned = planned.slice(over.length)
      last = over[over.length - 1]
      onClick({ ...last, late: heard() - last.at })
    }
    frame = requestAnimationFrame(show)
  }

  /** Goes on by another clock in the middle of the count. */
  const moveTo = (to: AudioContext | null) => {
    takeBack()
    const was = heard()
    if (output) {
      output.removeEventListener("statechange", wake)
      // Also silences what is due already.
      speaker?.disconnect()
      releaseAudio()
    }
    output = to
    speaker = to && new GainNode(to)
    if (to) speaker?.connect(to.destination)
    to?.addEventListener("statechange", wake)
    const shift = heard() - was
    const moved = (click: Click) => ({ ...click, at: click.at + shift })
    next = moved(next)
    last = last && moved(last)
    planned = planned.map(moved)
    schedule()
  }
  const changeSound = async (wanted: boolean) => {
    audible = wanted
    if (!audible) return moveTo(null)
    const opened = await answerOf(audioOutput())
    // It was stopped or muted while the audio opened, or the browser said no.
    if (!opened || stopped || !audible) releaseAudio()
    else moveTo(opened)
    if (!opened && !stopped && audible) onRefused?.()
  }
  /** A phone call, the lock screen or pulled earphones stop the audio clock. */
  const wake = async () => {
    const asleep = output
    if (!asleep || asleep.state === "running" || document.hidden) return
    const awake = await answerOf(asleep.resume().then(() => true))
    if (awake || output !== asleep) return
    moveTo(null)
    onRefused?.()
  }

  const begin = () => {
    if (stopped) return
    next = { ...next, at: now() + FIRST_CLICK_SEC }
    timer = window.setInterval(schedule, WAKE_MS)
    frame = requestAnimationFrame(show)
    document.addEventListener("visibilitychange", wake)
    schedule()
  }
  if (audible) void changeSound(true).then(begin)
  else begin()

  return {
    changePace: (changed) => {
      if (changed.tempo === pace.tempo && changed.meter === pace.meter) return
      takeBack()
      const base = planned.at(-1) ?? last
      if (base) next = clickAfterChange(base, pace, changed, now())
      pace = changed
      schedule()
    },
    changeSound: (wanted) => void changeSound(wanted),
    stop: () => {
      stopped = true
      window.clearInterval(timer)
      timer = 0
      cancelAnimationFrame(frame)
      document.removeEventListener("visibilitychange", wake)
      moveTo(null)
    },
  }
}

/** Longer than one beat at the slowest tempo. */
export const TAP_PAUSE_MS = 2200
/** Sooner than one beat at the fastest: a finger that bounced. */
const TAP_BOUNCE_MS = 200
const TAPS_KEPT = 9

/** Milliseconds from one tap to the next, evened out over all of them. null until there are two. */
const beatOfTaps = (taps: number[]) =>
  taps.length < 2 ? null : (taps[taps.length - 1] - taps[0]) / (taps.length - 1)

/** Tapping along: add this tap to the ones before it. After a pause, or a beat left out, a new count begins. */
export function addTap(taps: number[], at: number): number[] {
  const last = taps.at(-1)
  if (last === undefined) return [at]
  const gap = at - last
  if (gap < TAP_BOUNCE_MS) return taps
  const beat = beatOfTaps(taps)
  if (gap > TAP_PAUSE_MS || (beat && gap > 1.8 * beat)) return [at]
  return [...taps, at].slice(-TAPS_KEPT)
}

export function tempoOfTaps(taps: number[]): number | null {
  const beat = beatOfTaps(taps)
  return beat && clampTempo(60_000 / beat)
}

export const clampTempo = (tempo: number): number =>
  Math.min(LIMITS.tempoMax, Math.max(LIMITS.tempoMin, Math.round(tempo)))
