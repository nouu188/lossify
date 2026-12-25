import { describe, expect, it } from "vitest"

import { FREE_HOURS } from "@/contracts/constants"
import { HOUR, type Interval, MINUTE, zonedParts } from "@/contracts/logic"
import {
  beginsPart,
  clockAt,
  hourName,
  type HourRow,
  hoursOf,
  insetsIn,
  isMarkedWith,
  isWholeOpen,
  openRange,
  partsOf,
  rangeOf,
  rowsOf,
  stateOf,
  weeksAhead,
  weekToOpen,
} from "@/lib/hour-rows"

const TZ = "Asia/Ho_Chi_Minh"
const HOURS = { from: 7, to: 22 }
/** Monday 28 December to Sunday 3 January */
const WEEK = [
  "2026-12-28",
  "2026-12-29",
  "2026-12-30",
  "2026-12-31",
  "2027-01-01",
  "2027-01-02",
  "2027-01-03",
]
/** 17.5 is 17:30, 25 is one o'clock in the next night. */
const time = (ymd: string, from: number, to: number): Interval => ({
  start: clockAt(ymd, 0, TZ) + from * HOUR,
  end: clockAt(ymd, 0, TZ) + to * HOUR,
})
const at = (ymd: string, hour: number) => time(ymd, hour, hour).start
const said = (rows: HourRow[]) =>
  rows.map(({ kind, part, from, to }) => {
    const hours = `${hourName(from)}–${hourName(to)}`
    return kind === "hour" ? hours : `${part} ${hours}`
  })

it("asks for the hours of the contracts", () => {
  expect(FREE_HOURS).toEqual(HOURS)
})

describe("rows", () => {
  it("has the hours under their parts, and noon as one row", () => {
    const rows = rowsOf([], WEEK, HOURS, TZ)
    expect(said(rows)).toEqual([
      "all 7–22",
      "morning 7–12",
      ...["7–8", "8–9", "9–10", "10–11", "11–12"],
      "noon 12–13",
      "afternoon 13–18",
      ...["13–14", "14–15", "15–16", "16–17", "17–18"],
      "evening 18–22",
      ...["18–19", "19–20", "20–21", "21–22"],
    ])
    expect(said(rows.filter((_, i) => beginsPart(rows, i)))).toEqual([
      "all 7–22",
      "morning 7–12",
      "noon 12–13",
      "afternoon 13–18",
      "evening 18–22",
    ])
  })

  it("adds the other hours in which something is marked", () => {
    const times = [time(WEEK[1], 6.5, 9), time(WEEK[6], 23, 23.5)]
    const rows = rowsOf(times, WEEK, HOURS, TZ)
    expect(said(rows.slice(0, 3))).toEqual(["all 7–22", "6–7", "morning 7–12"])
    expect(said(rows.slice(-2))).toEqual(["21–22", "23–24"])
    const hours = hoursOf(times, WEEK, HOURS, TZ)
    expect(hours).toHaveLength(17)
    expect(said(hours.filter((_, i) => beginsPart(hours, i)))).toEqual([
      ...["6–7", "7–8", "12–13", "13–14", "18–19", "23–24"],
    ])
  })

  it("has two halves for an hour that is open, noon too", () => {
    const rows = rowsOf([], WEEK, HOURS, TZ, [12, 17, 23])
    expect(said(rows)).toEqual([
      "all 7–22",
      "morning 7–12",
      ...["7–8", "8–9", "9–10", "10–11", "11–12"],
      ...["12–12:30", "12:30–13"],
      "afternoon 13–18",
      ...["13–14", "14–15", "15–16", "16–17", "17–17:30", "17:30–18"],
      "evening 18–22",
      ...["18–19", "19–20", "20–21", "21–22"],
    ])
    expect(said(rows.filter((_, i) => beginsPart(rows, i)))).toEqual([
      "all 7–22",
      "morning 7–12",
      "12–12:30",
      "afternoon 13–18",
      "evening 18–22",
    ])
    // They are marked like hours.
    const half = rows[said(rows).indexOf("17:30–18")]
    expect(rows.filter((row) => isMarkedWith(half, row))).toHaveLength(17)
    // Another hour has its halves as soon as it has a row.
    const late = [time(WEEK[6], 23, 23.5)]
    expect(said(hoursOf(late, WEEK, HOURS, TZ, [23])).slice(-3)).toEqual([
      ...["21–22", "23–23:30", "23:30–24"],
    ])
  })

  it("only looks at these days", () => {
    const nextWeek = time("2027-01-04", 5, 6)
    expect(hoursOf([nextWeek], WEEK, HOURS, TZ)).toHaveLength(15)
  })

  it("draws a night at the hours that it covers, also on the next day", () => {
    const night = time(WEEK[3], 22, 25)
    const rows = rowsOf([night], WEEK, HOURS, TZ)
    expect(said([rows[1], ...rows.slice(-2)])).toEqual([
      "0–1",
      "22–23",
      "23–24",
    ])
    const cell = (ymd: string, from: number) =>
      stateOf([night], rangeOf(ymd, { from, to: from + 1 }, TZ))
    expect([cell(WEEK[3], 22), cell(WEEK[3], 23), cell(WEEK[4], 0)]).toEqual([
      "on",
      "on",
      "on",
    ])
    expect(cell(WEEK[4], 1)).toBe("off")
    // From Sunday to Monday: the last hour is in the next week.
    const late = time(WEEK[6], 22, 25)
    expect(said(hoursOf([late], WEEK, HOURS, TZ)).slice(-2)).toEqual([
      "22–23",
      "23–24",
    ])
  })

  it("takes other hours than 7 to 22", () => {
    expect(said(rowsOf([], WEEK, { from: 17, to: 20 }, TZ))).toEqual([
      "all 17–20",
      "afternoon 17–18",
      "evening 18–20",
      "18–19",
      "19–20",
    ])
    expect(said(partsOf({ from: 0, to: 24 }))).toEqual([
      "morning 0–12",
      "noon 12–13",
      "afternoon 13–18",
      "evening 18–24",
    ])
  })

  it("keeps a stroke with what it began on", () => {
    const along = (name: string, open: number[] = []) => {
      const rows = rowsOf([], WEEK, HOURS, TZ, open)
      const first = rows[said(rows).indexOf(name)]
      return said(rows.filter((row) => isMarkedWith(first, row)))
    }
    expect(along("all 7–22")).toEqual(["all 7–22"])
    expect(along("evening 18–22")).toEqual([
      "morning 7–12",
      "noon 12–13",
      "afternoon 13–18",
      "evening 18–22",
    ])
    // Noon is an hour of its own.
    expect(along("11–12")).toEqual(along("noon 12–13"))
    expect(along("11–12")).toHaveLength(15)
    // The parts of the day leave no gap when noon is open.
    expect(along("morning 7–12", [12])).toEqual([
      "morning 7–12",
      "12–12:30",
      "12:30–13",
      "afternoon 13–18",
      "evening 18–22",
    ])
    expect(along("all 7–22", [12])).toEqual(["all 7–22"])
    expect(along("12:30–13", [12])).toHaveLength(16)
  })
})

