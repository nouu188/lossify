import { describe, expect, it } from "vitest"

import { FREE_HOURS } from "@/contracts/constants"
import { HOUR, type Interval, zonedToInstant } from "@/contracts/logic"
import { hourName, rowsOf } from "@/lib/hour-rows"
import { blocksOn, hoursText } from "@/pages/availability/hour-blocks"

const TZ = "Asia/Ho_Chi_Minh"
const DAY = "2026-12-26"
const time = (from: string, to: string): Interval => ({
  start: zonedToInstant(DAY, from, TZ).getTime(),
  end: zonedToInstant(DAY, to, TZ).getTime(),
})
/** By the row: "18–19". `open`: hours with two halves. */
const drawnWith = (open: number[], ...slots: Interval[]) => {
  const rows = rowsOf(slots, [DAY], FREE_HOURS, TZ, open)
  const blocks = blocksOn(slots, DAY, rows, TZ)
  return Object.fromEntries(
    rows.flatMap(({ from, to }, i) =>
      blocks[i].length > 0
        ? [[`${hourName(from)}–${hourName(to)}`, blocks[i]]]
        : []
    )
  )
}
const drawn = (...slots: Interval[]) => drawnWith([], ...slots)

describe("blocksOn", () => {
  it("draws one time as one block, with its hours once", () => {
    expect(drawn(time("18:00", "20:00"))).toEqual({
      "18–19": [
        {
          top: 0,
          bottom: 0,
          goesUp: false,
          goesDown: true,
          label: { text: "18–20", rows: 2 },
        },
      ],
      "19–20": [{ top: 0, bottom: 0, goesUp: true, goesDown: false }],
    })
  })

  it("draws minutes as minutes", () => {
    const blocks = drawn(time("18:15", "19:45"))
    expect(blocks["18–19"][0]).toMatchObject({
      top: 0.25,
      label: { text: "18:15–19:45", rows: 1.5 },
    })
    expect(blocks["19–20"][0].bottom).toBe(0.25)
  })

  it("goes through the halves of an hour as through hours", () => {
    const blocks = drawnWith([20], time("18:00", "20:30"))
    expect(Object.keys(blocks)).toEqual(["18–19", "19–20", "20–20:30"])
    expect(blocks["18–19"][0].label).toEqual({ text: "18–20:30", rows: 3 })
    expect(blocks["20–20:30"][0]).toEqual({
      top: 0,
      bottom: 0,
      goesUp: true,
      goesDown: false,
    })
    // Half past five belongs to the afternoon. The words stand on the evening, which is longer.
    const evening = drawnWith([17], time("17:30", "22:00"))
    expect(evening["17:30–18"][0]).toMatchObject({ top: 0, goesDown: false })
    expect(evening["17:30–18"][0].label).toBeUndefined()
    expect(evening["18–19"][0].label).toEqual({ text: "17:30–22", rows: 4 })
  })

  it("puts the words on the longest piece between two parts of the day", () => {
    const blocks = drawn(time("11:00", "22:00"))
    const labelled = Object.entries(blocks).filter(([, [b]]) => b.label)
    expect(labelled.map(([row]) => row)).toEqual(["13–14"])
    expect(blocks["11–12"][0].goesDown).toBe(false)
    expect(blocks["12–13"][0].goesDown).toBe(false)
    expect(blocks["13–14"][0]).toMatchObject({
      goesUp: false,
      label: { text: "11–22", rows: 5 },
    })
  })

  it("draws two times in one hour", () => {
    expect(
      drawn(time("18:00", "18:15"), time("18:45", "19:00"))["18–19"]
    ).toHaveLength(2)
  })

  it("leaves out what is on another day, and keeps the hours of the whole time", () => {
    const { start } = time("22:00", "23:00")
    expect(drawn({ start: start - 24 * HOUR, end: start - 20 * HOUR })).toEqual(
      {
        "0–1": [expect.objectContaining({ goesDown: true })],
        "1–2": [expect.objectContaining({ goesDown: false })],
      }
    )
  })
})

it("writes minutes only where there are some", () => {
  const said = (from: string, to: string) => hoursText(time(from, to), TZ)
  expect(said("08:30", "09:00")).toBe("8:30–9")
  expect(said("18:15", "20:40")).toBe("18:15–20:40")
  expect(said("00:00", "00:30")).toBe("0–0:30")
  const { start } = time("22:00", "23:00")
  expect(hoursText({ start, end: start + 2 * HOUR }, TZ)).toBe("22–24")
})
