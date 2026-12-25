import { describe, expect, it } from "vitest"

import { FREE_HOURS } from "@/contracts/constants"
import {
  applyChange,
  HOUR,
  type Interval,
  zonedToInstant,
} from "@/contracts/logic"
import { weeksAhead } from "@/lib/hour-rows"
import {
  clockOf,
  copiesFor,
  emptyWeeksAfter,
  freeOnDay,
  halfHours,
  inPieces,
  slotsOn,
  usualTime,
  wayBack,
  weekBefore,
  weekdayEvenings,
} from "@/pages/availability/free-hours"

const TZ = "Asia/Ho_Chi_Minh"
const at = (ymd: string, hm: string) => zonedToInstant(ymd, hm, TZ).getTime()
const time = (ymd: string, from: string, to: string): Interval => ({
  start: at(ymd, from),
  end: at(ymd, to),
})
/** From 22:00 until one in the night. */
const night = (ymd: string): Interval => ({
  start: at(ymd, "22:00"),
  end: at(ymd, "22:00") + 3 * HOUR,
})
/** Monday 7 to Sunday 13 December. */
const weekOf = (now: number) => weeksAhead(FREE_HOURS, TZ, now)
const WEDNESDAY = at("2026-12-09", "10:00")
const WEEKS = weekOf(WEDNESDAY)

describe("a day", () => {
  it("shows the end of the evening before, but is not where that begins", () => {
    const slots = [night("2026-12-09")]
    const spoken = (ymd: string) =>
      freeOnDay(slots, ymd, TZ).map((time) => clockOf(time, TZ))
    expect(spoken("2026-12-09")).toEqual([{ from: "22:00", to: "24:00" }])
    expect(spoken("2026-12-10")).toEqual([{ from: "00:00", to: "01:00" }])
    expect(slotsOn(slots, ["2026-12-09"], TZ)).toEqual(slots)
    expect(slotsOn(slots, ["2026-12-10"], TZ)).toEqual([])
  })
})

it("knows the hours with a time from or until half past, and no quarters", () => {
  const slots = [
    time("2026-12-10", "17:30", "22:00"),
    time("2026-12-11", "18:15", "20:30"),
    time("2026-12-12", "08:45", "09:00"),
  ]
  expect(halfHours(slots, TZ)).toEqual([17, 20])
})

describe("wayBack", () => {
  it("takes back one change and keeps what came after it", () => {
    const before = [time("2026-12-10", "18:00", "20:00")]
    const after = [time("2026-12-10", "19:00", "22:00")]
    const later = time("2026-12-11", "07:00", "08:00")
    expect(applyChange([...after, later], wayBack(before, after))).toEqual([
      ...before,
      later,
    ])
  })
})

describe("weekBefore", () => {
  const taken = (slots: Interval[], n: number, now = WEDNESDAY) =>
    weekBefore(slots, weekOf(now)[n].days, TZ, now)

  it("takes the times of the week before, by the clock", () => {
    const found = taken([time("2026-12-08", "17:30", "21:15")], 1)
    expect(found?.days[0]).toBe("2026-12-07")
    expect(found?.times).toEqual([time("2026-12-15", "17:30", "21:15")])
  })

  it("leaves out what is over by now", () => {
    const found = taken(
      [
        time("2026-12-01", "18:00", "22:00"),
        time("2026-12-02", "07:00", "09:00"),
        time("2026-12-05", "14:00", "17:00"),
      ],
      0
    )
    expect(found?.times).toEqual([time("2026-12-12", "14:00", "17:00")])
  })

  it("fills the days that were over before somebody marked this week from further back", () => {
    const found = taken(
      [
        // Two Mondays ago, and a Thursday that this week says something else about.
        time("2026-11-30", "18:00", "22:00"),
        time("2026-12-03", "07:00", "12:00"),
        time("2026-12-10", "13:00", "18:00"),
      ],
      1
    )
    expect(found?.times).toEqual([
      time("2026-12-14", "18:00", "22:00"),
      time("2026-12-17", "13:00", "18:00"),
    ])
  })

  it("does not fill days that are still ahead: they are not free", () => {
    const found = taken(
      [
        time("2026-12-04", "18:00", "22:00"),
        time("2026-12-10", "13:00", "18:00"),
      ],
      1
    )
    expect(found?.times).toEqual([time("2026-12-17", "13:00", "18:00")])
  })

  it("goes back up to four weeks, and says which one it was", () => {
    const found = taken([time("2026-11-24", "18:00", "22:00")], 1)
    expect(found?.days[0]).toBe("2026-11-23")
    expect(found?.times).toEqual([time("2026-12-15", "18:00", "22:00")])
    expect(taken([time("2026-11-15", "18:00", "22:00")], 1)).toBeNull()
  })

  it("takes a late Sunday along as a whole", () => {
    expect(taken([night("2026-12-13")], 1)?.times).toEqual([
      night("2026-12-20"),
    ])
  })
})

