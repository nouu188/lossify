import { expect, it } from "vitest"

import { LIMITS } from "@/contracts/constants"
import { DAY } from "@/contracts/logic"
import { freeWeeks } from "@/lib/free-weeks"

const ZONE = "Asia/Ho_Chi_Minh"

it("asks for the same time all week, so that one answer does for every page", () => {
  const monday = freeWeeks(ZONE, Date.parse("2026-12-20T17:00:00Z"))
  expect(monday.from).toBe("2026-12-20T17:00:00.000Z")
  expect(freeWeeks(ZONE, Date.parse("2026-12-24T03:12:45Z"))).toEqual(monday)
  expect(freeWeeks(ZONE, Date.parse("2026-12-27T16:59:59Z"))).toEqual(monday)
  expect(freeWeeks(ZONE, Date.parse("2026-12-27T17:00:00Z")).from).toBe(
    "2026-12-27T17:00:00.000Z"
  )
})

it("asks for no more than the server gives, also when a clock changes in between", () => {
  const { from, to } = freeWeeks(
    "Europe/Berlin",
    Date.parse("2026-10-07T10:00Z")
  )
  expect(Date.parse(to) - Date.parse(from)).toBe(LIMITS.rangeMaxDays * DAY)
})
