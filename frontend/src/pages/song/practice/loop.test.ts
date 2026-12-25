import { describe, expect, it } from "vitest"

import {
  formatTenths,
  nextLoop,
  nextPartName,
  nudgeLoop,
  sectionAt,
  sectionsOf,
} from "@/pages/song/practice/loop"

const cues = [
  { id: "1", label: "Intro", atSec: 0, memberIds: [] },
  { id: "2", label: "Verse", atSec: 15, memberIds: [] },
  { id: "3", label: "Chorus", atSec: 45, memberIds: [] },
]
const sections = sectionsOf(cues, 80)

describe("sections", () => {
  it("run until the next marker and the end of the song", () => {
    expect(sections.map((s) => [s.start, s.end])).toEqual([
      [0, 15],
      [15, 45],
      [45, 80],
    ])
  })

  it("find the part being played", () => {
    expect(sectionAt(sections, 30)?.label).toBe("Verse")
    expect(sectionAt(sections, 45)?.label).toBe("Chorus")
    expect(sectionAt(sectionsOf([cues[1]], 80), 3)).toBeUndefined()
  })
})

describe("nextLoop", () => {
  it("repeats the part being played, then stops", () => {
    const loop = nextLoop(null, 20, sections)
    expect(loop).toEqual({ label: "Verse", start: 15, end: 45 })
    expect(nextLoop(loop, 21, sections)).toBeNull()
  })

  it("asks for a start and an end when nothing is marked", () => {
    const open = nextLoop(null, 20, [])
    expect(open).toEqual({ label: null, start: 20, end: null })
    expect(nextLoop(open, 28, [])).toEqual({ label: null, start: 20, end: 28 })
  })

  it("drops a loop that would be too short or run backwards", () => {
    expect(nextLoop({ label: null, start: 20, end: null }, 20.4, [])).toBeNull()
    expect(nextLoop({ label: null, start: 20, end: null }, 5, [])).toBeNull()
  })
})

describe("nudgeLoop", () => {
  const loop = { label: "Verse", start: 15, end: 45 }

  it("moves one end and forgets the part's name", () => {
    expect(nudgeLoop(loop, "start", -1, 80)).toEqual({
      label: null,
      start: 14,
      end: 45,
    })
  })

  it("never turns inside out or leaves the song", () => {
    expect(nudgeLoop(loop, "start", 60, 80).start).toBe(44)
    expect(nudgeLoop(loop, "end", -60, 80).end).toBe(16)
    expect(nudgeLoop(loop, "end", 60, 80).end).toBe(80)
  })
})

describe("nextPartName", () => {
  it("numbers repeats", () => {
    expect(nextPartName("Bridge", cues)).toBe("Bridge")
    expect(nextPartName("Verse", cues)).toBe("Verse 2")
    expect(nextPartName("Verse", [...cues, { label: "verse 2" }])).toBe(
      "Verse 3"
    )
  })
})

describe("formatTenths", () => {
  it("shows the half seconds a loop moves by", () => {
    expect([52, 52.5, 59.96, 125.04].map(formatTenths)).toEqual([
      "0:52.0",
      "0:52.5",
      "1:00.0",
      "2:05.0",
    ])
  })
})
