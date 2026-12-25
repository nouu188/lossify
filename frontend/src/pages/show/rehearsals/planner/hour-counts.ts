import {
  addDaysYmd,
  type Interval,
  mergeIntervals,
  MINUTE,
  overlaps,
  rankWindows,
  todayYmd,
  zonedParts,
  zoneOffsetMinutes,
} from "@/contracts/logic"
import {
  clockAt,
  type HourRow,
  type Hours,
  hoursOf,
  openRange,
  rangeOf,
} from "@/lib/hour-rows"
import { byDay, freeTimeSaid } from "@/lib/free-time"
import type { Booking } from "@/pages/show/rehearsals/bookings"
import { startWithin } from "@/pages/show/rehearsals/rehearsal-model"

const HALF_HOUR = 30 * MINUTE

/** What all numbers depend on. */
export interface Situation {
  /** Who is needed. */
  ids: string[]
  /** From Monday of this week on. */
  slotsByMember: Map<string, Interval[]>
  /** Every rehearsal of the club but the one that is being changed. */
  others: Booking[]
  spaceId: string
  /** When the show begins. Nobody plans beyond it, unless it is over: then it may have another date. */
  showStart: number
  now: number
  timeZone: string
  /** The best time of a week is on this club day at the earliest. Left out: today. */
  offeredFrom?: string
}

/** An hour, or half of one, in which a rehearsal can begin. */
export interface HourCount {
  /** All of it. */
  hour: Interval
  /** When it would begin: with the hour, or with the next half hour if that one has begun. */
  start: number
  /** How many people are free from then to the end of the hour, and in no other rehearsal. */
  free: number
  /** Rehearsals of this show that are planned then. */
  planned: Interval[]
}

/** The end of what can be planned. */
export const planUntil = ({ showStart, now }: Situation) =>
  showStart > now ? showStart : Infinity

/** On the clock of the club, whose zone need not be whole hours away. */
function nextHalfHour({ now, timeZone }: Situation): number {
  const offset = zoneOffsetMinutes(now, timeZone) * MINUTE
  return Math.ceil((now + offset) / HALF_HOUR) * HALF_HOUR - offset
}

/**
 * One week in numbers: a row for each of `hours`, and for each other hour in which somebody who is needed is free or this
 * show rehearses. The hours that are `open` have two, one for each half. `cells[row][day]`
 */
export function countHours(
  situation: Situation,
  days: string[],
  hours: Hours,
  open: number[] = []
): { rows: HourRow[]; cells: (HourCount | "over" | "after-show")[][] } {
  const { ids, slotsByMember, others, spaceId, now, timeZone } = situation
  const until = planUntil(situation)
  const soon = nextHalfHour(situation)
  const people = ids.map((id) => ({
    free: mergeIntervals(slotsByMember.get(id) ?? []),
    busy: others.filter((b) => b.calledMemberIds.includes(id)),
  }))
  // Joined, so that two in a row have no gap between them.
  const planned = mergeIntervals(others.filter((b) => b.spaceId === spaceId))
  const rows = hoursOf(
    [...people.flatMap(({ free }) => free), ...planned],
    days,
    hours,
    timeZone,
    open
  )
  return {
    rows,
    cells: rows.map((row) =>
      days.map((ymd) => {
        const hour = rangeOf(ymd, row, timeZone)
        // Half an hour that has begun ends when a rehearsal could begin.
        if (!openRange(ymd, row, timeZone, now) || soon >= hour.end)
          return "over"
        if (hour.end > until) return "after-show"
        const range = { start: Math.max(hour.start, soon), end: hour.end }
        return {
          hour,
          start: range.start,
          free: people.filter(
            ({ free, busy }) =>
              free.some((f) => f.start <= range.start && f.end >= range.end) &&
              !busy.some((b) => overlaps(b, range))
          ).length,
          planned: planned.filter((p) => overlaps(p, hour)),
        }
      })
    ),
  }
}

