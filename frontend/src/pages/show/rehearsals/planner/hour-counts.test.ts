import { describe, expect, it } from "vitest"

import { FREE_HOURS } from "@/contracts/constants"
import { HOUR, type Interval, MINUTE, zonedParts } from "@/contracts/logic"
import { clockAt, weeksAhead } from "@/lib/hour-rows"
import type { Booking } from "@/pages/show/rehearsals/bookings"
import {
  bestInWeek,
  countHours,
  type HourCount,
  mostFree,
  otherTimes,
  planUntil,
  type Situation,
  startFor,
  unknownIn,
} from "@/pages/show/rehearsals/planner/hour-counts"

const TZ = "Asia/Ho_Chi_Minh"
const [MON, TUE, WED, THU, FRI, SAT, SUN] = [
  "2026-12-28",
  "2026-12-29",
  "2026-12-30",
  "2026-12-31",
  "2027-01-01",
  "2027-01-02",
  "2027-01-03",
]
const WEEK = [MON, TUE, WED, THU, FRI, SAT, SUN]
/** 17.5 is 17:30, 25 is one o'clock in the next night. */
const time = (ymd: string, from: number, to: number): Interval => ({
  start: clockAt(ymd, 0, TZ) + from * HOUR,
  end: clockAt(ymd, 0, TZ) + to * HOUR,
})
const at = (ymd: string, hour: number) => time(ymd, hour, hour).start
const said = (ms: number) => {
  const { ymd, hm } = zonedParts(ms, TZ)
  return `${ymd} ${hm}`
}

const rehearsal = (
  range: Interval,
  calledMemberIds: string[],
  spaceId = "show"
): Booking => ({
  id: `${range.start}`,
  spaceId,
  location: "",
  calledMemberIds,
  ...range,
})
/** On Monday morning, with three people and a show in two weeks. */
const situation = (
  slots: Record<string, Interval[]>,
  more: Partial<Situation> = {}
): Situation => ({
  ids: ["an", "binh", "chi"],
  slotsByMember: new Map(Object.entries(slots)),
  others: [],
  spaceId: "show",
  showStart: at("2027-01-14", 19.5),
  now: at(MON, 6),
  timeZone: TZ,
  ...more,
})
const week = (s: Situation, halves?: number[]) => {
  const { rows, cells } = countHours(s, WEEK, FREE_HOURS, halves)
  const cell = (ymd: string, hour: number) =>
    cells[rows.findIndex(({ from }) => from === hour)][WEEK.indexOf(ymd)]
  return {
    rows,
    cell,
    open: (ymd: string, hour: number) => cell(ymd, hour) as HourCount,
  }
}

