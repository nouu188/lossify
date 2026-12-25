import { describe, expect, it } from "vitest"

import {
  again,
  arrive,
  back,
  before,
  begin,
  chosenOf,
  countOf,
  decide,
  isStuck,
  lose,
  mark,
  newAnswers,
  type Sorting,
} from "@/pages/show/pictures/sort/sorting"

/** `answers`: "." open, "0" skipped, "1" chosen, "2" one of the best. */
const portion = (answers: string) =>
  [...answers].map((letter, i) => ({
    driveId: `picture-${i}`,
    resourceKey: null,
    // With gaps: nobody can see the ones in between.
    at: i * 2,
    answer: ([null, "skip", "choose", "best"] as const)[".012".indexOf(letter)],
  }))
const lettersOf = ({ items }: Sorting) =>
  items
    .map(({ answer, isDoubtful }) =>
      answer === null
        ? "."
        : answer === "failed"
          ? isDoubtful
            ? "?"
            : "!"
          : { skip: "0", choose: "1", best: "2" }[answer]
    )
    .join("")
const say = (state: Sorting, choices: string) =>
  [...choices].reduce(
    (now, choice) => decide(now, choice === "1" ? "choose" : "skip"),
    state
  )

describe("going through the pictures", () => {
  it("starts at the first open one", () => {
    expect(begin(portion("01..")).now).toBe(2)
    expect(begin(portion("0112")).now).toBeNull()
  })

  it("knows what the server does not know yet", () => {
    const state = begin(portion("...."), [
      { at: 0, answer: "choose" },
      { at: 2, answer: "failed" },
    ])
    expect(lettersOf(state)).toBe("1!..")
    expect(state.now).toBe(2)
  })

  it("goes on with each answer until none is left", () => {
    const state = say(begin(portion("...")), "10")
    expect(state.now).toBe(2)
    expect(countOf(state)).toEqual({ left: 1, seen: 2, lost: 0 })
    expect(say(state, "1").now).toBeNull()
  })

  it("goes back three and then on to the first open one", () => {
    const state = say(begin(portion("......")), "1010")
    const three = back(back(back(state)))
    expect(three.now).toBe(1)
    const changed = decide(three, "choose")
    expect(lettersOf(changed)).toBe("1110..")
    expect(changed.now).toBe(4)
  })

  it("stops at the first one, and comes back from the end", () => {
    const start = begin(portion(".."))
    expect(before(start)).toBeNull()
    expect(back(start)).toBe(start)
    const end = say(start, "11")
    expect(back(end).now).toBe(1)
    expect(back(back(back(end))).now).toBe(0)
  })

  it("passes over what did not load on the way back", () => {
    const state = arrive(lose(say(begin(portion("....")), "1")))
    expect(state.now).toBe(2)
    expect(back(state).now).toBe(0)
  })

  it("keeps one of the best when it is chosen once more", () => {
    const state = back(begin(portion("2.")))
    expect(lettersOf(decide(state, "choose"))).toBe("2.")
    expect(lettersOf(decide(state, "skip"))).toBe("0.")
  })
})

describe("the best ones", () => {
  it("are at most two of the chosen ones, also of what somebody else began", () => {
    const state = begin(portion("21110"))
    expect(chosenOf(state)).toHaveLength(4)
    const two = mark(state, 2)
    expect(lettersOf(two)).toBe("22110")
    expect(mark(two, 4)).toBe(two)
    expect(lettersOf(mark(mark(two, 0), 4))).toBe("12210")
    expect(mark(state, 8)).toBe(state)
  })
})

describe("pictures that do not load", () => {
  it("are told only after another one has loaded", () => {
    const before = say(begin(portion(".....")), "1")
    const lost = lose(before)
    expect(lettersOf(lost)).toBe("1?...")
    expect(newAnswers(before, lost)).toEqual([])
    const next = arrive(lost)
    expect(lettersOf(next)).toBe("1!...")
    expect(newAnswers(lost, next)).toEqual([{ at: 2, answer: "failed" }])
  })

  it("wait for a sign that the network is there, also the last one", () => {
    const end = lose(say(begin(portion("..")), "1"))
    expect(end.now).toBeNull()
    expect(countOf(end)).toEqual({ left: 0, seen: 1, lost: 1 })
    expect(newAnswers(end, arrive(end))).toEqual([{ at: 2, answer: "failed" }])
  })

  it("are the network when it is three in a row, and nobody is told", () => {
    const state = lose(lose(lose(begin(portion("1.....")))))
    expect(isStuck(state)).toBe(true)
    expect(lettersOf(state)).toBe("1???..")
    const tried = again(state)
    expect(lettersOf(tried)).toBe("1.....")
    expect([tried.now, isStuck(tried)]).toEqual([1, false])
  })

  it("do not take away an answer", () => {
    const state = lose(back(say(begin(portion("..")), "1")))
    expect(lettersOf(state)).toBe("1.")
    expect(state.now).toBe(1)
  })
})

it("tells the server every change, and each of them once", () => {
  const start = begin(portion("..1"))
  const one = decide(start, "choose")
  expect(newAnswers(start, one)).toEqual([{ at: 0, answer: "choose" }])
  const none = decide(back(one), "skip")
  expect(newAnswers(one, none)).toEqual([{ at: 0, answer: "skip" }])
  expect(newAnswers(none, back(none))).toEqual([])
  expect(newAnswers(none, mark(none, 4))).toEqual([{ at: 4, answer: "best" }])
})
