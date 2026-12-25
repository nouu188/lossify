import { describe, expect, it } from "vitest"

import {
  buildPollCancellation,
  buildPollMessage,
  buildPollReminder,
  buildRehearsalMessage,
} from "@/lib/chat-messages"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"
import type { When } from "@/texts/day"

const LINK = "https://lossify.example/app/shows/1/rehearsals?answers=2"
const on = (weekday: number, day: number, time = "19:00–21:00"): When => ({
  day: { weekday, day, month: 12, year: 2026 },
  time,
})
const plain = (text: string) => text.replaceAll("\u00a0", " ")

const poll = {
  showName: "Tình Ca Tình Ta",
  name: "“Tình Cờ” và 1 bài khác",
  location: "Phòng CLB",
  songs: ["Tình Cờ", "Phố Không Em"],
  wholeCast: false,
  called: ["Minh An", "Lan"],
  times: [on(1, 28), on(3, 30, "14:00–16:00")],
  answerBy: { weekday: 6, day: 26, month: 12, year: 2026 },
  link: LINK,
}

describe("asking which times suit everybody", () => {
  it("lists the times and the day until which to answer", () => {
    expect(plain(buildPollMessage(vi.core, poll))).toBe(
      [
        "Chọn giờ tập: Tình Ca Tình Ta",
        "Thứ Hai 28/12, 19:00–21:00",
        "Thứ Tư 30/12, 14:00–16:00",
        "Địa điểm: Phòng CLB",
        "Thứ tự bài: Tình Cờ, Phố Không Em",
        "Người tập: Minh An, Lan",
        "Hạn trả lời: thứ Bảy 26/12",
        `Mọi người đến được giờ nào? Trả lời ở đây nhé: ${LINK}`,
      ].join("\n")
    )
  })

  it("leaves out the place while nobody knows it", () => {
    const text = buildPollMessage(en.core, { ...poll, location: "" })
    expect(text).not.toContain("Place")
    expect(text.split("\n")).not.toContain("")
  })

  it("puts no order on a single song", () => {
    const one = { ...poll, songs: ["Tình Cờ"] }
    expect(buildPollMessage(vi.core, one)).toContain("\nBài: Tình Cờ\n")
    expect(buildPollMessage(en.core, one)).toContain("\nSong: Tình Cờ\n")
  })

  it("asks to answer again when the rehearsal got longer", () => {
    const said = (texts: typeof vi) =>
      plain(buildPollMessage(texts.core, { ...poll, longer: 180 }))
        .split("\n")
        .at(-1)
    expect(said(vi)).toBe(
      `Buổi tập kéo dài thành 3 tiếng. Mọi người trả lời lại ở đây nhé: ${LINK}`
    )
    expect(said(en)).toBe(
      `The rehearsal is 3 h now. When can you come? Answer again here: ${LINK}`
    )
  })

  it("says that the old time stands when a rehearsal is chosen again", () => {
    const text = plain(buildPollMessage(vi.core, poll, on(2, 29)))
    expect(text).toContain("Giờ đang có: thứ Ba 29/12, 19:00–21:00")
    expect(text).toContain("Chưa chốt giờ mới thì vẫn tập giờ cũ.")
  })
})

it("reminds one person by name, and several in one message", () => {
  const about = { showName: "Tình Ca", name: null, link: LINK }
  expect(
    buildPollReminder(en.core, { ...about, names: ["Trần Minh An"] })
  ).toContain("Hi An")
  expect(
    plain(buildPollReminder(vi.core, { ...about, names: ["Lan", "Duy"] }))
  ).toContain("Còn Lan và Duy chưa trả lời")
})

it("names the rehearsal that is cancelled before it had a time", () => {
  expect(plain(buildPollCancellation(vi.core, poll)).split("\n")).toEqual(
    expect.arrayContaining([
      "Hủy buổi tập: Tình Ca Tình Ta",
      "“Tình Cờ” và 1 bài khác",
    ])
  )
})

describe("after a time was set", () => {
  const set = { ...poll, when: on(1, 28), isJustSet: true }

  it("asks only those who have not said whether they come", () => {
    const text = plain(
      buildRehearsalMessage(vi.core, { ...set, waiting: ["Duy"] })
    )
    expect(text).toContain("Đã chốt giờ tập: Tình Ca Tình Ta")
    expect(text).toContain("Duy")
  })

  it("asks nobody once everybody has answered", () => {
    const text = buildRehearsalMessage(vi.core, { ...set, waiting: null })
    expect(text).not.toContain("?")
  })
})
