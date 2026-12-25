import type { RangeQuery, TimeRangeDto } from "@/contracts/api"
import { FREE_HOURS, LIMITS } from "@/contracts/constants"
import {
  addDaysYmd,
  type FreeTimeChange,
  HOUR,
  type Interval,
  subtractIntervals,
  todayYmd,
  zonedParts,
  zonedToInstant,
} from "@/contracts/logic"
import { endHm, timeOptions } from "@/lib/clock"
import { byDay } from "@/lib/free-time"
import {
  isWholeOpen,
  openRange,
  partsOf,
  rangeOf,
  type Week,
} from "@/lib/hour-rows"
import { mondayOf } from "@/lib/month-grid"

export const toInterval = (slot: TimeRangeDto): Interval => ({
  start: Date.parse(slot.startsAt),
  end: Date.parse(slot.endsAt),
})

const WHOLE_DAY = { from: 0, to: 24 }
const EVENING = partsOf(FREE_HOURS).find(({ part }) => part === "evening")!

/** The parts of `slots` that lie in `ranges`. */
export const within = (slots: Interval[], ranges: Interval[]) =>
  subtractIntervals(slots, subtractIntervals(slots, ranges))

/** What the column of a day shows: also the end of a time that began the evening before. */
export const freeOnDay = (slots: Interval[], ymd: string, timeZone: string) =>
  within(slots, [rangeOf(ymd, WHOLE_DAY, timeZone)])

/** What takes a change back: only its own hours. Whatever is marked after it stays. */
export const wayBack = (
  before: Interval[],
  after: Interval[]
): FreeTimeChange => ({
  add: subtractIntervals(before, after),
  remove: subtractIntervals(after, before),
})

/** "18:00", "24:00": from and to on the clock of the club. */
export const clockOf = ({ start, end }: Interval, timeZone: string) => ({
  from: zonedParts(start, timeZone).hm,
  to: endHm(zonedParts(end, timeZone).hm),
})

/** The hours in which a time begins or ends at half past. */
export const halfHours = (slots: Interval[], timeZone: string): number[] =>
  slots
    .flatMap(({ start, end }) => [start, end])
    .map((at) => zonedParts(at, timeZone).minutes)
    .filter((minutes) => minutes % 60 === 30)
    .map((minutes) => Math.floor(minutes / 60))

/* From week to week ----------------------------------------------------------------------------- */

/** Up to so many weeks back somebody's last times are found. */
const WEEKS_BACK = 4

/** What is asked for to fill free time in: the four weeks from this one on, and those before, to copy from. */
export function weeksToFill(timeZone: string, now: number): RangeQuery {
  const monday = mondayOf(todayYmd(timeZone, now))
  const midnight = (weeks: number) =>
    zonedToInstant(
      addDaysYmd(monday, weeks * 7),
      "00:00",
      timeZone
    ).toISOString()
  return { from: midnight(-WEEKS_BACK), to: midnight(4) }
}

/** The times that belong to these days. A late one is copied and cleared with its evening as a whole. */
export const slotsOn = (slots: Interval[], days: string[], timeZone: string) =>
  byDay(slots, timeZone).filter(({ start }) =>
    days.includes(zonedParts(start, timeZone).ymd)
  )

/** The same times a few weeks later, by the clock on the wall. */
function weeksLater(slots: Interval[], weeks: number, timeZone: string) {
  const later = (at: number) => {
    const { ymd, hm } = zonedParts(at, timeZone)
    return zonedToInstant(addDaysYmd(ymd, weeks * 7), hm, timeZone).getTime()
  }
  return slots
    .map(({ start, end }) => ({ start: later(start), end: later(end) }))
    .filter(({ start, end }) => start < end)
}

/**
 * The last week before this one that has times, and its times on these days, as far as they are ahead. A day of the running
 * week that was over before anything was marked on it says nothing: then the same weekday further back does.
 */
export function weekBefore(
  slots: Interval[],
  days: string[],
  timeZone: string,
  now: number
): { days: string[]; times: Interval[] } | null {
  const back = (ymd: string, weeks: number) => addDaysYmd(ymd, -7 * weeks)
  const on = (...ymds: string[]) => slotsOn(slots, ymds, timeZone)
  const n = [1, 2, 3, 4].find(
    (n) => on(...days.map((ymd) => back(ymd, n))).length > 0
  )
  if (!n) return null
  const source = days.map((ymd) => back(ymd, n))
  const today = todayYmd(timeZone, now)
  const times = days.flatMap((ymd, i) => {
    const isUnknown =
      source.includes(today) && source[i] < today && !on(source[i]).length
    const from = isUnknown
      ? [1, 2, 3, 4]
          .map((more) => n + more)
          .find((n) => on(back(ymd, n)).length > 0)
      : n
    return from ? weeksLater(on(back(ymd, from)), from, timeZone) : []
  })
  return { days: source, times: times.filter(({ end }) => end > now) }
}

/**
 * The later weeks in which nothing is marked. Only for a week whose seven days are all ahead: any other would leave days
 * out that nobody has thought about.
 */
export const emptyWeeksAfter = (
  slots: Interval[],
  week: Week,
  weeks: Week[],
  timeZone: string,
  now: number
) =>
  isWholeOpen(week.days[0], FREE_HOURS, timeZone, now)
    ? weeks.filter(
        ({ n, days }) =>
          n > week.n && slotsOn(slots, days, timeZone).length === 0
      )
    : []

/** This week's times, for the others. */
export const copiesFor = (
  slots: Interval[],
  week: Week,
  others: Week[],
  timeZone: string
) =>
  others.flatMap(({ n }) =>
    weeksLater(slotsOn(slots, week.days, timeZone), n - week.n, timeZone)
  )

/** What is still ahead of the evenings from Monday to Friday. */
export const weekdayEvenings = (
  days: string[],
  timeZone: string,
  now: number
): Interval[] =>
  days
    .slice(0, 5)
    .flatMap((ymd) => openRange(ymd, EVENING, timeZone, now) ?? [])

/**
 * Where exact times begin: the evening, or what is left of it from the next half hour on. `isOver`: nothing is left, and
 * the rest of the day is only there for whoever asks for it.
 */
export function usualTime(ymd: string, timeZone: string, now: number) {
  const evening = clockOf(rangeOf(ymd, EVENING, timeZone), timeZone)
  const clock = zonedParts(now, timeZone)
  const earliest = ymd === clock.ymd ? clock.hm : ""
  const from =
    timeOptions().find((hm) => hm >= evening.from && hm >= earliest) ?? "23:30"
  const isOver = from >= evening.to
  return { from, to: isOver ? "24:00" : evening.to, isOver }
}

const MAX_SLOT_MS = LIMITS.slotMaxHours * HOUR

/** The server takes up to so much at once. It joins what touches, so a longer one goes there in pieces. */
export const inPieces = (time: Interval): Interval[] =>
  time.end - time.start <= MAX_SLOT_MS
    ? [time]
    : [
        { start: time.start, end: time.start + MAX_SLOT_MS },
        ...inPieces({ start: time.start + MAX_SLOT_MS, end: time.end }),
      ]
