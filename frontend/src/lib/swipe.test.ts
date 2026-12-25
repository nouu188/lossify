import { describe, expect, it } from "vitest"

import { isAtEdge, isSwipeDown, swipeOf } from "@/lib/swipe"

describe("swipeOf", () => {
  it("brings the next one when the finger goes to the left", () => {
    expect(swipeOf({ dx: -120, dy: 10 })).toBe(1)
    expect(swipeOf({ dx: 120, dy: -10 })).toBe(-1)
  })

  it("leaves short ways, and those that go up or down, to the page", () => {
    expect(swipeOf({ dx: -30, dy: 0 })).toBeNull()
    expect(swipeOf({ dx: -100, dy: 90 })).toBeNull()
    expect(swipeOf({ dx: 0, dy: 200 })).toBeNull()
  })
})

it("puts a picture away only with a long way down", () => {
  expect(isSwipeDown({ dx: 10, dy: 120 })).toBe(true)
  expect(isSwipeDown({ dx: 10, dy: 60 })).toBe(false)
  expect(isSwipeDown({ dx: 10, dy: -120 })).toBe(false)
  expect(isSwipeDown({ dx: 110, dy: 120 })).toBe(false)
})

it("leaves both edges of the screen to the browser", () => {
  expect(isAtEdge(10, 390)).toBe(true)
  expect(isAtEdge(380, 390)).toBe(true)
  expect(isAtEdge(40, 390)).toBe(false)
})
