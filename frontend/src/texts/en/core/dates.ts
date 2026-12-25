import type { Day } from "@/texts/day"
import {
  countdown,
  day,
  month,
  span,
  weekday,
  weekdayFull,
} from "@/texts/en/words"

const shortDate = (d: Day) => `${d.day} ${month(d)}`

/**
 * What lib/format.ts says about a moment that stands alone: in a row, in a heading. A sentence with a day in it gets
 * the day itself and writes it with words.ts.
 */
export const dates = {
  weekday,
  month,
  /** `n`: 0 = Sunday. Over the columns of a calendar: "Th" */
  weekdayNarrow: (n: number) => weekdayFull(n).slice(0, 2),
  /** `n`: 0 = Sunday. "Thursday" */
  weekdayFull: (n: number) => weekdayFull(n),
  /** "Dec 2026" */
  monthAndYear: (d: Day) => `${month(d)} ${d.year}`,
  /** Several days in a row: "21–27 Dec", "28 Dec–3 Jan" */
  span: ({ first, last }: { first: Day; last: Day }) => span(first, last),
  /** "Thu 3 Dec" */
  day,
  /** Where there is hardly any room. */
  dayShort: day,
  /** "Thu 3 Dec 2026" */
  dayAndYear: (d: Day) => `${day(d)} ${d.year}`,
  dayAndYearShort: (d: Day) => `${day(d)} ${d.year}`,
  /** "3 Dec" */
  shortDate,
  /** `time`: "19:00" or "19:00–21:00" */
  dayAndTime: (day: string, time: string) => `${day}, ${time}`,
  pastMidnight: (range: string) => `${range} (+1)`,
  justNow: "just now",
  minutesAgo: (n: number) => `${n} min ago`,
  inMinutes: (n: number) => `in ${n} min`,
  hoursAgo: (n: number) => `${n} h ago`,
  inHours: (n: number) => `in ${n} h`,
  countdown,
  /** The two that some languages write in another way in the middle of a sentence. */
  inside: { countdown, shortDate },
}
