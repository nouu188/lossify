import { describe, expect, it } from "vitest"

import { zoomOn } from "@/features/pictures/zoom"

const PHONE = { width: 400, height: 600 }

describe("zoomOn", () => {
  it("fills the screen with a wide picture, and keeps its middle there", () => {
    // Whole it is 400 × 200. Twice that would leave bars above and below.
    expect(zoomOn(2, PHONE)).toEqual({
      width: 1200,
      height: 600,
      left: 400,
      top: 0,
    })
  })

  it("makes one that fills the screen already twice as large", () => {
    expect(zoomOn(400 / 600, PHONE)).toEqual({
      width: 800,
      height: 1200,
      left: 200,
      top: 300,
    })
  })

  it("brings what is under the finger to the middle", () => {
    const { left, top } = zoomOn(400 / 600, PHONE, { x: 300, y: 150 })
    // Three quarters to the right and one down, on a picture of 800 × 1200.
    expect([left + 200, top + 300]).toEqual([600, 300])
  })

  it("takes a finger beside the picture as its edge", () => {
    const above = zoomOn(2, PHONE, { x: 200, y: 0 })
    expect(above.top + 300).toBe(0)
  })
})
