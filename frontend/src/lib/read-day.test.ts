import { describe, expect, it } from "vitest"

import { dayOfYmd } from "@/lib/month-grid"
import { readDay } from "@/lib/read-day"
import { en } from "@/test/setup-texts"
import { vi } from "@/test/languages"

const TODAY = "2026-12-24"
const monthsOf = (texts: typeof en | typeof vi) =>
  Array.from({ length: 12 }, (_, i) => texts.core.dates.month({ month: i + 1 }))
const EN = monthsOf(en)
const VI = monthsOf(vi)

/** The day, or what readDay says instead. */
const read = (...typed: Parameters<typeof readDay>) => {
  const found = readDay(...typed)
  return found && "ymd" in found ? found.ymd : found
}

describe("readDay", () => {
  it.each([
    "26/12",
    "26/12/2026",
    "26/12/26",
    "26 12",
    "26-12",
    "26.12.",
    "2612",
    "26122026",
    " 26 / 12 ",
    "T7 26/12/2026",
    "Thứ Bảy 26/12/2026",
    "thứ 7 26/12",
    "26 tháng 12",
    "2026-12-26",
    "2026/12/26",
  ])("reads %s as people here write it", (text) => {
    expect(read(text, TODAY, VI)).toBe("2026-12-26")
  })

  it.each([
    "26 Dec",
    "Dec 26",
    "Sat 26 Dec 2026",
    "26 december",
    "26/12",
    "2026-12-26",
  ])("reads %s in English", (text) => {
    expect(read(text, TODAY, EN)).toBe("2026-12-26")
  })

  it("reads back every day that the app writes, in both languages", () => {
    for (const [texts, months] of [
      [en, EN],
      [vi, VI],
    ] as const)
      for (const ymd of ["2026-12-03", "2027-01-31", "2027-05-04"]) {
        const day = dayOfYmd(ymd)
        const { dayAndYear, dayAndYearShort } = texts.core.dates
        expect(read(dayAndYearShort(day), TODAY, months)).toBe(ymd)
        expect(read(dayAndYear(day), TODAY, months)).toBe(ymd)
      }
  })

  it("knows a month by its first letters, however it is shortened", () => {
    for (const name of ["sep", "Sept", "september"])
      expect(read(`5 ${name}`, TODAY, EN)).toBe("2027-09-05")
    expect(read("5 may", TODAY, EN)).toBe("2027-05-05")
  })

  it("takes the next such day when no year is said", () => {
    expect(read("2/1", TODAY)).toBe("2027-01-02")
    expect(read("24/12", TODAY)).toBe("2026-12-24")
    expect(read("23/11", TODAY)).toBe("2027-11-23")
  })

  it("takes the one that has just been, for corrections", () => {
    expect(read("20/12", TODAY)).toBe("2026-12-20")
    expect(read("20/12", "2027-01-05")).toBe("2026-12-20")
  })

  it("finds the next 29 February only when it is near", () => {
    expect(read("29/2", "2027-06-01")).toBe("2028-02-29")
  })

  it("says which day the calendar doesn't have", () => {
    expect(read("31/2", TODAY)).toEqual({
      missing: { day: 31, month: 2, year: 2027 },
    })
    expect(read("29/2", TODAY)).toMatchObject({ missing: { year: 2027 } })
    expect(read("29/2/27", TODAY)).toMatchObject({ missing: { year: 2027 } })
    expect(read("31/12/2026", TODAY)).toBe("2026-12-31")
  })

  it.each([
    "",
    "26",
    "0/5",
    "32/1",
    "12/13",
    "hôm nào đó",
    "26/12/1999",
    "26/12/126",
    "1/2/3/4",
    "1999-12-26",
  ])("does not guess what %j is", (text) => {
    expect(read(text, TODAY, VI)).toBeNull()
  })
})
