import { expect, it } from "vitest"

import { polls as english } from "@/texts/en/show/polls"
import core from "@/texts/vi/core"
import { polls } from "@/texts/vi/show/polls"

/** What a text says for these values, whatever its values are called. */
const VALUES: Record<string, unknown> = {
  name: "Lan",
  names: ["Lan", "Duy"],
  isAll: false,
  isSet: false,
  minutes: 90,
  people: 2,
  needed: 5,
  times: ["thứ Năm 31/12 19:00"],
  show: "Tình Ca",
  place: "Phòng CLB",
  song: "Tình Cờ",
  songs: 3,
  fullCast: false,
  day: { weekday: 3, day: 30, month: 12, year: 2026 },
  when: {
    day: { weekday: 3, day: 30, month: 12, year: 2026 },
    time: "19:00–21:00",
  },
}
function said(texts: object): string[] {
  return Object.values(texts).flatMap((text) => {
    if (typeof text === "string") return [text]
    if (typeof text !== "function") return said(text)
    // One value alone, or several with names.
    const all = [2, VALUES].map((value) => {
      try {
        return text(value)
      } catch {
        return null
      }
    })
    return all.filter((words) => typeof words === "string")
  })
}

// "3 giờ" is three hours, or three o'clock. A time to choose is "khung giờ".
it("never puts “giờ” right after a number", () => {
  const words = [
    ...said(polls),
    ...said(core.shared.poll),
    ...said(core.home.choosing),
  ]
  expect(words.length).toBeGreaterThan(60)
  expect(words.filter((text) => /\d[\s\u00a0]giờ/.test(text))).toEqual([])
})

it("does not call the way in which a time is chosen by a foreign or a technical name", () => {
  const words = [...said(polls), ...said(core.shared.poll), ...said(english)]
  expect(
    words.filter((text) => /poll|vote|bình chọn|slot/i.test(text))
  ).toEqual([])
})
