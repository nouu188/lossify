import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import type { ClubOverviewDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import { createFormatter } from "@/lib/format"
import { needsOf } from "@/lib/needs"
import {
  anOverview,
  aRehearsal,
  aShow,
  NOW,
  person,
} from "@/lib/overview.fixture"
import { vi } from "@/test/languages"

const t = vi.core
afterEach(cleanup)

/** What can be seen. Some spaces do not break. */
function seen(text: ReactNode) {
  const page = render(text).container.cloneNode(true) as HTMLElement
  page.querySelectorAll(".sr-only").forEach((spoken) => spoken.remove())
  return page.textContent.replaceAll("\u00a0", " ")
}

/** These sentences get numbers and names that nobody sees together while writing them. */
describe("the sentences for everybody, in Vietnamese", () => {
  const needs = (overview: ClubOverviewDto) =>
    needsOf(t, overview, {
      now: NOW,
      format: createFormatter(t.dates, "Asia/Ho_Chi_Minh"),
      meId: "me",
    }).map((need) => [seen(need.title), seen(need.why)])

  it("count the songs that need people", () => {
    const title = (open: number, songs: number) =>
      seen(t.needs.people.title({ open, songs }))
    expect(title(3, 10)).toBe("3/10 bài chưa đủ người")
    expect(title(10, 10)).toBe("Cả 10 bài đều chưa đủ người")
    expect(title(1, 1)).toBe("1 bài chưa đủ người")
  })

  it("put the reader first, so that nobody overlooks being meant", () => {
    const rehearsal = aRehearsal(2 * DAY, ["An", "Linh", "Me", "Tú"])
    expect(needs(anOverview([aShow(20, { rehearsals: [rehearsal] })]))).toEqual(
      [
        [
          "4 người chưa trả lời buổi T6 25/12",
          "2 ngày nữa tập lúc 09:00. Còn bạn, An và 2 người khác chưa trả lời.",
        ],
      ]
    )
    const onlyMe = aRehearsal(DAY, ["Me"])
    expect(needs(anOverview([aShow(20, { rehearsals: [onlyMe] })]))).toEqual([
      ["Bạn chưa trả lời buổi T5 24/12", "Ngày mai tập lúc 09:00."],
    ])
  })

  it("say who comes to the rehearsal that is on", () => {
    const now = aRehearsal(-HOUR, ["An", "Linh"])
    expect(needs(anOverview([aShow(30, { rehearsals: [now] })]))).toEqual([
      [
        "Buổi tập đang diễn ra",
        "Phòng CLB, tập đến 10:00. 2 đến được, 1 đến muộn, 2 chưa trả lời.",
      ],
    ])
  })

  it("ask for songs, free time and parts", () => {
    const show = aShow(9, {
      notRehearsed: 4,
      noFreeTime: [person("An")],
      incomplete: 1,
    })
    expect(
      needs(anOverview([show], { noParts: [person("Me")] })).map(([a]) => a)
    ).toEqual([
      "Sắp tới chưa có buổi tập nào",
      "1 người chưa điền giờ rảnh",
      "1 bài chưa có tông hoặc bản thu",
      "Bạn chưa chọn giọng hát, nhạc cụ",
    ])
  })

  it("count answers, without a zero and without “all 1”", () => {
    const counts = (yes: number, late = 0, no = 0, none = 0) =>
      seen(t.shared.answers.counts({ yes, late, no, none }))
    expect(counts(5, 1, 0, 2)).toBe("5 đến được, 1 đến muộn, 2 chưa trả lời")
    expect(counts(7)).toBe("Cả 7 người đều đến được")
    expect(counts(0, 0, 0, 7)).toBe("7 người, chưa ai trả lời")
    expect(counts(1)).toBe("Đến được")
    expect(counts(0, 0, 1)).toBe("Không đến được")
    expect(counts(0)).toBe("Chưa có người tập")
  })

  it("begin with a capital, whoever wrote the answer down", () => {
    const { told } = t.shared.answers
    expect(told({ time: "", by: "Tam Lê" })).toBe("Tam Lê ghi giúp")
    expect(told({ time: "", by: null })).toBe("Bạn ghi giúp")
    expect(told({ time: "19:30", by: null })).toBe(
      "Đến lúc 19:30, bạn ghi giúp"
    )
  })

  it("read a key out as musicians say it", () => {
    const { spokenKey } = t.music
    const key = { sign: null, minor: false, rest: "" }
    expect(spokenKey({ ...key, note: "C" })).toBe("Đô trưởng")
    expect(spokenKey({ ...key, note: "A", minor: true })).toBe("La thứ")
    expect(spokenKey({ ...key, note: "B", sign: "flat" })).toBe(
      "Si giáng trưởng"
    )
    expect(spokenKey({ ...key, note: "F", sign: "sharp", minor: true })).toBe(
      "Fa thăng thứ"
    )
  })
})
