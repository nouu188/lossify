import { describe, expect, it } from "vitest"

import { directionOfKey, directionOfTouch } from "@/pages/show/stage/input"

const key = (name: string, over = {}) =>
  directionOfKey({
    key: name,
    repeat: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...over,
  })

describe("directionOfKey", () => {
  it("understands arrows, space and pedals", () => {
    expect(
      ["ArrowRight", "ArrowDown", "PageDown", " "].map((k) => key(k))
    ).toEqual([1, 1, 1, 1])
    expect(["ArrowLeft", "ArrowUp", "PageUp"].map((k) => key(k))).toEqual([
      -1, -1, -1,
    ])
    expect(key("a")).toBeNull()
  })

  it("ignores a held pedal and browser shortcuts", () => {
    expect(key("PageDown", { repeat: true })).toBeNull()
    expect(key("ArrowLeft", { altKey: true })).toBeNull()
  })
})

describe("directionOfTouch", () => {
  const touch = (dx: number, dy: number, x = 200, onControl = false) =>
    directionOfTouch({ dx, dy, x, width: 400, onControl })

  it("goes on with a swipe to the left and back with one to the right", () => {
    expect(touch(-80, 10)).toBe(1)
    expect(touch(80, -10)).toBe(-1)
  })

  it("goes back on the left third and on everywhere else", () => {
    expect(touch(2, 3, 60)).toBe(-1)
    expect(touch(0, 0, 200)).toBe(1)
  })

  it("leaves a tap on a button to the button, but not a swipe that begins there", () => {
    expect(touch(2, 3, 200, true)).toBeNull()
    expect(touch(-80, 10, 200, true)).toBe(1)
  })

  it("does nothing for a scroll or a short drag", () => {
    expect(touch(20, 90)).toBeNull()
    expect(touch(-60, 60)).toBeNull()
    expect(touch(25, 0)).toBeNull()
  })
})
