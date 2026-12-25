import { expect, it } from "vitest"

import {
  type Stroke,
  strokeCounts,
  strokeOf,
  strokeRow,
} from "@/pages/availability/stroke"

/** From where it began, in px. */
type Point = readonly [x: number, y: number]
type Outcome = "tap" | "marks" | "scroll" | "drop"

/** As wide as on a phone of 360 px. */
const CELL = 39

/** What the board does with these points. `x`: where in its cell it comes down, from the left edge. */
function run(points: Point[], { touch = true, x = 19 } = {}): Outcome {
  const stroke: Stroke = { touch, painting: false }
  for (const [dx, dy] of points) {
    const what = strokeOf(stroke, dx, dy)
    if (what === "scroll" || what === "drop") return what
    if (what === "paint" && Math.floor((x + dx) / CELL) !== 0)
      stroke.painting = true
  }
  if (!stroke.painting) return "tap"
  return strokeCounts(stroke, ...points.at(-1)!) ? "marks" : "drop"
}

/** From corner to corner in six steps each. */
const line = (...corners: Point[]): Point[] =>
  corners.flatMap(([x, y], i) => {
    const [a, b] = corners[i - 1] ?? [0, 0]
    return Array.from(
      { length: 6 },
      (_, n) =>
        [a + ((x - a) * (n + 1)) / 6, b + ((y - b) * (n + 1)) / 6] as const
    )
  })

it.each<[string, Outcome, Point, boolean]>([
  ["a still finger", "tap", [2, 3], true],
  ["one cell", "marks", [39, 8], true],
  ["four cells sideways", "marks", [156, 0], true],
  ["four cells, 30 px of drift", "marks", [156, 30], true],
  ["four cells, 60 px of drift", "marks", [156, 60], true],
  ["a finger straight up", "scroll", [0, -200], true],
  ["a mouse over a block", "marks", [80, 200], false],
])("%s: %s", (_, outcome, to, touch) => {
  expect(run(line(to), { touch })).toBe(outcome)
})

it.each([
  ["a finger stays in its row", true, 300],
  ["a mouse does not", false, 350],
])("%s", (_, touch, row) => {
  expect(strokeRow({ touch }, 300, 350)).toBe(row)
})

/** Scrolls that begin flat. */
const FLAT: Record<string, Point[]> = {
  "10 flat, then up": [
    [10, -3],
    [14, -60],
    [16, -240],
  ],
  "14 flat, then up": [
    [14, -4],
    [16, -60],
    [18, -240],
  ],
  "18 flat, then up": [
    [18, -6],
    [24, -60],
    [28, -220],
  ],
  "25 flat, then up": [
    [25, -8],
    [34, -60],
    [40, -240],
  ],
  "48 degrees": [
    [9, -8],
    [14, -60],
    [20, -240],
  ],
  "down, short": [
    [14, 4],
    [16, 40],
    [16, 45],
  ],
}
/** From everywhere in a cell, to the left and to the right. */
const SCROLLS = Array.from({ length: 19 }, (_, i) => 1 + 2 * i).flatMap((x) =>
  [-1, 1].flatMap((dir) =>
    Object.entries(FLAT).map(([name, corners]) => ({ name, x, dir, corners }))
  )
)

it("has every place in a cell", () => expect(SCROLLS).toHaveLength(228))

it.each(SCROLLS)(
  "$name, from $x px, direction $dir: marks nothing",
  ({ x, dir, corners }) => {
    const points = line(...corners.map(([a, b]): Point => [a * dir, b]))
    expect(run(points, { x })).not.toBe("marks")
  }
)
