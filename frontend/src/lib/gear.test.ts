import { expect, it } from "vitest"

import { createFormatter } from "@/lib/format"
import { gearTime, isBringDay, withNoteBehind } from "@/lib/gear"
import { en } from "@/test/setup-texts"

const ZONE = "Asia/Ho_Chi_Minh"
/** 19:30 on 14 January there. */
const show = { eventAt: "2027-01-14T12:30:00.000Z" }

it("begins at midnight of the day everything has to be there", () => {
  const at = (bringBy: string | null, now: string) =>
    isBringDay({ bringBy }, show, ZONE, Date.parse(now))
  expect(at(null, "2027-01-13T16:59:00.000Z")).toBe(false)
  expect(at(null, "2027-01-13T17:00:00.000Z")).toBe(true)
  // The evening before, at the last rehearsal.
  expect(at("2027-01-13T11:30:00.000Z", "2027-01-12T17:00:00.000Z")).toBe(true)
})

it("says the day only when it is not the day of the show", () => {
  const format = createFormatter(en.core.dates, ZONE)
  expect(gearTime(format, null, show)).toBeNull()
  expect(gearTime(format, "2027-01-14T09:00:00.000Z", show)).toEqual({
    time: "16:00",
    day: null,
  })
  expect(gearTime(format, "2027-01-13T11:30:00.000Z", show)).toEqual({
    time: "18:30",
    day: expect.objectContaining({ weekday: 3, day: 13 }),
  })
})

it("has a note behind the name", () => {
  expect(withNoteBehind({ name: "Dây jack", note: "4 sợi" })).toBe(
    "Dây jack (4 sợi)"
  )
  expect(withNoteBehind({ name: "Bass", note: "" })).toBe("Bass")
})