/** The darkest tint. One for all weeks, so that the same tint always means the same number of people. */
export const mostFree = ({ ids, slotsByMember }: Situation) =>
  Math.max(1, ids.filter((id) => slotsByMember.get(id)?.length).length)

/** Who has marked nothing in that week: nobody knows about them then. */
export const unknownIn = (
  { ids, slotsByMember, now, timeZone }: Situation,
  days: string[]
): string[] => {
  const monday = clockAt(days[0], 0, timeZone)
  return ids.filter(
    (id) =>
      freeTimeSaid(slotsByMember.get(id) ?? [], monday, now, timeZone) !==
      "other-times"
  )
}

/**
 * When most people are free in that week, on a day before the show. "nobody" is free for that long. null: that week has no
 * such day any more.
 */
export function bestInWeek(
  situation: Situation,
  days: string[],
  durationMinutes: number,
  /** "19:00": where to begin when there is more room than the rehearsal takes. */
  usualStart: string
): { start: number; free: number } | "nobody" | null {
  const { ids, slotsByMember, others, now, timeZone } = situation
  const first = situation.offeredFrom ?? todayYmd(timeZone, now)
  const until = planUntil(situation)
  const ahead = days.filter(
    (ymd) => ymd >= first && clockAt(addDaysYmd(ymd, 1), 0, timeZone) <= until
  )
  if (ahead.length === 0) return null
  const range = {
    start: clockAt(ahead[0], 0, timeZone),
    end: clockAt(ahead.at(-1)!, 24, timeZone),
  }
  const [best] = rankWindows({
    people: ids.map((memberId) => ({
      memberId,
      slots: slotsByMember.get(memberId) ?? [],
    })),
    fromYmd: ahead[0],
    days: ahead.length,
    durationMinutes,
    timeZone,
    // Only those of these days: every one is looked at for every half hour.
    busy: others
      .filter((b) => overlaps(b, range))
      .flatMap(({ calledMemberIds, start, end }) =>
        calledMemberIds.map((memberId) => ({ memberId, start, end }))
      ),
    notBefore: now,
    limit: 1,
  })
  if (!best) return "nobody"
  return {
    start: startWithin(best, usualStart, durationMinutes, timeZone),
    free: best.availableIds.length,
  }
}

/**
 * When a rehearsal begins whose hour somebody has pressed. It ends with the last row, or when the show begins: else it
 * begins earlier, and the pressed hour is still in it.
 */
export function startFor(
  situation: Situation,
  pressed: HourCount,
  rows: HourRow[],
  durationMinutes: number
): number {
  const { timeZone } = situation
  const { ymd } = zonedParts(pressed.hour.start, timeZone)
  const end = Math.min(
    clockAt(ymd, rows.at(-1)!.to, timeZone),
    planUntil(situation)
  )
  return Math.max(
    clockAt(ymd, 0, timeZone),
    nextHalfHour(situation),
    Math.min(pressed.start, end - durationMinutes * MINUTE)
  )
}

/** How far off somebody's free time is on that day. "Free from 18:00" says more than all the times of the day. */
export type OtherTimes =
  | { kind: "from" | "until"; at: number }
  | { kind: "that-day"; times: Interval[] }
  | { kind: "none" }

/** For somebody who is free in that week, but not for all of `range`. */
export function otherTimes(
  slots: Interval[],
  range: Interval,
  timeZone: string
): OtherTimes {
  const free = mergeIntervals(slots)
  const near = free.filter((slot) => overlaps(slot, range))
  if (near.length === 1 && near[0].end >= range.end)
    return { kind: "from", at: near[0].start }
  if (near.length === 1 && near[0].start <= range.start)
    return { kind: "until", at: near[0].end }
  const dayOf = (at: number) => zonedParts(at, timeZone).ymd
  const times = byDay(free, timeZone).filter(
    (slot) => dayOf(slot.start) === dayOf(range.start)
  )
  return times.length > 0 ? { kind: "that-day", times } : { kind: "none" }
}