describe("the numbers", () => {
  it("counts who is free for the whole hour", () => {
    const { open } = week(
      situation({
        an: [time(TUE, 18, 22)],
        binh: [time(TUE, 18.25, 20.5)],
        // Two that touch are one.
        chi: [time(TUE, 19.5, 21), time(TUE, 18, 19.5)],
      })
    )
    expect([17, 18, 19, 20, 21].map((h) => open(TUE, h).free)).toEqual([
      0, 2, 3, 2, 1,
    ])
    expect(open(TUE, 18).start).toBe(at(TUE, 18))
  })

  it("counts each half of an hour that is open", () => {
    const { open, rows } = week(
      situation({
        an: [time(TUE, 17.5, 22)],
        binh: [time(TUE, 17, 18)],
        chi: [time(TUE, 17.75, 22)],
      }),
      [17]
    )
    expect(rows).toHaveLength(16)
    expect([17, 17.5, 18].map((h) => open(TUE, h).free)).toEqual([1, 2, 2])
    expect(open(TUE, 17.5)).toMatchObject({
      hour: time(TUE, 17.5, 18),
      start: at(TUE, 17.5),
    })
  })

  it("does not begin in a half that has begun", () => {
    const now = at(THU, 17) + 10 * MINUTE
    const { open, cell } = week(situation({}, { now }), [17])
    expect(cell(THU, 17)).toBe("over")
    expect(open(THU, 17.5).start).toBe(at(THU, 17.5))
    expect(open(FRI, 17).start).toBe(at(FRI, 17))
    // As one hour it begins with its second half, as before.
    expect(week(situation({}, { now })).open(THU, 17).start).toBe(at(THU, 17.5))
  })

  it("leaves out who is in another rehearsal, of any show", () => {
    const free = [time(SAT, 9, 22)]
    const { open } = week(
      situation(
        { an: free, binh: free, chi: free },
        {
          others: [
            rehearsal(time(SAT, 14, 15.5), ["an", "binh"]),
            rehearsal(time(SAT, 19, 21), ["chi"], ""),
          ],
        }
      )
    )
    expect(
      [13, 14, 15, 16, 18, 19, 20, 21].map((h) => open(SAT, h).free)
    ).toEqual([3, 1, 1, 3, 3, 2, 2, 3])
  })

  it("counts an hour that has begun from the next half hour on", () => {
    const { open, cell } = week(
      situation(
        { an: [time(THU, 17, 22)], binh: [time(THU, 17.5, 22)] },
        { now: at(THU, 17) + 25 * MINUTE }
      )
    )
    expect(open(THU, 17)).toMatchObject({ free: 2, start: at(THU, 17.5) })
    expect(open(THU, 18).start).toBe(at(THU, 18))
    expect(cell(THU, 16)).toBe("over")
    expect(cell(WED, 21)).toBe("over")
  })

  it("begins at the half hours of the club's clock", () => {
    const timeZone = "Asia/Kathmandu"
    const { rows, cells } = countHours(
      situation(
        {},
        { timeZone, now: clockAt(THU, 17, timeZone) + 10 * MINUTE }
      ),
      WEEK,
      FREE_HOURS
    )
    const row = rows.findIndex(({ from }) => from === 17)
    const { start } = cells[row][3] as HourCount
    expect(zonedParts(start, timeZone).hm).toBe("17:30")
  })

  it("ends when the show begins", () => {
    const showStart = at(SAT, 19.5)
    const { cell, open } = week(situation({}, { showStart }))
    expect(open(SAT, 18).free).toBe(0)
    expect([cell(SAT, 19), cell(SAT, 20), cell(SUN, 7)]).toEqual([
      "after-show",
      "after-show",
      "after-show",
    ])
    // A show that is over may have another date.
    const over = situation({}, { showStart: at(MON, 5) })
    expect(week(over).open(SAT, 20).free).toBe(0)
    expect(planUntil(over)).toBe(Infinity)
  })

  it("has a row for every other hour with somebody free or a rehearsal", () => {
    const s = situation(
      { an: [time(TUE, 22, 23.5)], binh: [time("2027-01-05", 5, 6)] },
      { others: [rehearsal(time(SUN, 6, 8), [])] }
    )
    const { rows, open } = week(s)
    expect(rows.map(({ from }) => from)).toEqual(
      Array.from({ length: 18 }, (_, i) => 6 + i)
    )
    expect([open(TUE, 22).free, open(TUE, 23).free]).toEqual([1, 0])
    // Somebody who is not needed says nothing.
    expect(week({ ...s, ids: ["binh"], others: [] }).rows).toHaveLength(15)
    expect(
      week({ ...s, others: [rehearsal(time(SUN, 6, 8), [], "other")] }).rows
    ).toHaveLength(17)
  })

  it("knows the rehearsals of this show, two in a row as one", () => {
    const { open } = week(
      situation(
        {},
        {
          others: [
            rehearsal(time(SAT, 14, 15.5), []),
            rehearsal(time(SAT, 15.5, 17), []),
            rehearsal(time(SAT, 19, 21), [], "other"),
          ],
        }
      )
    )
    expect(open(SAT, 15).planned).toEqual([time(SAT, 14, 17)])
    expect(open(SAT, 17).planned).toEqual([])
    expect(open(SAT, 19).planned).toEqual([])
  })

  it("has one scale for all weeks", () => {
    const s = situation({ an: [time(TUE, 18, 20)], binh: [], dung: [] })
    expect(mostFree(s)).toBe(1)
    expect(mostFree({ ...s, ids: [] })).toBe(1)
  })
})

it("does not know who has marked nothing in that week", () => {
  const s = situation(
    { an: [time(MON, 7, 8)], binh: [time("2027-01-05", 18, 20)] },
    { now: at(THU, 12) }
  )
  const [first, second, third] = weeksAhead(FREE_HOURS, TZ, s.now)
  // A day that is over counts: they have thought about this week.
  expect(unknownIn(s, first.days)).toEqual(["binh", "chi"])
  expect(unknownIn(s, second.days)).toEqual(["an", "chi"])
  expect(unknownIn(s, third.days)).toEqual(["an", "binh", "chi"])
})

