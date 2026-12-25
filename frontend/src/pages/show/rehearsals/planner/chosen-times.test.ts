import { describe, expect, it } from "vitest"

import { DAY, HOUR } from "@/contracts/logic"
import { why } from "@/contracts/problems"
import { NOW } from "@/lib/overview.fixture"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import { validateTimes } from "@/pages/show/rehearsals/planner/checks"
import {
  askedAgainWhenLonger,
  chosenTimes,
  tooMany,
  whyNot,
  withoutTime,
  withTime,
} from "@/pages/show/rehearsals/planner/chosen-times"
import {
  emptyValues,
  valuesFromPoll,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"

const SONG = "0196a000-0000-7000-8000-000000000001"
const timeZone = "Asia/Ho_Chi_Minh"
const around = { now: NOW, timeZone }
/** 19:00 in the club, `day` days after Wed 23 Dec. */
const evening = (day: number) => NOW + day * DAY + 10 * HOUR
const nothing = { times: [], without: [] }
const form = (more: Partial<RehearsalFormValues>): RehearsalFormValues => ({
  ...emptyValues([SONG]),
  together: true,
  ...more,
})
const SIX = "0196a000-0000-7000-8000-000000000006"
const saved = [aPollTime(5, [says("an", "yes")]), aPollTime(6, [], { id: SIX })]
const poll = aPoll(saved, { songIds: [SONG], version: 4 })

describe("the list of times", () => {
  it("is what is stored and stays, with what is new, the soonest first", () => {
    const values = { times: [evening(4)], without: [evening(6)] }
    expect(chosenTimes({ ...values, durationMinutes: 90 }, saved)).toEqual([
      { start: evening(4), end: evening(4) + 1.5 * HOUR },
      { start: evening(5), end: evening(5) + 1.5 * HOUR, saved: saved[0] },
    ])
  })

  it("brings back one that was taken off, instead of adding it anew without its answers", () => {
    const off = withoutTime(nothing, saved, evening(5))
    expect(off).toEqual({ times: [], without: [evening(5)] })
    expect(withTime(off, saved, evening(5))).toEqual(nothing)
  })

  it("has a time once, also when somebody suggests the same one meanwhile", () => {
    const mine = withTime(nothing, [], evening(5))
    expect(withTime(mine, [], evening(5))).toEqual(mine)
    expect(chosenTimes({ ...mine, durationMinutes: 120 }, saved)).toHaveLength(
      2
    )
    expect(withoutTime(mine, saved, evening(5))).toEqual({
      times: [],
      without: [evening(5)],
    })
  })
})

describe("what makes a time impossible", () => {
  it("is the past, the end of the day, and the time it has", () => {
    expect(whyNot(NOW, 60, around)).toBe(why("time/past"))
    // 22:00 to 24:00 is one day still.
    expect(whyNot(evening(5) + 3 * HOUR, 120, around)).toBeUndefined()
    expect(whyNot(evening(5) + 3 * HOUR, 150, around)).toBe(
      why("poll/past-midnight")
    )
    expect(whyNot(evening(5), 120, { ...around, present: evening(5) })).toBe(
      why("poll/present-time")
    )
  })

  it("is not how many members have suggested", () => {
    const suggested = [7, 8, 9].map((day) =>
      aPollTime(day, [], {
        suggestedBy: { memberId: "an", name: "An" },
      })
    )
    const six = [10, 11, 12, 13, 14, 15].map(evening)
    const list = (times: number[]) =>
      chosenTimes({ times, without: [], durationMinutes: 60 }, suggested)
    expect(tooMany(list(six))).toBeUndefined()
    expect(tooMany(list([...six, evening(16)]))).toBe(
      why("poll/max-times", { max: 6 })
    )
  })
})

describe("the request", () => {
  const send = (
    values: RehearsalFormValues,
    ...rest: [of?: typeof poll, more?: { onlyTimes?: boolean }]
  ) => validateTimes(values, rest[0], { ...around, ...rest[1] })

  it("needs songs and a time, but no place", () => {
    expect(send(form({ songIds: [] }))).toEqual({
      ok: false,
      errors: { songIds: why("song/none"), times: why("poll/none") },
    })
    expect(send(form({ times: [evening(5)] }))).toMatchObject({
      ok: true,
      input: { location: "", addTimes: [new Date(evening(5)).toISOString()] },
    })
  })

  it("takes the time that is filled in, also when nobody has added it", () => {
    const typed = form({ times: [evening(5)], date: "2026-12-30" })
    expect(send(typed)).toMatchObject({
      input: {
        addTimes: [evening(5), evening(7)].map((ms) =>
          new Date(ms).toISOString()
        ),
      },
    })
  })

  it("says what is wrong with a time that became too long for its day", () => {
    const late = form({ times: [evening(5) + 3 * HOUR], durationMinutes: 180 })
    expect(send(late)).toEqual({
      ok: false,
      errors: { times: why("poll/past-midnight") },
    })
  })

  it("names only what changes, so that a time somebody suggests meanwhile stays", () => {
    const values = {
      ...valuesFromPoll(poll, timeZone),
      times: [evening(8)],
      without: [evening(6)],
    }
    expect(
      send(values, { ...poll, times: [...saved, aPollTime(9)] })
    ).toMatchObject({
      ok: true,
      input: {
        addTimes: [new Date(evening(8)).toISOString()],
        removeTimeIds: [SIX],
        version: 4,
      },
    })
  })

  it("refuses to take off the last one", () => {
    const values = {
      ...valuesFromPoll(poll, timeZone),
      without: [evening(5), evening(6)],
    }
    expect(send(values, poll)).toEqual({
      ok: false,
      errors: { times: why("poll/none") },
    })
  })

  it("asks for nothing but times when the rehearsal has one, also when its songs have left the setlist", () => {
    const values = form({ songIds: [], times: [evening(8)] })
    expect(send(values, undefined, { onlyTimes: true }).ok).toBe(true)
  })
})

it("counts who has to answer once more when it gets longer", () => {
  const times = [
    aPollTime(5, [says("me", "yes"), says("an", "yes"), says("lan", "no")]),
    aPollTime(6, [says("an", "late")]),
  ]
  expect(askedAgainWhenLonger(times, "me")).toBe(1)
})
