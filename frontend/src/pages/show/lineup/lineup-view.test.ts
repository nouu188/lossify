import { describe, expect, it } from "vitest"

import type { SongDto } from "@/contracts/api"
import { ASSUMED_SONG_SEC } from "@/contracts/logic"
import {
  buildLineupView,
  filterLineupView,
} from "@/pages/show/lineup/lineup-view"

const song = (id: string, durationSec: number | null) =>
  ({ id, durationSec }) as SongDto
const lineup = [
  { id: "s1", name: "Demo", songIds: ["a", "gone", "b"] },
  { id: "s2", name: "Finale", songIds: ["c"] },
]

describe("buildLineupView", () => {
  it("skips songs that no longer exist and numbers the rest across sections", () => {
    const view = buildLineupView(lineup, [
      song("a", 200),
      song("b", 180),
      song("c", 100),
    ])
    expect(view.numbers).toEqual({ a: 1, b: 2, c: 3 })
    expect(view.sections.map((s) => s.songIds)).toEqual([["a", "b"], ["c"]])
    expect(view).toMatchObject({ songCount: 3, seconds: 480, estimated: false })
  })

  it("starts each section when the one before it ends, assuming a length where none is known", () => {
    const view = buildLineupView(lineup, [
      song("a", 200),
      song("b", null),
      song("c", 100),
    ])
    expect(view.sections[1].startSec).toBe(200 + ASSUMED_SONG_SEC)
    expect(view.estimated).toBe(true)
  })
})

describe("filterLineupView", () => {
  it("drops empty sections but keeps numbers and clock", () => {
    const view = buildLineupView(lineup, [
      song("a", 200),
      song("b", 180),
      song("c", 100),
    ])
    const mine = filterLineupView(view, new Set(["c"]))
    expect(mine.sections.map((s) => [s.id, s.startSec])).toEqual([["s2", 380]])
    expect(mine.numbers.c).toBe(3)
  })
})
