import { addDaysYmd, normalizeText } from "@/contracts/logic"
import type { Day } from "@/texts/day"

/** Typed without a year, a day of the last weeks is the one that has been: somebody corrects a rehearsal. */
const JUST_BEEN_DAYS = 30

/**
 * What somebody typed as a day: "26/12", "26 12", "2612", "26.12.27", "26 Dec", "2026-12-26", and whatever the app
 * itself writes, such as "T7 26/12/2026", so that a part of it can be typed over. The day comes first, unless a year
 * does. `months`: their short names in the language of the reader. null: not a day. `missing`: understood, but the
 * calendar has no such day, as on 31/2.
 */
export function readDay(
  text: string,
  today: string,
  months: string[] = []
): { ymd: string } | { missing: Pick<Day, "day" | "month" | "year"> } | null {
  // "T7" and "thứ 7" are Saturday and no seventh.
  const written = text.toLowerCase().replace(/^\s*(t|thứ\s?)[2-7](?!\d)/u, "")
  const parts = normalizeText(written).match(/\d+|[a-z]+/g) ?? []
  // "sep", "Sept" and "september". Vietnamese months have numbers and no names.
  const named = months.findIndex(
    (name) =>
      !/\d/.test(name) &&
      parts.some((part) => part.startsWith(normalizeText(name).slice(0, 3)))
  )
  let numbers = parts.filter((part) => /\d/.test(part))
  const [run] = numbers
  if (numbers.length === 1 && named < 0 && [4, 6, 8].includes(run.length))
    numbers = [run.slice(0, 2), run.slice(2, 4), run.slice(4)].filter(Boolean)
  if (named >= 0) numbers.splice(1, 0, String(named + 1))
  if (numbers.length === 3 && numbers[0].length === 4) numbers.reverse()
  if (
    numbers.length < 2 ||
    numbers.length > 3 ||
    numbers.slice(0, 2).some((n) => n.length > 2 || Number(n) === 0) ||
    (numbers[2] && !/^(20)?\d\d$/.test(numbers[2]))
  )
    return null
  const [day, month] = numbers.map(Number)
  if (day > 31 || month > 12) return null

  const inYear = (year: number) => {
    const date = new Date(Date.UTC(year, month - 1, day))
    // 31/2 would become a day in March.
    return date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null
  }
  const thisYear = Number(today.slice(0, 4))
  const justBeen = addDaysYmd(today, -JUST_BEEN_DAYS)
  const ymd = numbers[2]
    ? inYear(2000 + (Number(numbers[2]) % 100))
    : // The year before as well: in January, 20/12 was three weeks ago.
      [thisYear - 1, thisYear, thisYear + 1]
        .map(inYear)
        .find((found) => found !== null && found >= justBeen)
  if (ymd) return { ymd }
  // 29/2 is there every four years, so the sentence about it needs the year: the next time that month comes.
  const isBehind = month < Number(today.slice(5, 7))
  const year = numbers[2]
    ? 2000 + (Number(numbers[2]) % 100)
    : thisYear + (isBehind ? 1 : 0)
  return { missing: { day, month, year } }
}
