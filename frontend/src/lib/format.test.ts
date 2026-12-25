import { describe, expect, it } from "vitest"

import { createFormatter } from "@/lib/format"
import { en } from "@/test/setup-texts"

const club = createFormatter(en.core.dates, "Asia/Ho_Chi_Minh")
// 2026-12-03 19:00 in Vietnam (UTC+7) is 12:00Z.
const START = "2026-12-03T12:00:00.000Z"
const END = "2026-12-03T14:00:00.000Z"

describe("createFormatter (club timezone)", () => {
  it("formats day, full date and time in the club zone, not the device zone", () => {
    expect(club.day(START)).toBe("Thu 3 Dec")
    expect(club.fullDate(START)).toBe("Thu 3 Dec 2026")
    expect(club.time(START)).toBe("19:00")
    expect(club.shortDate(START)).toBe("3 Dec")
  })

  it("formats a same-day range and the combined day line", () => {
    expect(club.timeRange(START, END)).toBe("19:00–21:00")
    expect(club.dayTimeRange(START, END)).toBe("Thu 3 Dec, 19:00–21:00")
  })

  it("marks a range that crosses midnight with (+1)", () => {
    expect(
      club.timeRange("2026-12-03T15:00:00.000Z", "2026-12-03T18:00:00.000Z")
    ).toBe("22:00–01:00 (+1)")
  })

  it("ends a day at 24:00", () => {
    expect(
      club.timeRange("2026-12-03T15:00:00.000Z", "2026-12-03T17:00:00.000Z")
    ).toBe("22:00–24:00")
  })

  it("counts whole days on the club's calendar", () => {
    const now = Date.parse(START)
    // 01:00 the next morning in Vietnam is only six hours later, but it is tomorrow.
    expect(club.countdown("2026-12-03T18:00:00.000Z", now)).toBe("tomorrow")
    expect(club.countdown(END, now)).toBe("today")
    expect(club.countdown("2026-12-24T12:00:00.000Z", now)).toBe("in 21 days")
    expect(club.countdown("2027-01-07T12:00:00.000Z", now)).toBe("in 35 days")
    expect(club.countdown("2027-02-02T12:00:00.000Z", now)).toBe("in 9 weeks")
    expect(club.countdown("2026-11-30T12:00:00.000Z", now)).toBe("3 days ago")
  })

  it("counts days on the club's calendar", () => {
    const now = Date.parse(START)
    expect(club.daysUntil(START, now)).toBe(0)
    expect(club.daysUntil("2026-12-03T18:00:00.000Z", now)).toBe(1)
    expect(club.daysUntil("2026-12-02T16:59:00.000Z", now)).toBe(-1)
  })

  it("returns relative times", () => {
    const now = Date.parse(START)
    expect(club.relative("2026-12-03T11:58:00.000Z", now)).toBe("2 min ago")
    expect(club.relative("2026-12-03T09:00:00.000Z", now)).toBe("3 h ago")
    expect(club.relative("2026-12-02T12:00:00.000Z", now)).toBe("yesterday")
  })

  it("splits a date into ticket-stub parts", () => {
    expect(club.dateParts(START)).toEqual({
      weekday: "Thu",
      day: "3",
      month: "Dec",
      year: "2026",
    })
  })
})
