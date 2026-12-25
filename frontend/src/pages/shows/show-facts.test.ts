import { describe, expect, it } from "vitest"

import { lineupFact, myFact, myPastFact } from "@/pages/shows/show-facts"
import { en } from "@/test/setup-texts"

describe("lineupFact", () => {
  it("gives the number of songs and how long they last", () => {
    const fact = (
      lineupCount: number,
      lineupSeconds: number,
      lineupEstimated: boolean
    ) =>
      lineupFact(en.core, {
        lineupCount,
        lineupSeconds,
        lineupEstimated,
      }).replaceAll("\u00a0", " ")
    expect(fact(12, 2880, false)).toBe("12 songs, 48 min")
    // A song without a length makes it a guess.
    expect(fact(12, 2880, true)).toBe("12 songs, about 48 min")
    expect(fact(1, 240, true)).toBe("1 song, about 4 min")
  })

  it("says so while the lineup is empty", () => {
    const empty = { lineupCount: 0, lineupSeconds: 0, lineupEstimated: false }
    expect(lineupFact(en.core, empty)).toBe("No songs yet")
  })
})

describe("myFact", () => {
  it("says what the caller does in the show", () => {
    expect(myFact(en.core, { mySongCount: 1, myRole: "member" })).toBe(
      "You have 1 song"
    )
    expect(myFact(en.core, { mySongCount: 0, myRole: "member" })).toBe(
      "You don't have a song yet"
    )
    expect(myFact(en.core, { mySongCount: 0, myRole: null })).toBe(
      "You're not in this show"
    )
  })
})

it("says what the caller did in a show that is over, and nothing when that was nothing", () => {
  expect(myPastFact(en.core, { mySongCount: 4 })).toBe("You performed 4 songs")
  expect(myPastFact(en.core, { mySongCount: 0 })).toBeNull()
})
