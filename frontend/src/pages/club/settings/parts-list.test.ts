import { describe, expect, it } from "vitest"

import {
  movePart,
  partNameProblem,
  playersOf,
} from "@/pages/club/settings/parts-list"
import { en } from "@/test/setup-texts"

const t = { ...en.core, ...en.club }
const parts = ["Vocals", "Bass", "Drums"]

describe("partNameProblem", () => {
  it("accepts a new name", () => {
    expect(partNameProblem(t, "Sáo trúc", parts)).toBeNull()
  })

  it("refuses empty, long and double names", () => {
    expect(partNameProblem(t, "  ", parts)).toBe("Enter a part name.")
    expect(partNameProblem(t, "x".repeat(41), parts)).toMatch(/up to 40/)
    expect(partNameProblem(t, " bass ", parts)).toBe(
      "bass is already in the list."
    )
  })

  it("lets a part keep its own name, or change only its capitals", () => {
    expect(partNameProblem(t, "BASS", parts, "Bass")).toBeNull()
    expect(partNameProblem(t, "Vocals", parts, "Bass")).toMatch(/already/)
  })

  it("stops adding at the limit, but still lets you rename", () => {
    const full = Array.from({ length: 40 }, (_, i) => `Part ${i}`)
    expect(partNameProblem(t, "One more", full)).toMatch(/up to 40/)
    expect(partNameProblem(t, "Renamed", full, "Part 3")).toBeNull()
  })
})

describe("movePart", () => {
  it("moves up and down", () => {
    expect(movePart(parts, 2, 0)).toEqual(["Drums", "Vocals", "Bass"])
    expect(movePart(parts, 0, 1)).toEqual(["Bass", "Vocals", "Drums"])
  })

  it("ignores a move past the ends", () => {
    expect(movePart(parts, 0, -1)).toBe(parts)
    expect(movePart(parts, 2, 3)).toBe(parts)
  })
})

describe("playersOf", () => {
  it("counts people, whatever the capitals or accents", () => {
    expect(
      playersOf("Vocals", [
        { capabilities: ["vocals", "Bass"] },
        { capabilities: ["Drums"] },
      ])
    ).toBe(1)
  })
})
