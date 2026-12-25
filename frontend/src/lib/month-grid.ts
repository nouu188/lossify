import { addDaysYmd } from "@/contracts/logic"
import type { Day } from "@/texts/day"

export interface Month {
  /** "2026-12" */
  id: string
  /** Empty cells before the 1st: weeks start on Monday. */
  offset: number
  /** "YYYY-MM-DD" */
  days: string[]
}

/** A day on the calendar is the same in every zone. */
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
const ymdOf = (date: Date) => date.toISOString().slice(0, 10)

/** The names of the days over a month, 0 = Sunday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]

/** 0 = Monday */
export const placeInWeek = (ymd: string) => (utc(ymd).getUTCDay() + 6) % 7
/** The week that a day is in begins with it. */
export const mondayOf = (ymd: string) => addDaysYmd(ymd, -placeInWeek(ymd))

/** A day by itself, for the sentences in src/texts/. */
export function dayOfYmd(ymd: string): Day {
  const [year, month, day] = ymd.split("-").map(Number)
  return { weekday: utc(ymd).getUTCDay(), day, month, year }
}

/** The month that a day is in. */
export function monthOf(ymd: string): Month {
  const id = ymd.slice(0, 7)
  const days: string[] = []
  for (let day = `${id}-01`; day.startsWith(id); day = addDaysYmd(day, 1))
    days.push(day)
  return { id, offset: placeInWeek(days[0]), days }
}

/** The months from the first day to the last one, at most `max` of them. */
export function monthsBetween(
  fromYmd: string,
  toYmd: string,
  max: number
): Month[] {
  const months: Month[] = []
  for (
    let first = `${fromYmd.slice(0, 7)}-01`;
    first <= toYmd && months.length < max;
    first = addMonthsYmd(first, 1)
  )
    months.push(monthOf(first))
  return months
}

/** The same day of another month, or its last one: 31 January, a month later, is 28 February. */
export function addMonthsYmd(ymd: string, months: number): string {
  const [year, month, day] = ymd.split("-").map(Number)
  const last = new Date(Date.UTC(year, month + months, 0))
  if (last.getUTCDate() > day) last.setUTCDate(day)
  return ymdOf(last)
}
