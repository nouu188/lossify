import { expect, it } from "vitest"

import { stepOf, ticksFor } from "@/components/charts/axis"

it.each([
  [0, [0, 1]],
  [1, [0, 1]],
  [3, [0, 1, 2, 3]],
  [5, [0, 2, 4, 6]],
  [39, [0, 10, 20, 30, 40]],
  [40, [0, 10, 20, 30, 40]],
  [41, [0, 20, 40, 60]],
  [980, [0, 500, 1000]],
])("counts up to %i in whole, round steps", (max, ticks) => {
  expect(ticksFor(max)).toEqual(ticks)
})

it("keeps nobody apart from a few", () => {
  expect(stepOf(0, 18, 5)).toBe(0)
  expect(stepOf(0.5, 18, 5)).toBe(1)
  expect(stepOf(18, 18, 5)).toBe(5)
  expect(stepOf(0, 0, 5)).toBe(0)
})
