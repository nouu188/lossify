import { describe, expect, it } from "vitest"

import { createFormatter } from "@/lib/format"
import { en } from "@/test/setup-texts"
import { moveText, recentMove } from "@/lib/rehearsal-move"

const format = createFormatter(en.core.dates, "Asia/Ho_Chi_Minh")
const now = Date.parse("2026-12-03T12:00:00Z")
const previous = {
  startsAt: "2026-12-04T12:00:00.000Z",
  endsAt: "2026-12-04T14:00:00.000Z",
  location: "Phòng CLB",
}
const moved = {
  startsAt: "2026-12-05T12:00:00.000Z",
  endsAt: "2026-12-05T14:00:00.000Z",
  location: "Room B",
  changedAt: "2026-12-01T12:00:00.000Z",
  previous,
}

describe("a moved rehearsal", () => {
  it("is news for 72 hours", () => {
    expect(recentMove(moved, now)).toBe(previous)
    expect(recentMove(moved, now + 24 * 3_600_000)).toBeNull()
    expect(recentMove({ previous: null, changedAt: null }, now)).toBeNull()
  })

  it("says only what changed", () => {
    expect(moveText(en.core, moved, previous, format)).toBe(
      "Moved. It was Fri 4 Dec, 19:00–21:00, Phòng CLB."
    )
    expect(
      moveText(en.core, { ...moved, location: "Phòng CLB" }, previous, format)
    ).toBe("Moved. It was Fri 4 Dec, 19:00–21:00.")
    expect(
      moveText(en.core, { ...previous, location: "Room B" }, previous, format)
    ).toBe("New place. It was Phòng CLB.")
  })
})