describe("the best time of the week", () => {
  const best = (s: Situation, minutes = 120, days = WEEK) => {
    const found = bestInWeek(s, days, minutes, "19:00")
    return found && found !== "nobody"
      ? `${said(found.start)}, ${found.free}`
      : found
  }

  it("is when most people are free, at the usual hour if there is room", () => {
    const s = situation({
      an: [time(TUE, 18, 22), time(SUN, 13, 22)],
      binh: [time(TUE, 18, 22), time(SUN, 14, 22)],
      chi: [time(SUN, 9, 17)],
    })
    expect(best(s)).toBe(`${SUN} 15:00, 3`)
    expect(best({ ...s, ids: ["an", "binh"] })).toBe(`${SUN} 19:00, 2`)
    // Nobody is free for that long.
    expect(best(s, 600)).toBe("nobody")
    expect(best(situation({}))).toBe("nobody")
  })

  it("looks at the whole day, and only at this week from now on", () => {
    const s = situation(
      {
        an: [time(MON, 18, 22), time(WED, 22, 24), time("2027-01-05", 8, 22)],
        binh: [time(MON, 18, 22), time("2027-01-05", 8, 22)],
      },
      { now: at(TUE, 12) }
    )
    expect(best(s)).toBe(`${WED} 22:00, 1`)
  })

  it("is on a day before the show", () => {
    const s = situation(
      { an: [time(THU, 18, 20), time(FRI, 8, 18), time(SAT, 8, 18)] },
      { showStart: at(FRI, 19) }
    )
    expect(best(s)).toBe(`${THU} 18:00, 1`)
    expect(best({ ...s, now: at(FRI, 8) })).toBeNull()
    expect(best({ ...s, showStart: at(SUN, 0) })).toBe(`${FRI} 16:00, 1`)
  })
})

describe("a pressed hour", () => {
  const press = (s: Situation, ymd: string, hour: number, minutes = 120) => {
    const { rows, open } = week(s, hour % 1 ? [Math.floor(hour)] : [])
    return said(startFor(s, open(ymd, hour), rows, minutes))
  }

  it("is when the rehearsal begins", () => {
    expect(press(situation({}), SAT, 17)).toBe(`${SAT} 17:00`)
    const late = situation({}, { now: at(SAT, 17) + 25 * MINUTE })
    expect(press(late, SAT, 17)).toBe(`${SAT} 17:30`)
    expect(press(situation({}), SAT, 17.5)).toBe(`${SAT} 17:30`)
  })

  it("ends with the last row", () => {
    expect(press(situation({}), SAT, 21)).toBe(`${SAT} 20:00`)
    expect(press(situation({ an: [time(TUE, 22, 23)] }), SAT, 21)).toBe(
      `${SAT} 21:00`
    )
    // Never before now.
    const late = situation({}, { now: at(SAT, 21) + 10 * MINUTE })
    expect(press(late, SAT, 21)).toBe(`${SAT} 21:30`)
  })

  it("ends when the show begins", () => {
    const s = situation({}, { showStart: at(SAT, 19.5) })
    expect(press(s, SAT, 18)).toBe(`${SAT} 17:30`)
    expect(press(s, SAT, 17)).toBe(`${SAT} 17:00`)
    expect(press(s, FRI, 21, 90)).toBe(`${FRI} 20:30`)
  })
})

describe("free at other times", () => {
  const range = time(SAT, 17, 19)
  const say = (...slots: Interval[]) => otherTimes(slots, range, TZ)

  it("says from when, or until when", () => {
    expect(say(time(SAT, 9, 12), time(SAT, 18, 22))).toEqual({
      kind: "from",
      at: at(SAT, 18),
    })
    expect(say(time(SAT, 13, 18))).toEqual({ kind: "until", at: at(SAT, 18) })
    // Two that touch are one.
    expect(say(time(SAT, 13, 17.5), time(SAT, 17.5, 18.5))).toEqual({
      kind: "until",
      at: at(SAT, 18.5),
    })
  })

  it("says all times of the day when it is neither", () => {
    const morning = time(SAT, 9, 12)
    const between = time(SAT, 17.5, 18.5)
    expect(say(between, morning, time(FRI, 17, 19))).toEqual({
      kind: "that-day",
      times: [morning, between],
    })
    expect(say(time(SAT, 13, 17.5), time(SAT, 18, 22))).toMatchObject({
      kind: "that-day",
      times: { length: 2 },
    })
  })

  it("says that there is nothing on that day", () => {
    expect(say(time(FRI, 17, 19))).toEqual({ kind: "none" })
    // The night before belongs to the day before, unless the rehearsal is in it.
    const night = time(FRI, 22, 25)
    expect(say(night)).toEqual({ kind: "none" })
    expect(otherTimes([night], time(SAT, 0, 2), TZ)).toEqual({
      kind: "until",
      at: at(SAT, 1),
    })
  })

  it("knows the last hours of a time that goes on over days", () => {
    expect(say({ start: at(FRI, 8), end: at(SAT, 12) })).toEqual({
      kind: "that-day",
      times: [time(SAT, 0, 12)],
    })
  })
})
