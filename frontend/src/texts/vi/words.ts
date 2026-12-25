import { createElement, Fragment, type ReactNode } from "react"

import { weeksIn, type Day, type When } from "@/texts/day"
import type { Send, Who } from "@/texts/values"

/** Vietnamese grammar for the texts in this folder. Only they import it. One form for every number. */

const plain = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 })

/** "1.204", "17,5" */
export const number = (n: number) => plain.format(n)

/** "1,2 N" is how browsers shorten a thousand here, and nobody writes that: "1,2k" for places too narrow for the number. */
export const shortNumber = (n: number) =>
  n < 1000 ? String(n) : `${number(n / 1000)}k`

/** "3 bài", "12 người". The space does not break. */
export const count = (n: number, noun: string) => `${number(n)}\u00a0${noun}`

/** What the eye sees and what a voice says instead. */
export const readAs = (seen: ReactNode, said: string): ReactNode =>
  createElement(
    Fragment,
    null,
    createElement("span", { "aria-hidden": true }, seen),
    createElement("span", { className: "sr-only" }, said)
  )

/** A part of a whole, read out: "3 trong 10 bài", "3 trong 10". */
export const spokenOf = (n: number, whole: number, noun?: string) =>
  `${number(n)} trong ${noun ? count(whole, noun) : number(whole)}`
/** The same on screen: "3/10 bài". A voice would read that as a date, so it gets the other form. */
export const of = (n: number, whole: number, noun?: string): ReactNode =>
  readAs(
    `${number(n)}/${noun ? count(whole, noun) : number(whole)}`,
    spokenOf(n, whole, noun)
  )

/** `n` minutes: "48 phút", "1 tiếng 5 phút", "1 tiếng rưỡi", "2 tiếng" */
export function minutes(n: number): string {
  const [hours, rest] = [Math.floor(n / 60), n % 60]
  if (hours === 0) return count(rest, "phút")
  const whole = count(hours, "tiếng")
  if (rest === 0) return whole
  return rest === 30 ? `${whole}\u00a0rưỡi` : `${whole} ${count(rest, "phút")}`
}

const listed = (names: string[], last: string) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} ${last} ${names.at(-1)}`

/** "An, Bình và Chi" */
export const all = (names: string[]) => listed(names, "và")
/** "An, Bình hoặc Chi" */
export const either = (names: string[]) => listed(names, "hoặc")
/** "An, Bình và 3 người khác". `noun` says what the rest are: "người", "bài". */
export const first = (names: string[], max: number, noun = "người") =>
  all(
    names.length <= max
      ? names
      : [
          ...names.slice(0, max - 1),
          `${count(names.length - max + 1, noun)} khác`,
        ]
  )

/** "bạn, An và Hà": the reader first, so that "An và 2 người khác" never hides them. */
export const who = ({ names, you }: Who, max: number) =>
  first(you ? ["bạn", ...names] : names, max)

export const atStart = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)

/** `what`: "lời nhắc" */
export const send = (what: string): Send => ({
  copy: `Sao chép ${what}`,
  share: `Chia sẻ ${what}`,
})

/*
 * Days. Not from Intl: browsers of different age write "Thứ 6, 25 thg 12", "Th 6, 25 thg 12" or "sau 2 ngày nữa", and
 * two members would see two dates. The space inside a date does not break.
 *
 * Two forms: day() at the start of a text or alone, dayInside() everywhere else in a sentence.
 */
const WEEKDAYS = [
  "Chủ\u00a0nhật",
  ..."Hai Ba Tư Năm Sáu Bảy".split(" ").map((n) => `thứ\u00a0${n}`),
]
const SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]

export const weekdayShort = (d: Day) => SHORT[d.weekday]
/** `n`: 0 = Sunday. "thứ Năm", "Chủ nhật" */
export const weekdayInside = (n: number) => WEEKDAYS[n]
/** "Thứ Năm", "Chủ nhật" */
export const weekday = (n: number) => atStart(WEEKDAYS[n])
/** "25/12" */
export const date = (d: Day) => `${d.day}/${d.month}`
/** "thứ Sáu 25/12", "Chủ nhật 27/12" */
export const dayInside = (d: Day) => `${WEEKDAYS[d.weekday]}\u00a0${date(d)}`
/** "Thứ Sáu 25/12", "Chủ nhật 27/12" */
export const day = (d: Day) => atStart(dayInside(d))
/** "T6 25/12", in both places. */
export const dayShort = (d: Day) => `${weekdayShort(d)}\u00a0${date(d)}`

/** "21–27/12", "28/12–3/1" */
export const span = (first: Day, last: Day) =>
  `${first.month === last.month ? first.day : date(first)}–${date(last)}`

/** "Thứ Sáu 25/12, 19:00–21:00" */
export const when = (w: When) => `${day(w.day)}, ${w.time}`
export const whenInside = (w: When) => `${dayInside(w.day)}, ${w.time}`

/** 14 → "2 tuần tới", 10 → "10 ngày tới" */
export const ahead = (days: number) =>
  days % 7 === 0
    ? `${count(days / 7, "tuần")} tới`
    : `${count(days, "ngày")} tới`

/** `days` from now: "hôm nay", "ngày mai", "48 ngày nữa", "11 tuần nữa", "3 ngày trước" */
export function countdownInside(days: number): string {
  if (days === 0) return "hôm nay"
  if (days === 1) return "ngày mai"
  if (days === -1) return "hôm qua"
  const weeks = weeksIn(days)
  const away = weeks ? count(weeks, "tuần") : count(Math.abs(days), "ngày")
  return `${away} ${days > 0 ? "nữa" : "trước"}`
}
/** "Hôm nay", "Ngày mai", "48 ngày nữa" */
export const countdown = (days: number) => atStart(countdownInside(days))
