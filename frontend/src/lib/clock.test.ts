import { describe, expect, it } from "vitest"

import { findTime, minutesBetweenHm, timeOptions, typeOn } from "@/lib/clock"

describe("timeOptions", () => {
  it("lists half hours on a 24-hour clock", () => {
    const list = timeOptions()
    expect(list[0]).toBe("00:00")
    expect(list[1]).toBe("00:30")
    expect(list.at(-1)).toBe("23:30")
    expect(list).toHaveLength(48)
    expect(list).not.toContain("24:00")
  })

  it("adds 24:00 for end fields only", () => {
    expect(timeOptions({ includeMidnight: true }).at(-1)).toBe("24:00")
  })

  it("keeps an off-grid current value so the field can show it", () => {
    const list = timeOptions({ current: "14:15" })
    expect(list).toContain("14:15")
    expect(list.indexOf("14:15")).toBe(list.indexOf("14:00") + 1)
    expect(timeOptions({ current: "" })).toHaveLength(48)
  })

  it("has every quarter of an hour where something may begin in between", () => {
    const list = timeOptions({ minutes: 15 })
    expect(list).toHaveLength(96)
    expect(list.slice(77, 80)).toEqual(["19:15", "19:30", "19:45"])
  })
})

describe("findTime", () => {
  const halves = timeOptions()
  const quarters = timeOptions({ minutes: 15 })
  it.each([
    ["19", "19:00"],
    ["1930", "19:30"],
    ["19:30", "19:30"],
    ["19h30", "19:30"],
    ["19h", "19:00"],
    ["9", "09:00"],
    ["930", "09:30"],
    ["08", "08:00"],
    ["00", "00:00"],
  ])("finds what %s means", (typed, hm) => {
    expect(findTime(halves, typed)).toBe(hm)
  })

  it("takes the one next to it when that time is not offered, and none that is further away", () => {
    expect(findTime(halves, "1940")).toBe("19:30")
    expect(findTime(quarters, "1940")).toBe("19:45")
    expect(findTime(["18:30", "19:00"], "22")).toBeNull()
    expect(findTime(quarters, "24")).toBeNull()
  })

  it("waits while the first figure can still become anything", () => {
    expect(["0", "1", "2"].map((typed) => findTime(halves, typed))).toEqual([
      null,
      null,
      null,
    ])
  })

  it("ends the day at midnight, however it is typed", () => {
    const ends = timeOptions({ includeMidnight: true }).slice(1)
    expect(findTime(ends, "24")).toBe("24:00")
    expect(findTime(ends, "0:00")).toBe("24:00")
  })

  it("knows what is no time, and an empty list", () => {
    expect(findTime(halves, "abc")).toBeNull()
    expect(findTime([], "19")).toBeNull()
  })
})

/** `<` is Backspace. The last time that was found on the way, as the field would show it. */
const typeAll = (times: string[], keys: string) => {
  let typed = ""
  let found: string | null = null
  for (const key of keys) {
    typed = typeOn(typed, key === "<" ? "Backspace" : key)
    found = findTime(times, typed) ?? found
  }
  return found
}
describe("typeOn", () => {
  it.each([
    ["18<<1930", "19:30"],
    ["181930", "19:30"],
    ["2020:30", "20:30"],
    ["201945", "19:45"],
    ["18301930", "19:30"],
    ["19302100", "21:00"],
    ["194520", "20:00"],
    ["19<8", "18:00"],
    ["918", "18:00"],
  ])("understands somebody who corrects a time: %s", (keys, hm) => {
    expect(typeAll(timeOptions({ minutes: 15 }), keys)).toBe(hm)
  })

  it.each(["25", "1<", ":", "<"])("makes no time of %s", (keys) => {
    expect(typeAll(timeOptions(), keys)).toBeNull()
  })

  it("stays at the last time that made sense", () => {
    expect(typeAll(timeOptions(), "1943")).toBe("19:30")
  })
})

it("counts the minutes of a day", () => {
  expect(minutesBetweenHm("19:00", "21:30")).toBe(150)
  expect(minutesBetweenHm("23:00", "24:00")).toBe(60)
  expect(minutesBetweenHm("23:00", "01:00")).toBeLessThan(0)
})
