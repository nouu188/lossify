import { expect, it } from "vitest"

import { nameBins } from "@/pages/club/charts/bins"
import { en } from "@/test/setup-texts"

const t = { ...en.core, ...en.club }
const bins = (...from: string[]) => from.map((day) => ({ from: day }))

it("names weeks by their days, and the running one as not over", () => {
  const named = nameBins(
    t,
    bins("2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"),
    "weeks"
  )
  expect(named.map((b) => b.name)).toEqual([
    "16–22 Nov",
    "23–29 Nov",
    "30 Nov–6 Dec",
    "This week so far",
  ])
  expect(named.map((b) => b.tick)).toEqual(["16", "23", "30", "Now"])
  expect(named.map((b) => b.open)).toEqual([false, false, false, true])
  expect(named.map((b) => b.group)).toEqual(["Nov", "", "", "Dec"])
})

it("writes the year under the first month and under a new year", () => {
  const named = nameBins(
    t,
    bins("2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01"),
    "months"
  )
  expect(named[0]).toMatchObject({ name: "Oct 2026", tick: "Oct" })
  expect(named.map((b) => b.group)).toEqual(["2026", "", "", "2027"])
  expect(named[3].name).toBe("This month so far")
})

it("drops the first year or month where the next one starts right beside it", () => {
  const named = nameBins(t, bins("2026-12-01", "2027-01-01"), "months")
  expect(named.map((b) => b.group)).toEqual(["", "2027"])
})
