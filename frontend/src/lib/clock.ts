const pad = (n: number) => String(n).padStart(2, "0")

/** Midnight as the end of something: the clock says "00:00", which would be before it began. */
export const endHm = (hm: string) => (hm === "00:00" ? "24:00" : hm)

const minutesOf = (hm: string) => {
  const [hours, minutes] = hm.split(":").map(Number)
  return hours * 60 + minutes
}

/** On one day: below zero when the end comes first. */
export const minutesBetweenHm = (start: string, end: string) =>
  minutesOf(end) - minutesOf(start)

/**
 * Options for a 24-hour clock field: every half hour from "00:00" to "23:30", or every `minutes`, plus "24:00" (the
 * end of the day) when `includeMidnight` is set. A `current` value between them (an older slot, a 15-minute best time)
 * is kept so the field never shows a value it cannot display.
 */
export function timeOptions(
  opts: {
    includeMidnight?: boolean
    minutes?: 15 | 30
    current?: string | null
  } = {}
): string[] {
  const { minutes = 30 } = opts
  const steps = Array.from(
    { length: (24 * 60) / minutes },
    (_, i) =>
      `${pad(Math.floor((i * minutes) / 60))}:${pad((i * minutes) % 60)}`
  )
  if (opts.includeMidnight) steps.push("24:00")
  const current = opts.current ?? ""
  if (/^\d{2}:\d{2}$/.test(current) && !steps.includes(current))
    steps.push(current)
  return steps.sort()
}

/** 0 to 24. "2" and "1" are only hours with a sign after them: "2:30". Without one they begin another: "21". */
const HOUR = "2[0-4]|[01]\\d|[3-9]|[0-2](?=\\D)"
/** An hour, perhaps a sign, perhaps minutes: also while it is not complete yet. */
const TYPED = new RegExp(`^(${HOUR}|[0-2]$)(?:\\D|\\D?([0-5][05]?))?$`)
const WHOLE = new RegExp(`^(?:${HOUR})(?:\\D?[0-5][05])?$`)

/**
 * What has been typed with one more key. Once that is no time any more, a new one has begun behind a whole one: after
 * "18" somebody goes on with "1930", and the first "1" was no minute. What fits nowhere is forgotten.
 */
export function typeOn(typed: string, key: string): string {
  if (key === "Backspace") return typed.slice(0, -1)
  const all = typed + key
  if (TYPED.test(all)) return all
  const tails = [...all].map((_, i) => all.slice(i + 1))
  return (
    tails.find(
      (tail, i) =>
        WHOLE.test(all.slice(0, i + 1)) &&
        TYPED.test(tail) &&
        (tail.length === 1 || /^(2[0-4]|[01]\d)/.test(tail))
    ) ?? ""
  )
}

/** From here on it is another time, and not the one that somebody meant. */
const TOO_FAR_MINUTES = 15

/**
 * Which of the times somebody means who types "19", "1930", "19:30", "19h30" or "9": that one, or the one next to it.
 * null when there is none, and while it can still become anything: "1" is not one o'clock but the beginning of "19".
 */
export function findTime(times: string[], typed: string): string | null {
  const [, hours, minutes = ""] = TYPED.exec(typed) ?? []
  if (!hours || /^[0-2]$/.test(typed)) return null
  const hm = `${pad(Number(hours))}:${minutes.padEnd(2, "0")}`
  // Where midnight is an end, people type it as "0:00" too.
  const wanted =
    times.includes("24:00") && !times.includes("00:00") ? endHm(hm) : hm
  const distance = (time: string) => Math.abs(minutesBetweenHm(wanted, time))
  const [closest] = times.toSorted((a, b) => distance(a) - distance(b))
  return closest && distance(closest) < TOO_FAR_MINUTES ? closest : null
}