describe("copies for the empty weeks", () => {
  const empty = (slots: Interval[], n: number, now = WEDNESDAY) => {
    const weeks = weekOf(now)
    return emptyWeeksAfter(slots, weeks[n], weeks, TZ, now).map(({ n }) => n)
  }

  it("go to later weeks in which nothing is marked", () => {
    expect(empty([], 1)).toEqual([2, 3])
    expect(empty([time("2026-12-27", "07:00", "08:00")], 1)).toEqual([3])
    expect(empty([], 3)).toEqual([])
  })

  it("never come from a week that has begun", () => {
    expect(empty([], 0)).toEqual([])
    const beforeMonday = at("2026-12-07", "06:00")
    expect(empty([], 0, beforeMonday)).toEqual([1, 2, 3])
  })

  it("have the same hours, and a late Sunday as a whole", () => {
    const slots = [time("2026-12-15", "17:30", "21:00"), night("2026-12-20")]
    expect(copiesFor(slots, WEEKS[1], [WEEKS[2], WEEKS[3]], TZ)).toEqual([
      time("2026-12-22", "17:30", "21:00"),
      night("2026-12-27"),
      time("2026-12-29", "17:30", "21:00"),
      night("2027-01-03"),
    ])
  })
})

describe("the evenings from Monday to Friday", () => {
  it("are those that are ahead, and today's from this hour on", () => {
    const evenings = weekdayEvenings(
      WEEKS[0].days,
      TZ,
      at("2026-12-10", "19:10")
    )
    expect(evenings).toEqual([
      time("2026-12-10", "19:00", "22:00"),
      time("2026-12-11", "18:00", "22:00"),
    ])
  })
})

describe("usualTime", () => {
  const usual = (hm: string) =>
    usualTime("2026-12-09", TZ, at("2026-12-09", hm))

  it("is the evening, or what is left of it", () => {
    expect(usualTime("2026-12-10", TZ, WEDNESDAY)).toEqual({
      from: "18:00",
      to: "22:00",
      isOver: false,
    })
    expect(usual("18:00").from).toBe("18:00")
    expect(usual("18:01").from).toBe("18:30")
    expect(usual("21:20")).toEqual({
      from: "21:30",
      to: "22:00",
      isOver: false,
    })
  })

  it("is the rest of the day once the evening is over", () => {
    expect(usual("21:40")).toEqual({ from: "22:00", to: "24:00", isOver: true })
    expect(usual("23:50")).toEqual({ from: "23:30", to: "24:00", isOver: true })
  })
})

describe("inPieces", () => {
  it("cuts what is longer than the server takes, without a gap", () => {
    const evening = time("2026-12-03", "18:00", "22:00")
    expect(inPieces(evening)).toEqual([evening])
    const start = at("2026-12-03", "06:00")
    const [first, second, ...more] = inPieces({ start, end: start + 20 * HOUR })
    expect(first).toEqual({ start, end: start + 16 * HOUR })
    expect(second).toEqual({ start: first.end, end: start + 20 * HOUR })
    expect(more).toEqual([])
  })
})

describe("two weeks without a gap", () => {
  const both = {
    start: at("2026-12-14", "00:00"),
    end: at("2026-12-28", "00:00"),
  }

  it("are two weeks: each is marked, copied and cleared by itself", () => {
    const [, first, second, third] = WEEKS
    expect(slotsOn([both], third.days, TZ)).toEqual([])
    const times = slotsOn([both], second.days, TZ)
    expect(times).toHaveLength(7)
    expect(applyChange([both], { add: [], remove: times })).toEqual([
      { start: both.start, end: at("2026-12-21", "00:00") },
    ])
    expect(
      emptyWeeksAfter([both], first, WEEKS, TZ, WEDNESDAY).map(({ n }) => n)
    ).toEqual([3])
  })
})
