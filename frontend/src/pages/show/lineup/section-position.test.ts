import { describe, expect, it } from "vitest"

import { sectionPosition } from "@/pages/show/lineup/section-position"

const lineup = [
  { id: "s1", name: "Opening", songIds: ["a", "b"] },
  { id: "s2", name: "Main set", songIds: ["c", "d", "e"] },
]

describe("sectionPosition", () => {
  it("counts from 1 inside the section, not across the show", () => {
    expect(sectionPosition(lineup, "d", "s2")).toBe(2)
    expect(sectionPosition(lineup, "a", "s1")).toBe(1)
  })

  it("returns 0 when the song is not in that section", () => {
    expect(sectionPosition(lineup, "a", "s2")).toBe(0)
    expect(sectionPosition(lineup, "a", "missing")).toBe(0)
  })
})
