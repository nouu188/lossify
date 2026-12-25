import {
  addDaysYmd,
  coversRange,
  DAY,
  HOUR,
  type Interval,
  MINUTE,
  overlaps,
  todayYmd,
  zoneOffsetMinutes,
} from "@/contracts/logic"
import { mondayOf } from "@/lib/month-grid"

/** On the clock of the club, 17.5 is 17:30 and 24 the end of the day. `FREE_HOURS`: 7 to 22 */
export interface Hours {
  from: number
  to: number
}
export type DayPart = "morning" | "noon" | "afternoon" | "evening"
export interface HourRow extends Hours {
  /** "part" is the heading of its hours. A part of one hour, as noon is, has only that row until its hour is open. */
  kind: "all" | "part" | "hour"
  /** "before" and "after": outside of the hours that are asked for. */
  part: "all" | DayPart | "before" | "after"
}

const PARTS: [DayPart, number, number][] = [
  ["morning", 0, 12],
  ["noon", 12, 13],
  ["afternoon", 13, 18],
  ["evening", 18, 24],
]

/** The parts of the day, as far as they lie in these hours. */
export const partsOf = (hours: Hours): (HourRow & { part: DayPart })[] =>
  PARTS.map(([part, from, to]) => ({
    kind: "part" as const,
    part,
    from: Math.max(from, hours.from),
    to: Math.min(to, hours.to),
  })).filter(({ from, to }) => from < to)

/** Not a heading: an hour, or half of one. */
export const isHour = ({ from, to }: Hours) => to - from <= 1
export const isHalf = ({ from, to }: Hours) => to - from < 1

/** "17", "17:30" */
export function hourName(hour: number) {
  const minutes = Math.round((hour % 1) * 60)
  return `${Math.floor(hour)}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`
}

/**
 * A row for each of `hours`, and for each other hour in which one of `times` lies on these days: nothing is hidden. The
 * hours that are `open` have two, one for each half.
 */
export function hoursOf(
  times: Interval[],
  days: string[],
  hours: Hours,
  timeZone: string,
  open: number[] = []
): HourRow[] {
  const parts = partsOf(hours)
  const rows: HourRow[] = Array.from({ length: 24 }, (_, from) => ({
    kind: "hour",
    part:
      from < hours.from
        ? "before"
        : (parts.find(({ to }) => from < to)?.part ?? "after"),
    from,
    to: from + 1,
  }))
  return rows
    .filter((row) => {
      if (row.part !== "before" && row.part !== "after") return true
      const cells = days.map((ymd) => rangeOf(ymd, row, timeZone))
      return times.some((time) => cells.some((cell) => overlaps(time, cell)))
    })
    .flatMap((row) =>
      open.includes(row.from)
        ? [
            { ...row, to: row.from + 0.5 },
            { ...row, from: row.from + 0.5 },
          ]
        : [row]
    )
}

/** The same hours under their headings, and the whole day above them. */
export function rowsOf(...args: Parameters<typeof hoursOf>): HourRow[] {
  const hours = args[2]
  const rows = hoursOf(...args)
  const under = (part: HourRow["part"]) => rows.filter((r) => r.part === part)
  return [
    { kind: "all", part: "all", ...hours },
    ...under("before"),
    ...partsOf(hours).flatMap((part) => {
      const cells = under(part.part)
      return !isHour(part)
        ? [part, ...cells]
        : cells.length > 1
          ? cells
          : [part]
    }),
    ...under("after"),
  ]
}

/** Another part of the day begins with this row. */
export const beginsPart = (rows: HourRow[], i: number) =>
  i === 0 || rows[i].part !== rows[i - 1].part

/**
 * A stroke stays with what it began on: hours mark hours, headings mark headings of their kind. Noon is among the parts
 * of the day also while its hour is open and it has no heading.
 */
export const isMarkedWith = (first: HourRow, row: HourRow) =>
  isHour(first)
    ? isHour(row)
    : row.kind === first.kind || (first.kind === "part" && row.part === "noon")

/* From the clock on the wall to moments --------------------------------------------------------- */

