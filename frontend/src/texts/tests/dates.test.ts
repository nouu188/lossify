import { describe, expect, it } from "vitest"

import { createFormatter } from "@/lib/format"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const ZONE = "Asia/Ho_Chi_Minh"
const viet = createFormatter(vi.core.dates, ZONE)
const START = "2026-12-25T12:00:00.000Z"
const END = "2026-12-25T14:00:00.000Z"
const now = Date.parse("2026-12-24T05:00:00.000Z")
/** The space inside a date does not break. */
const plain = (text: string) => text.replaceAll("\u00a0", " ")

describe("dates in Vietnamese", () => {
  it("writes the day before the month, with the weekday in full or short", () => {
    expect(plain(viet.day(START))).toBe("Thứ Sáu 25/12")
    expect(plain(viet.dayShort(START))).toBe("T6 25/12")
    expect(plain(viet.fullDate(START))).toBe("Thứ Sáu 25/12/2026")
    expect(plain(viet.day("2026-12-26T18:00:00.000Z"))).toBe("Chủ nhật 27/12")
    expect(plain(viet.dayTimeRange(START, END))).toBe(
      "Thứ Sáu 25/12, 19:00–21:00"
    )
    expect(viet.day(START)).not.toContain(" ")
  })

  it("says when a rehearsal ends the next day", () => {
    expect(viet.timeRange(START, "2026-12-25T18:00:00.000Z")).toBe(
      "19:00–01:00 hôm sau"
    )
  })

  it("counts days and hours as people say them", () => {
    const countdown = (iso: string) => plain(viet.countdown(iso, now))
    expect(countdown(START)).toBe("Ngày mai")
    expect(countdown("2026-12-26T12:00:00.000Z")).toBe("2 ngày nữa")
    expect(countdown("2027-03-13T12:00:00.000Z")).toBe("11 tuần nữa")
    expect(countdown("2026-12-21T12:00:00.000Z")).toBe("3 ngày trước")
  })

  it("says how long ago, alone and inside a sentence", () => {
    const forms = (iso: string) => [
      plain(viet.relative(iso, now)),
      viet.ago(iso, now)?.replaceAll("\u00a0", " "),
    ]
    expect(forms("2026-12-24T04:55:00.000Z")).toEqual([
      "5 phút trước",
      "5 phút trước",
    ])
    expect(forms("2026-12-23T04:55:00.000Z")).toEqual(["Hôm qua", "hôm qua"])
    expect(forms("2026-12-02T04:55:00.000Z")).toEqual(["2/12", "ngày 2/12"])
    // "Vừa xong" fits no sentence: An vừa sửa bài này.
    expect(forms("2026-12-24T04:59:50.000Z")).toEqual(["Vừa xong", undefined])
  })
})

describe.each([
  [
    "Vietnamese",
    vi,
    "28/12–3/1, 4–10/1",
    "Tháng 1/2027",
    "T2 CN",
    "Thứ Hai Chủ nhật",
  ],
  [
    "English",
    en,
    "28 Dec–3 Jan, 4–10 Jan",
    "Jan 2027",
    "Mo Su",
    "Monday Sunday",
  ],
] as const)("a calendar in %s", (_, { core }, weeks, month, narrow, full) => {
  const { dates } = core
  const [monday, sunday] = [1, 0]
  const day = (iso: string) => viet.dayOf(`${iso}T12:00:00.000Z`)

  it("names its weeks, months and columns", () => {
    const week = (first: string, last: string) =>
      dates.span({ first: day(first), last: day(last) })
    expect(
      [week("2026-12-28", "2027-01-03"), week("2027-01-04", "2027-01-10")].join(
        ", "
      )
    ).toBe(weeks)
    expect(dates.monthAndYear(day("2027-01-04"))).toBe(month)
    expect(
      `${dates.weekdayNarrow(monday)} ${dates.weekdayNarrow(sunday)}`
    ).toBe(narrow)
    expect(
      plain(`${dates.weekdayFull(monday)} ${dates.weekdayFull(sunday)}`)
    ).toBe(full)
  })
})

describe("dates in English", () => {
  it("are the same as before, on every day of two years", () => {
    const old = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, ...options })
    const day = old({ weekday: "short", day: "numeric", month: "short" })
    const short = old({ day: "numeric", month: "short" })
    const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
    const english = createFormatter(en.core.dates, ZONE)
    for (let i = -70; i < 660; i++) {
      const iso = new Date(now + i * 86_400_000).toISOString()
      expect(english.day(iso)).toBe(day.format(new Date(iso)))
      expect(english.shortDate(iso)).toBe(short.format(new Date(iso)))
      expect(english.countdown(iso, now)).toBe(
        Math.abs(i) <= 60
          ? relative.format(i, "day")
          : relative.format(Math.round(i / 7), "week")
      )
    }
  })
})