describe("cells", () => {
  const DAY = WEEK[2]

  it("can be marked while half of the hour is ahead", () => {
    const seven = { from: 19, to: 20 }
    expect(openRange(DAY, seven, TZ, at(DAY, 19.5))).toEqual(time(DAY, 19, 20))
    expect(openRange(DAY, seven, TZ, at(DAY, 19.5) + MINUTE)).toBeNull()
  })

  it("can be marked while half of the half hour is ahead", () => {
    const [first, second] = [
      { from: 14, to: 14.5 },
      { from: 14.5, to: 15 },
    ]
    const now = at(DAY, 14) + 40 * MINUTE
    expect(openRange(DAY, { from: 14, to: 15 }, TZ, now)).toBeNull()
    expect(openRange(DAY, first, TZ, now)).toBeNull()
    expect(openRange(DAY, second, TZ, now)).toEqual(time(DAY, 14.5, 15))
    expect(openRange(DAY, second, TZ, now + 6 * MINUTE)).toBeNull()
  })

  it("leaves out the hours of a heading that are over", () => {
    const now = at(DAY, 19) + 40 * MINUTE
    const evening = { from: 18, to: 22 }
    expect(openRange(DAY, evening, TZ, now)).toEqual(time(DAY, 20, 22))
    expect(openRange(DAY, HOURS, TZ, now)).toEqual(time(DAY, 20, 22))
    expect(openRange(DAY, { from: 7, to: 12 }, TZ, now)).toBeNull()
    expect(isWholeOpen(DAY, HOURS, TZ, now)).toBe(false)
    expect(isWholeOpen(DAY, HOURS, TZ, at(DAY, 7.5))).toBe(true)
  })

  it("is free as a whole, in part, or not", () => {
    const evening = time(DAY, 18, 22)
    expect(stateOf([time(DAY, 17, 23)], evening)).toBe("on")
    expect(stateOf([time(DAY, 18, 21)], evening)).toBe("some")
    expect(stateOf([time(DAY, 17, 18)], evening)).toBe("off")
  })

  it("draws minutes to scale", () => {
    const free = time(DAY, 18.25, 20.5)
    const insets = (from: number) =>
      insetsIn(rangeOf(DAY, { from, to: from + 1 }, TZ), free)
    expect(insets(18)).toEqual({ top: 0.25, bottom: 0 })
    expect(insets(19)).toEqual({ top: 0, bottom: 0 })
    expect(insets(20)).toEqual({ top: 0, bottom: 0.5 })
  })
})

