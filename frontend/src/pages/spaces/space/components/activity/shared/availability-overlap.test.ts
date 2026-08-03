import { describe, expect, it } from "vitest"

import {
  findAvailabilityOverlap,
  formatWindowLength,
} from "@/pages/spaces/space/components/activity/shared/availability-overlap"

function slot(memberId: string, start: string, end: string) {
  return {
    memberId,
    start: `2026-08-18T${start}:00+07:00`,
    end: `2026-08-18T${end}:00+07:00`,
  }
}

describe("findAvailabilityOverlap", () => {
  it("returns nothing when no one submitted time", () => {
    expect(findAvailabilityOverlap([])).toEqual([])
  })

  it("returns a single member's own window", () => {
    expect(findAvailabilityOverlap([slot("m1", "19:00", "22:00")])).toEqual([
      { start: "19:00", end: "22:00", minutes: 180 },
    ])
  })

  it("intersects several members down to the shared window", () => {
    const windows = findAvailabilityOverlap([
      slot("m1", "19:00", "22:00"),
      slot("m2", "18:30", "21:00"),
      slot("m3", "19:00", "23:00"),
    ])

    expect(windows).toEqual([{ start: "19:00", end: "21:00", minutes: 120 }])
  })

  it("returns nothing when the members never overlap", () => {
    const windows = findAvailabilityOverlap([
      slot("m1", "09:00", "11:00"),
      slot("m2", "19:00", "21:00"),
    ])

    expect(windows).toEqual([])
  })

  it("merges a member's touching slots before intersecting", () => {
    const windows = findAvailabilityOverlap([
      slot("m1", "18:00", "20:00"),
      slot("m1", "20:00", "22:00"),
      slot("m2", "19:00", "21:30"),
    ])

    expect(windows).toEqual([{ start: "19:00", end: "21:30", minutes: 150 }])
  })

  it("keeps every disjoint shared window", () => {
    const windows = findAvailabilityOverlap([
      slot("m1", "09:00", "12:00"),
      slot("m1", "19:00", "22:00"),
      slot("m2", "10:00", "11:00"),
      slot("m2", "20:00", "23:00"),
    ])

    expect(windows).toEqual([
      { start: "10:00", end: "11:00", minutes: 60 },
      { start: "20:00", end: "22:00", minutes: 120 },
    ])
  })

  it("drops overlaps shorter than the minimum", () => {
    const windows = findAvailabilityOverlap([
      slot("m1", "19:00", "20:00"),
      slot("m2", "19:50", "22:00"),
    ])

    expect(windows).toEqual([])
  })

  it("reads a slot ending at midnight as the end of the day", () => {
    const windows = findAvailabilityOverlap([
      slot("m1", "21:00", "00:00"),
      slot("m2", "22:00", "23:30"),
    ])

    expect(windows).toEqual([{ start: "22:00", end: "23:30", minutes: 90 }])
  })

  it("ignores a slot that ends before it starts", () => {
    const windows = findAvailabilityOverlap([
      slot("m1", "19:00", "22:00"),
      slot("m2", "21:00", "20:00"),
    ])

    expect(windows).toEqual([{ start: "19:00", end: "22:00", minutes: 180 }])
  })
})

describe("formatWindowLength", () => {
  it("formats hours, minutes, and both", () => {
    expect(formatWindowLength(120)).toBe("2h")
    expect(formatWindowLength(45)).toBe("45m")
    expect(formatWindowLength(90)).toBe("1h 30m")
  })
})
