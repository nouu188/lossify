import { DEFAULT_TIMEZONE } from "@/contracts/constants"
import { addDaysYmd, zonedParts } from "@/contracts/logic"
import { endHm } from "@/lib/clock"
import type { Texts } from "@/texts"
import type { Day, When } from "@/texts/day"

export interface DateParts {
  weekday: string
  day: string
  month: string
  year: string
}

/**
 * Dates that stand alone, in a row or a heading. Where a sentence has a day in it, give it `dayOf`, `when`,
 * `daysUntil` or `ago`: some languages write a day in another way in the middle of a sentence, and only the sentence knows where it is.
 */
export interface Formatter {
  timeZone: string
  /** The day itself, for a sentence in src/texts/. */
  dayOf(iso: string): Day
  /** The day and the hours of a rehearsal, for a sentence in src/texts/. */
  when(startIso: string, endIso: string): When
  /** "Thu 3 Dec", "Thứ Năm 3/12" */
  day(iso: string): string
  /** The shortest form with the weekday: "Thu 3 Dec", "T5 3/12". For rows, tables and places with hardly any room. */
  dayShort(iso: string, withYear?: boolean): string
  /** "Thu 3 Dec 2026", "Thứ Năm 3/12/2026" */
  fullDate(iso: string): string
  /** "19:00" */
  time(iso: string): string
  /** "19:00–21:00", "22:00–24:00"; across midnight "22:00–01:00 (+1)", "22:00–01:00 hôm sau". */
  timeRange(startIso: string, endIso: string): string
  /** "Thu 3 Dec, 19:00–21:00" */
  dayTimeRange(startIso: string, endIso: string): string
  /** "just now", "2 min ago", "3 h ago", "yesterday", "3 days ago", then "03/12". */
  relative(iso: string, now?: number): string
  /** The same for a sentence: "An changed this 3 h ago". null: a moment ago, which needs a sentence of its own. */
  ago(iso: string, now?: number): string | null
  /** Whole days on the club's calendar: "today", "tomorrow", "in 48 days", "in 11 weeks", "3 days ago". */
  countdown(iso: string, now?: number): string
  /** Whole days on the club's calendar: 0 today, 1 tomorrow, -1 yesterday. */
  daysUntil(iso: string, now?: number): number
  /** "03/12" */
  shortDate(iso: string): string
  /** Stacked ticket-stub parts. */
  dateParts(iso: string): DateParts
}

/**
 * Every date in the app goes through this formatter so the club's zone wins over the device zone. The clock comes from
 * the browser, the words and their order from src/texts/<language>/core/dates.ts: every device writes the same.
 */
export function createFormatter(
  words: Texts["dates"],
  timeZone: string = DEFAULT_TIMEZONE
): Formatter {
  const at = (iso: string) => {
    const { ymd, hm, weekday } = zonedParts(new Date(iso), timeZone)
    const [year, month, day] = ymd.split("-").map(Number)
    return { ymd, hm, date: { weekday, day, month, year } }
  }
  const dayOf = (iso: string) => at(iso).date
  const day = (iso: string) => words.day(dayOf(iso))
  const time = (iso: string) => at(iso).hm
  const daysUntil = (iso: string, now = Date.now()) => {
    const dayNumber = (date: string | number) =>
      Date.parse(zonedParts(new Date(date), timeZone).ymd) / 86_400_000
    return dayNumber(iso) - dayNumber(now)
  }
  const timeRange = (startIso: string, endIso: string) => {
    const start = at(startIso)
    const end = at(endIso)
    // Midnight is the end of the day before, as in the fields.
    if (end.hm === "00:00" && end.ymd === addDaysYmd(start.ymd, 1))
      return `${start.hm}–${endHm(end.hm)}`
    const range = `${start.hm}–${end.hm}`
    return start.ymd === end.ymd ? range : words.pastMidnight(range)
  }
  /** `dates`: how a day is said there, alone or in a sentence. */
  const distance = (
    iso: string,
    now: number,
    dates: Pick<Texts["dates"], "countdown" | "shortDate">
  ) => {
    const diffMs = new Date(iso).getTime() - now
    const isPast = diffMs < 0
    const minutes = Math.abs(Math.round(diffMs / 60_000))
    if (minutes < 1) return null
    if (minutes < 60)
      return isPast ? words.minutesAgo(minutes) : words.inMinutes(minutes)
    const hours = Math.round(minutes / 60)
    if (hours < 24) return isPast ? words.hoursAgo(hours) : words.inHours(hours)
    const days = Math.round(hours / 24)
    return days < 7
      ? dates.countdown(isPast ? -days : days)
      : dates.shortDate(dayOf(iso))
  }

  return {
    timeZone,
    dayOf,
    when: (startIso, endIso) => ({
      day: dayOf(startIso),
      time: timeRange(startIso, endIso),
    }),
    day,
    dayShort: (iso, withYear = false) =>
      withYear ? words.dayAndYearShort(dayOf(iso)) : words.dayShort(dayOf(iso)),
    fullDate: (iso) => words.dayAndYear(dayOf(iso)),
    time,
    timeRange,
    dayTimeRange: (startIso, endIso) =>
      words.dayAndTime(day(startIso), timeRange(startIso, endIso)),
    relative: (iso, now = Date.now()) =>
      distance(iso, now, words) ?? words.justNow,
    ago: (iso, now = Date.now()) => distance(iso, now, words.inside),
    daysUntil,
    countdown: (iso, now) => words.countdown(daysUntil(iso, now)),
    shortDate: (iso) => words.shortDate(dayOf(iso)),
    dateParts(iso) {
      const date = dayOf(iso)
      return {
        weekday: words.weekday(date),
        day: String(date.day),
        month: words.month(date),
        year: String(date.year),
      }
    },
  }
}
