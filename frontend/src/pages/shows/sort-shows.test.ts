import { describe, expect, it } from "vitest"

import { sortShows } from "@/pages/shows/sort-shows"

const TZ = "Asia/Ho_Chi_Minh"
// Sunday 29 Nov 2026, 12:00 in Vietnam.
const NOW = Date.parse("2026-11-29T12:00:00+07:00")

const show = (id: string, eventAt: string) => ({ id, eventAt })

describe("sortShows", () => {
  it("puts upcoming shows first, soonest first", () => {
    const shows = [
      show("late", "2026-12-20T19:00:00+07:00"),
      show("soon", "2026-12-03T19:00:00+07:00"),
    ]
    expect(sortShows(shows, NOW, TZ).upcoming.map((s) => s.id)).toEqual([
      "soon",
      "late",
    ])
  })

  it("lists past shows last, most recent first", () => {
    const shows = [
      show("old", "2026-10-01T19:00:00+07:00"),
      show("recent", "2026-11-20T19:00:00+07:00"),
    ]
    const result = sortShows(shows, NOW, TZ)
    expect(result.upcoming).toEqual([])
    expect(result.past.map((s) => s.id)).toEqual(["recent", "old"])
  })

  it("keeps a show that is later today in the upcoming list", () => {
    const result = sortShows(
      [show("tonight", "2026-11-29T19:30:00+07:00")],
      NOW,
      TZ
    )
    expect(result.upcoming.map((s) => s.id)).toEqual(["tonight"])
    expect(result.past).toEqual([])
  })

  it("splits a mixed list without losing or duplicating items", () => {
    const shows = [
      show("a", "2026-12-05T19:00:00+07:00"),
      show("b", "2026-11-01T19:00:00+07:00"),
      show("c", "2026-11-28T19:00:00+07:00"),
      show("d", "2026-12-30T19:00:00+07:00"),
    ]
    const { upcoming, past } = sortShows(shows, NOW, TZ)
    expect(upcoming.map((s) => s.id)).toEqual(["a", "d"])
    expect(past.map((s) => s.id)).toEqual(["c", "b"])
  })
})
