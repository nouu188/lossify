import { describe, expect, it } from "vitest"

import {
  addMonthsYmd,
  dayOfYmd,
  monthOf,
  monthsBetween,
  placeInWeek,
} from "@/lib/month-grid"

describe("monthsBetween", () => {
  it("covers every month from the first day to the last, over a new year", () => {
    const months = monthsBetween("2026-12-23", "2027-01-13", 3)
    expect(months.map((m) => [m.id, m.offset, m.days.length])).toEqual([
      // 1 December 2026 is a Tuesday, 1 January 2027 a Friday.
      ["2026-12", 1, 31],
      ["2027-01", 4, 31],
    ])
    expect(months[1].days[0]).toBe("2027-01-01")
  })

  it("stops at the limit and gives nothing for an end before the start", () => {
    expect(
      monthsBetween("2026-01-31", "2026-12-01", 3).map((m) => m.id)
    ).toEqual(["2026-01", "2026-02", "2026-03"])
    expect(monthsBetween("2026-12-01", "2026-11-23", 3)).toEqual([])
  })
})

describe("one month", () => {
  it("never needs more than six weeks", () => {
    for (let ymd = "2026-01-01"; ymd < "2030"; ymd = addMonthsYmd(ymd, 1)) {
      const { offset, days } = monthOf(ymd)
      expect(offset + days.length).toBeLessThanOrEqual(42)
    }
    // A Saturday first and 31 days: this one needs them all.
    expect(monthOf("2026-08-15")).toMatchObject({ id: "2026-08", offset: 5 })
  })

  it("starts its weeks on Monday", () => {
    expect(placeInWeek("2026-12-28")).toBe(0)
    expect(placeInWeek("2026-12-27")).toBe(6)
  })

  it("keeps the day in another month, or takes its last one", () => {
    expect(addMonthsYmd("2026-12-24", 1)).toBe("2027-01-24")
    expect(addMonthsYmd("2027-01-31", 1)).toBe("2027-02-28")
    expect(addMonthsYmd("2027-01-15", -1)).toBe("2026-12-15")
    expect(addMonthsYmd("2028-02-29", 12)).toBe("2029-02-28")
  })

  it("knows a day by itself, whatever the zone", () => {
    expect(dayOfYmd("2026-12-24")).toEqual({
      weekday: 4,
      day: 24,
      month: 12,
      year: 2026,
    })
  })
})
