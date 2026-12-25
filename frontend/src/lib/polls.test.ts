import { describe, expect, it } from "vitest"

import { DAY, HOUR } from "@/contracts/logic"
import { NOW } from "@/lib/overview.fixture"
import {
  freeButSilent,
  openTimes,
  plannedWith,
  pollName,
  pollNameInside,
  pollNameSent,
  readyTimes,
  silentIn,
  spanOfTime,
  timesInFreeTime,
  timesToSuggest,
  whoComes,
} from "@/lib/polls"
import { aPoll, aPollTime, says } from "@/lib/polls.fixture"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const t = en.core
const plain = (text: string | undefined) => text?.replaceAll("\u00a0", " ")
const free = (day: number, from: number, to: number) => ({
  start: NOW + day * DAY + (from - 9) * HOUR,
  end: NOW + day * DAY + (to - 9) * HOUR,
})

describe("the name of a rehearsal without a time", () => {
  it("is its songs, or the whole show", () => {
    const poll = aPoll([])
    expect(pollName(t, poll)).toBe("“Tình Cờ” and 1 more song")
    expect(plain(pollName(vi.core, poll))).toBe("“Tình Cờ” và 1 bài khác")
    const all = aPoll([], { fullCast: true, songIds: [], firstSong: null })
    expect(pollName(vi.core, all)).toBe("Tập cả chương trình")
    expect(pollNameInside(vi.core, all)).toBe("cả chương trình")
    // The name of the show stands in the message anyway.
    expect(pollNameSent(t, all)).toBeNull()
  })

  it("does without them when all its songs were removed", () => {
    const poll = aPoll([], { songIds: [], firstSong: null })
    expect(pollName(vi.core, poll)).toBe("Buổi tập")
    expect(pollNameSent(t, poll)).toBeNull()
  })
})

describe("who can come", () => {
  it("says it in one sentence once nobody is missing", () => {
    const all = [says("me", "yes"), says("an", "yes"), says("lan", "yes")]
    expect(whoComes(t, aPollTime(5, all), "me")?.settled).toBe(
      t.shared.poll.everyone
    )
    const late = [...all.slice(0, 2), says("lan", "late")]
    expect(whoComes(t, aPollTime(5, late), "me")?.settled).toBe(
      t.shared.poll.nobodyMissing
    )
    expect(whoComes(t, aPollTime(5, all.slice(0, 2)), "me")?.settled).toBe("")
  })

  it("names those who can come, and only counts the others", () => {
    const time = aPollTime(5, [
      says("an", "yes", "Minh An"),
      says("lan", "no", "Lan"),
    ])
    const who = whoComes(vi.core, time, "me")!.who
    expect(plain(who)).toBe("Minh An đến được, 1 không đến được")
    expect(who).not.toContain("Lan")
  })

  it("leaves the reader out where their own answer stands beside it", () => {
    const time = aPollTime(5, [says("me", "no"), says("an", "yes", "Minh An")])
    expect(plain(whoComes(vi.core, time, "me", true)!.who)).toBe(
      "Minh An đến được"
    )
  })

  it("says nothing to people who are not told", () => {
    expect(whoComes(t, { ...aPollTime(5), counts: null }, "me")).toBeNull()
  })
})

it("knows what is open, who has said nothing at all, and what can be set at once", () => {
  const both = aPoll([
    aPollTime(5, [says("me", "yes"), says("an", "no")], { canSet: true }),
    aPollTime(6, [says("me", "yes"), says("an", "yes"), says("lan", "late")], {
      canSet: true,
    }),
    aPollTime(7, [says("an", "yes")]),
  ])
  expect(openTimes(both, "me").map((time) => time.id)).toEqual(["t7"])
  expect(silentIn(both)).toEqual([])
  expect(silentIn(aPoll([aPollTime(5, [says("an", "yes")])]))).toEqual([
    "me",
    "lan",
  ])
  expect(readyTimes(both).map((time) => time.id)).toEqual(["t6"])
})

it("counts the songs as planned until the last of the times is over", () => {
  const poll = aPoll([aPollTime(5), aPollTime(7)])
  expect(plannedWith([], [poll, aPoll([])])).toEqual([
    { endsAt: poll.times[1].endsAt, fullCast: false, songIds: poll.songIds },
  ])
})

describe("free time", () => {
  it("answers only the times that lie wholly in it, and never one with a clash", () => {
    const times = [
      aPollTime(5),
      aPollTime(6),
      aPollTime(7),
      aPollTime(8, [], { clash: "Acoustic Night" }),
    ]
    const slots = [
      // Two blocks that touch are one.
      free(5, 18, 20),
      free(5, 20, 22),
      // Not until the end.
      free(6, 18, 20),
      free(8, 18, 22),
    ]
    expect(timesInFreeTime(times, slots).map((time) => time.id)).toEqual(["t5"])
  })

  it("is a guess about those who have not answered", () => {
    const time = aPollTime(5, [says("an", "no")])
    const slots = new Map([
      ["an", [free(5, 18, 22)]],
      ["lan", [free(5, 18, 22)]],
      ["me", [free(5, 20, 22)]],
    ])
    expect(freeButSilent(time, aPoll([time]), slots)).toEqual(["lan"])
  })
})

describe("times to suggest", () => {
  const ask = {
    busy: [],
    taken: [],
    minutes: 120,
    usualStart: "19:00",
    showAt: NOW + 30 * DAY,
    now: NOW,
    timeZone: "Asia/Ho_Chi_Minh",
  }

  it("begins the day after tomorrow, at the usual hour", () => {
    const slots = [free(1, 18, 23), free(2, 8, 23), free(3, 8, 12)]
    expect(timesToSuggest({ ...ask, slots })).toEqual([
      free(2, 19, 21),
      free(3, 10, 12),
    ])
  })

  it("leaves out what is there already, other rehearsals, and what ends after the show", () => {
    const slots = [2, 3, 4, 5].map((day) => free(day, 19, 21))
    expect(
      timesToSuggest({
        ...ask,
        slots,
        taken: [spanOfTime(aPollTime(2))],
        busy: [free(3, 20, 22)],
        showAt: free(5, 20, 21).start,
      })
    ).toEqual([free(4, 19, 21)])
  })

  it("offers four at most, the soonest first", () => {
    const slots = [2, 3, 4, 5, 6, 7].map((day) => free(day, 19, 21))
    expect(timesToSuggest({ ...ask, slots })).toEqual(slots.slice(0, 4))
  })
})
