import { weeksIn, type Day, type When } from "@/texts/day"
import type { Send, Who } from "@/texts/values"

/** English grammar for the texts in this folder. Only they import it. */

const plain = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 })

/** "1,204", "17.5" */
export const number = (n: number) => plain.format(n)

const short = new Intl.NumberFormat("en-GB", {
  notation: "compact",
  maximumFractionDigits: 1,
})
/** "1.2k", for places too narrow for the whole number. */
export const shortNumber = (n: number) =>
  n < 1000 ? String(n) : short.format(n)

/** "1 song", "12 songs", "3 people" */
export const count = (n: number, one: string, many = `${one}s`) =>
  `${number(n)} ${n === 1 ? one : many}`

/** `n` minutes: "48 min", "1 h 5 min", "2 h". A number stays with its unit. */
export function minutes(n: number): string {
  const [hours, rest] = [Math.floor(n / 60), n % 60]
  if (hours === 0) return `${rest}\u00a0min`
  return rest === 0 ? `${hours}\u00a0h` : `${hours}\u00a0h ${rest}\u00a0min`
}

const listed = (names: string[], last: string) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} ${last} ${names.at(-1)}`

/** "An, Bình and Chi" */
export const all = (names: string[]) => listed(names, "and")
/** "An, Bình or Chi" */
export const either = (names: string[]) => listed(names, "or")
/** "An, Bình and 2 more": at most `max` words between the commas. */
export const first = (names: string[], max: number) =>
  all(
    names.length <= max
      ? names
      : [...names.slice(0, max - 1), `${names.length - max + 1} more`]
  )

/** "An, Linh and you" */
export const who = ({ names, you }: Who, max: number) =>
  first(you ? [...names, "you"] : names, max)

export const atStart = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

/** `what`: "a reminder" */
export const send = (what: string): Send => ({
  copy: `Copy ${what}`,
  share: `Share ${what}`,
})

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sept Oct Nov Dec".split(" ")

export const weekday = (d: Day) => WEEKDAYS[d.weekday]
export const month = (d: Pick<Day, "month">) => MONTHS[d.month - 1]
/** "Thu 3 Dec" */
export const day = (d: Day) => `${weekday(d)} ${d.day} ${month(d)}`

/** `n`: 0 = Sunday. "Thursday" */
export const weekdayFull = (n: number) =>
  "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ")[n]
/** "21–27 Dec", "28 Dec–3 Jan" */
export const span = (first: Day, last: Day) =>
  `${first.day}${first.month === last.month ? "" : ` ${month(first)}`}–${last.day} ${month(last)}`

/** "Thu 3 Dec, 19:00–21:00" */
export const when = (w: When) => `${day(w.day)}, ${w.time}`

/** `days` from now: "today", "tomorrow", "in 48 days", "in 11 weeks", "3 days ago" */
export function countdown(days: number): string {
  if (days === 0) return "today"
  if (days === 1) return "tomorrow"
  if (days === -1) return "yesterday"
  const weeks = weeksIn(days)
  const away = weeks ? `${weeks} weeks` : `${Math.abs(days)} days`
  return days > 0 ? `in ${away}` : `${away} ago`
}