describe("days on which the clock changes", () => {
  const lengths = (ymd: string, zone: string) =>
    Array.from({ length: 24 }, (_, h) => {
      const { start, end } = rangeOf(ymd, { from: h, to: h + 1 }, zone)
      return (end - start) / HOUR
    })

  it.each([
    ["2027-03-14", "America/New_York", 23, 2],
    ["2027-03-28", "Europe/Berlin", 23, 2],
    // Midnight itself is left out.
    ["2026-09-06", "America/Santiago", 23, 0],
    ["2026-11-01", "America/New_York", 25, 1],
    ["2026-10-25", "Europe/Berlin", 25, 2],
  ])("%s in %s has %i hours", (ymd, zone, hours, changed) => {
    const all = lengths(ymd, zone)
    expect(all.reduce((sum, h) => sum + h)).toBe(hours)
    expect(all.map((h, i) => (h === 1 ? null : i)).filter(Number.isInteger)) //
      .toEqual([changed])
    // What the clock on the wall says at the beginning of a cell is what stands beside it.
    for (const [hour, length] of all.entries())
      if (length > 0)
        expect(zonedParts(clockAt(ymd, hour, zone), zone)).toMatchObject({
          ymd,
          minutes: hour * 60,
        })
  })

  it.each([
    [WEEK[0], TZ],
    ["2027-03-28", "Europe/Berlin"],
    ["2026-10-25", "Europe/Berlin"],
  ])("has halves on %s in %s without a gap", (ymd, zone) => {
    for (let hour = 0; hour < 24; hour++) {
      const half = clockAt(ymd, hour + 0.5, zone)
      const [start, end] = [hour, hour + 1].map((h) => clockAt(ymd, h, zone))
      expect(half - start).toBe(end - half)
      if (end - start === HOUR)
        expect(zonedParts(half, zone).minutes).toBe(hour * 60 + 30)
    }
  })

  it("does not offer an hour that there is not", () => {
    const [ymd, zone] = ["2027-03-14", "America/New_York"]
    const before = clockAt(ymd, 0, zone)
    expect(openRange(ymd, { from: 2, to: 3 }, zone, before)).toBeNull()
    expect(openRange(ymd, { from: 0, to: 24 }, zone, before)).toEqual({
      start: before,
      end: before + 23 * HOUR,
    })
  })
})

describe("weeks", () => {
  const open = (now: number, until?: number) => {
    const weeks = weeksAhead(HOURS, TZ, now, until)
    return [
      weeks.map(({ n }) => n),
      weekToOpen(weeks, HOURS, TZ, now)?.n ?? null,
    ]
  }

  it("has four from this Monday", () => {
    const weeks = weeksAhead(HOURS, TZ, at(WEEK[3], 12))
    expect(weeks[0]).toEqual({ n: 0, days: WEEK })
    expect(weeks.map(({ days }) => days[0])).toEqual([
      "2026-12-28",
      "2027-01-04",
      "2027-01-11",
      "2027-01-18",
    ])
  })

  it("opens on the next one when no whole day is left", () => {
    expect(open(at(WEEK[5], 23))).toEqual([[0, 1, 2, 3], 0])
    expect(open(at(WEEK[6], 9))).toEqual([[0, 1, 2, 3], 1])
    expect(open(at(WEEK[6], 21))).toEqual([[0, 1, 2, 3], 1])
    // The last hour that can be marked is over.
    expect(open(at(WEEK[6], 21.75))).toEqual([[1, 2, 3], 1])
  })

  it("ends with the week of the show", () => {
    const show = at("2027-01-07", 19.5)
    expect(open(at(WEEK[3], 12), show)).toEqual([[0, 1], 0])
    expect(open(at("2027-01-07", 12), show)).toEqual([[0], 0])
    // Nothing whole is left, and there is no next one.
    expect(open(at("2027-01-10", 12), at("2027-01-10", 19))).toEqual([[0], 0])
  })
})
