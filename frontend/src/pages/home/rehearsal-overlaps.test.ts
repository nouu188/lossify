import { describe, expect, it } from "vitest"

import { findCrossShowOverlaps } from "@/pages/home/rehearsal-overlaps"

const r = (id: string, spaceId: string, start: string, end: string) => ({
  id,
  spaceId,
  startsAt: `2026-12-01T${start}:00+07:00`,
  endsAt: `2026-12-01T${end}:00+07:00`,
})

describe("findCrossShowOverlaps", () => {
  it("flags partly overlapping rehearsals in two different shows, both ways", () => {
    const map = findCrossShowOverlaps([
      r("tinhca", "s1", "19:00", "21:00"),
      r("acoustic", "s2", "19:30", "21:00"),
    ])
    expect(map.get("tinhca")?.map((x) => x.id)).toEqual(["acoustic"])
    expect(map.get("acoustic")?.map((x) => x.id)).toEqual(["tinhca"])
  })

  it("flags a rehearsal that fully contains another one in a different show", () => {
    const map = findCrossShowOverlaps([
      r("long", "s1", "18:00", "22:00"),
      r("short", "s2", "19:00", "20:00"),
    ])
    expect(map.has("long")).toBe(true)
    expect(map.has("short")).toBe(true)
  })

  it("does not flag back-to-back rehearsals (touching edges)", () => {
    const map = findCrossShowOverlaps([
      r("first", "s1", "19:00", "21:00"),
      r("second", "s2", "21:00", "22:00"),
    ])
    expect(map.size).toBe(0)
  })

  it("does not flag overlaps inside the same show", () => {
    const map = findCrossShowOverlaps([
      r("a", "s1", "19:00", "21:00"),
      r("b", "s1", "19:30", "21:00"),
    ])
    expect(map.size).toBe(0)
  })

  it("does not flag rehearsals on different times", () => {
    const map = findCrossShowOverlaps([
      r("a", "s1", "19:00", "20:00"),
      r("b", "s2", "20:30", "21:00"),
    ])
    expect(map.size).toBe(0)
  })

  it("collects every clash for a rehearsal that overlaps two other shows", () => {
    const map = findCrossShowOverlaps([
      r("a", "s1", "19:00", "21:00"),
      r("b", "s2", "19:30", "20:00"),
      r("c", "s3", "20:30", "21:30"),
    ])
    expect(
      map
        .get("a")
        ?.map((x) => x.id)
        .sort()
    ).toEqual(["b", "c"])
    expect(map.get("b")?.map((x) => x.id)).toEqual(["a"])
    expect(map.get("c")?.map((x) => x.id)).toEqual(["a"])
  })
})
