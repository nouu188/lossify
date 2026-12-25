import { describe, expect, it } from "vitest"

import type { RankedWindow } from "@/contracts/logic"
import type { FreeTimeSaid } from "@/lib/free-time"
import {
  distinctWindows,
  roomWords,
  windowWords,
} from "@/pages/show/rehearsals/planner/window-words"
import { en } from "@/test/setup-texts"

const t = { ...en.core, ...en.show }

const free = (
  availableIds: string[],
  start = 18,
  end = 20,
  missingIds: string[] = ["x"]
): RankedWindow => ({ start, end, availableIds, missingIds, busyIds: [] })

const say = (
  missingIds: string[],
  busyIds: string[] = [],
  said: Record<string, FreeTimeSaid> = {}
) =>
  windowWords(
    t,
    { start: 5, end: 7, availableIds: [], missingIds, busyIds },
    { nameOf: (id) => id, saidAbout: (id) => said[id] ?? "other-times" }
  )

describe("windowWords", () => {
  it("says who marked other times, and who is at another rehearsal", () => {
    expect(say(["Thu", "Vũ", "An"], ["Thu"])).toBe(
      "An and Vũ marked other times. Thu is at another rehearsal."
    )
    expect(say(["Thu", "An"], ["Thu", "An"])).toBe(
      "An and Thu are at another rehearsal."
    )
  })

  it("names three and counts more", () => {
    expect(say(["Thu", "An", "Vũ"])).toBe("An, Thu and Vũ marked other times.")
    expect(say(["Thu", "An", "Vũ", "Duy", "Chi"])).toBe(
      "An, Chi and 3 more marked other times."
    )
  })

  it("leaves out who has marked nothing: that is said once for all times", () => {
    expect(say(["Thu", "An"], [], { Thu: "nothing" })).toBe(
      "An marked other times."
    )
    expect(say(["Thu"], [], { Thu: "nothing" })).toBe("")
  })

  it("does not take a week in which nothing is marked for a no", () => {
    expect(say(["Thu", "An"], [], { Thu: "not-that-week" })).toBe(
      "An marked other times. Thu hasn't marked that week."
    )
  })

  it("says when nobody is missing", () => {
    expect(say([])).toBe("Everyone is free.")
  })
})

describe("distinctWindows", () => {
  it("offers an evening once when the other times only have fewer of the same people", () => {
    const best = free(["An", "Vũ", "Thu"], 19, 21)
    expect(
      distinctWindows([
        best,
        free(["An", "Vũ"], 18, 20.5),
        free(["An"], 19.5, 22),
      ])
    ).toEqual([best])
  })

  it("keeps a time at which somebody else can come, and one at another hour", () => {
    const times = [
      free(["An", "Vũ"], 19, 21),
      free(["An", "Thu"], 18, 20),
      free(["An"], 9, 11),
    ]
    expect(distinctWindows(times)).toEqual(times)
  })
})

it("says that a time works only when everybody can come", () => {
  expect(
    roomWords(t, free(["An"], 19, 22, []), { from: "19:00", to: "22:00" })
  ).toBe("Any time from 19:00 to 22:00 works.")
  expect(roomWords(t, free(["An", "Vũ"]), { from: "19:30", to: "22:00" })).toBe(
    "The same 2 people are free from 19:30 to 22:00."
  )
  expect(roomWords(t, free(["An"]), { from: "19:30", to: "22:00" })).toBe(
    "The same person is free from 19:30 to 22:00."
  )
})