/** A look at a time zone takes 5 µs on a laptop, and a week asks for the same hours some hundred times. */
const seenDays = new Map<string, number[]>()

/**
 * When it is `hour` o'clock on that day. Where the clock jumps over an hour, that one begins and ends with the jump, and
 * where it goes back, it stays in the same hour: no two hours overlap, and nothing lies between them. Half past lies in
 * the middle, so the same goes for halves.
 */
export function clockAt(ymd: string, hour: number, timeZone: string): number {
  const key = `${timeZone} ${ymd}`
  const hours =
    seenDays.get(key) ??
    Array.from({ length: 25 }, (_, h) => {
      const onTheClock = Date.parse(ymd) + h * HOUR
      const offsetAt = (at: number) => zoneOffsetMinutes(at, timeZone) * MINUTE
      const before = offsetAt(onTheClock - DAY)
      const after = offsetAt(onTheClock + DAY)
      const early = onTheClock - before
      const late = onTheClock - after
      return offsetAt(early) !== before && offsetAt(late) === after
        ? late
        : early
    })
  seenDays.set(key, hours)
  const from = Math.floor(hour)
  return from === hour ? hours[hour] : (hours[from] + hours[from + 1]) / 2
}

/** One cell: these hours on that day. */
export const rangeOf = (
  ymd: string,
  { from, to }: Hours,
  timeZone: string
): Interval => ({
  start: clockAt(ymd, from, timeZone),
  end: clockAt(ymd, to, timeZone),
})

/** The part of a cell that can still be marked: an hour, or half of one, as long as half of it is ahead. null: it is over. */
export function openRange(
  ymd: string,
  { from, to }: Hours,
  timeZone: string,
  now: number
): Interval | null {
  for (let hour = from; hour < to; hour++) {
    const { start, end } = rangeOf(
      ymd,
      { from: hour, to: Math.min(hour + 1, to) },
      timeZone
    )
    if (start < end && end - Math.max(now, start) >= (end - start) / 2)
      return { start, end: clockAt(ymd, to, timeZone) }
  }
  return null
}

/** Every one of these hours can still be marked on that day. */
export const isWholeOpen = (
  ymd: string,
  hours: Hours,
  timeZone: string,
  now: number
) =>
  openRange(ymd, hours, timeZone, now)?.start ===
  clockAt(ymd, hours.from, timeZone)

/** How much of a cell is free, if these are the free times. */
export function stateOf(
  slots: Interval[],
  range: Interval
): "on" | "some" | "off" {
  if (coversRange(slots, range.start, range.end)) return "on"
  return slots.some((slot) => overlaps(slot, range)) ? "some" : "off"
}

/** What `time` leaves of an hour above and below itself, from 0 to 1. Minutes are drawn to scale. */
export function insetsIn(hour: Interval, time: Interval) {
  const length = hour.end - hour.start || 1
  return {
    top: Math.max(0, (time.start - hour.start) / length),
    bottom: Math.max(0, (hour.end - time.end) / length),
  }
}

/* Weeks ------------------------------------------------------------------------------------------ */

const WEEKS = 4

export interface Week {
  /** 0 is the one that today is in. */
  n: number
  /** Monday to Sunday */
  days: string[]
}

/** The weeks to choose from: as long as an hour in them is open, and none that begins after `until`. */
export function weeksAhead(
  hours: Hours,
  timeZone: string,
  now: number,
  until = Infinity
): Week[] {
  const monday = mondayOf(todayYmd(timeZone, now))
  return Array.from({ length: WEEKS }, (_, n) => ({
    n,
    days: Array.from({ length: 7 }, (_, i) => addDaysYmd(monday, n * 7 + i)),
  })).filter(
    ({ days }) =>
      openRange(days[6], hours, timeZone, now) !== null &&
      clockAt(days[0], 0, timeZone) < until
  )
}

/** The first one that still has a whole day ahead. On Sunday evening people come to fill in the next week. */
export const weekToOpen = (
  weeks: Week[],
  hours: Hours,
  timeZone: string,
  now: number
): Week | undefined =>
  weeks.find(({ days }) => isWholeOpen(days[6], hours, timeZone, now)) ??
  weeks.at(-1)
