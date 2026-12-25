import { describe, expect, it } from "vitest"

import { groupByDay, splitUpcoming } from "@/pages/show/rehearsals/group-by-day"

const TZ = "Asia/Ho_Chi_Minh"
const item = (id: string, startsAt: string, endsAt = startsAt) => ({
  id,
  startsAt,
  endsAt,
})

describe("groupByDay", () => {
  it("groups by the club-zone day, not the UTC day", () => {
    // 2026-12-02 19:30 UTC is 2026-12-03 02:30 in Vietnam.
    const groups = groupByDay(
      [
        item("a", "2026-12-02T19:30:00Z"),
        item("b", "2026-12-03T12:00:00Z"),
        item("c", "2026-12-03T10:00:00Z"),
      ],
      TZ
    )
    expect(groups.map((g) => g.ymd)).toEqual(["2026-12-03"])
    expect(groups[0].items.map((i) => i.id)).toEqual(["a", "c", "b"])
  })

  it("sorts ascending and keeps one group per day", () => {
    const groups = groupByDay(
      [
        item("late", "2026-12-05T12:00:00Z"),
        item("early", "2026-12-03T12:00:00Z"),
        item("early2", "2026-12-03T14:00:00Z"),
      ],
      TZ
    )
    expect(groups.map((g) => [g.ymd, g.items.map((i) => i.id)])).toEqual([
      ["2026-12-03", ["early", "early2"]],
      ["2026-12-05", ["late"]],
    ])
  })

  it("returns no groups for an empty list", () => {
    expect(groupByDay([], TZ)).toEqual([])
  })
})

describe("splitUpcoming", () => {
  it("puts finished rehearsals in past and keeps both lists ascending", () => {
    const now = Date.parse("2026-12-01T00:00:00Z")
    const { upcoming, past } = splitUpcoming(
      [
        item("future2", "2026-12-09T12:00:00Z", "2026-12-09T14:00:00Z"),
        item("old", "2026-11-20T12:00:00Z", "2026-11-20T14:00:00Z"),
        item("future1", "2026-12-03T12:00:00Z", "2026-12-03T14:00:00Z"),
      ],
      now
    )
    expect(upcoming.map((i) => i.id)).toEqual(["future1", "future2"])
    expect(past.map((i) => i.id)).toEqual(["old"])
  })
})
