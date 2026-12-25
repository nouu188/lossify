import { FREE_HOURS } from "@/contracts/constants"
import {
  addDaysYmd,
  type Interval,
  overlaps,
  todayYmd,
  zonedParts,
  zonedToInstant,
} from "@/contracts/logic"
import { clockAt } from "@/lib/hour-rows"
import { mondayOf } from "@/lib/month-grid"

/**
 * Each time on the day it belongs to. The server joins what touches, so two full weeks are one time of 14 days: it is cut
 * at midnight. A late evening is not: it stays whole with the day it began on.
 */
export const byDay = (slots: Interval[], timeZone: string): Interval[] =>
  slots.flatMap(({ start, end }) => {
    const pieces: Interval[] = []
    for (;;) {
      const next = addDaysYmd(zonedParts(start, timeZone).ymd, 1)
      if (end <= clockAt(next, FREE_HOURS.from, timeZone))
        return [...pieces, { start, end }]
      const midnight = clockAt(next, 0, timeZone)
      pieces.push({ start, end: midnight })
      start = midnight
    }
  })

/** What is known about somebody who is not marked as free at a time. None of it is a "can't". The words: `t.shared.freeTime`. */
export type FreeTimeSaid = "other-times" | "not-that-week" | "nothing"

/**
 * People mark their free time week by week: whoever has marked anything from Monday to Sunday, also on a day that is over,
 * has thought about that week.
 */
export function freeTimeSaid(
  /** From Monday of this week on. */
  slots: Interval[],
  start: number,
  now: number,
  timeZone: string
): FreeTimeSaid {
  const midnight = (ymd: string) =>
    zonedToInstant(ymd, "00:00", timeZone).getTime()
  const monday = mondayOf(zonedParts(start, timeZone).ymd)
  const week = {
    start: midnight(monday),
    end: midnight(addDaysYmd(monday, 7)),
  }
  if (slots.some((slot) => overlaps(slot, week))) return "other-times"
  const today = midnight(todayYmd(timeZone, now))
  return slots.some((slot) => slot.end > today) ? "not-that-week" : "nothing"
}
