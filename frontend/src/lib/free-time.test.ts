import { describe, expect, it } from "vitest"

import { zonedToInstant } from "@/contracts/logic"
import { byDay, freeTimeSaid } from "@/lib/free-time"

const zone = "Asia/Ho_Chi_Minh"
const at = (ymd: string, hm: string) => zonedToInstant(ymd, hm, zone).getTime()
const slot = (ymd: string, from: string, to: string) => ({
  start: at(ymd, from),
  end: at(ymd, to),
})
/** Today is Thursday, 24 December. */
const saidAbout =
  (ymd: string, hm = "19:00") =>
  (...slots: ReturnType<typeof slot>[]) =>
    freeTimeSaid(slots, at(ymd, hm), at("2026-12-24", "09:00"), zone)
/** Wednesday of the next week, 28 December to 3 January */
const said = saidAbout("2026-12-30")

it("knows that somebody has thought about a week when anything is marked in it", () => {
  expect(said(slot("2026-12-30", "14:00", "17:00"))).toBe("other-times")
  expect(said(slot("2026-12-28", "00:00", "01:00"))).toBe("other-times")
  expect(said(slot("2027-01-03", "18:00", "24:00"))).toBe("other-times")
})

it("does not take another week for an answer about this one", () => {
  expect(said(slot("2026-12-27", "08:00", "24:00"))).toBe("not-that-week")
  expect(said(slot("2027-01-04", "00:00", "12:00"))).toBe("not-that-week")
  expect(said()).toBe("nothing")
})

it("counts the days of this week that are over, for this week only", () => {
  const tuesday = slot("2026-12-22", "18:00", "22:00")
  expect(saidAbout("2026-12-26")(tuesday)).toBe("other-times")
  expect(said(tuesday)).toBe("nothing")
  // This morning is not over: today still counts.
  expect(said(slot("2026-12-24", "07:00", "08:00"))).toBe("not-that-week")
})

it("goes by the week of the club, not by that of the clock in Greenwich", () => {
  // In Greenwich it is still Sunday.
  const monday = saidAbout("2026-12-28", "06:00")
  expect(monday(slot("2027-01-02", "18:00", "22:00"))).toBe("other-times")
  expect(monday(slot("2026-12-27", "18:00", "22:00"))).toBe("not-that-week")
})

describe("byDay", () => {
  it("cuts a time that goes on over days at every midnight", () => {
    const days = byDay(
      [{ start: at("2026-12-26", "18:00"), end: at("2026-12-28", "08:00") }],
      zone
    )
    expect(days).toEqual([
      slot("2026-12-26", "18:00", "24:00"),
      slot("2026-12-27", "00:00", "24:00"),
      slot("2026-12-28", "00:00", "08:00"),
    ])
  })

  it("leaves a late evening whole, until the first hour that people are asked for", () => {
    const late = (until: string) => [
      { start: at("2026-12-27", "22:00"), end: at("2026-12-28", until) },
    ]
    expect(byDay(late("01:00"), zone)).toEqual(late("01:00"))
    expect(byDay(late("07:00"), zone)).toEqual(late("07:00"))
    expect(byDay(late("07:30"), zone)).toHaveLength(2)
  })
})
