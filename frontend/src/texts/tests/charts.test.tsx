import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import type { InsightScope } from "@/contracts/api"
import { createFormatter } from "@/lib/format"
import { nameBins } from "@/pages/club/charts/bins"
import {
  aiAnswer,
  allowanceSentence,
  freeTimeAnswer,
  joinedAnswer,
  loadAnswer,
  partsAnswer,
  readinessAnswer,
  rehearsalsAnswer,
  restSentence,
  type Answer,
} from "@/pages/club/charts/sentences"
import { part, stats } from "@/pages/club/charts/stats.fixture"
import { vi } from "@/test/languages"

const t = vi.club.charts
const format = createFormatter(vi.core.dates, "Asia/Ho_Chi_Minh")
const PERIOD = { range: "weeks", bins: 8 } as const

const plain = (text: string) => text.replaceAll("\u00a0", " ")
/** What the eye sees, without the words for a voice. */
const seen = (words: ReactNode) => {
  const { container } = render(<p>{words}</p>)
  container.querySelectorAll(".sr-only").forEach((said) => said.remove())
  return plain(container.textContent)
}
const answer = ({ headline, text }: Answer) =>
  [headline && seen(headline), plain(text)].filter(Boolean).join(" | ")

afterEach(cleanup)

describe("how ready people are", () => {
  it.each<[[number, number, number, number], string]>([
    [
      [12, 8, 6, 4],
      "Đã thuộc 12/30 | Tình Ca Đêm Đông, 12 ngày nữa diễn. Chưa trả lời: 4.",
    ],
    [[1, 1, 0, 0], "Đã thuộc 1/2 | Tình Ca Đêm Đông, 12 ngày nữa diễn."],
    [
      [0, 1, 0, 1],
      "Chưa có người nào thuộc bài | Tình Ca Đêm Đông, 12 ngày nữa diễn. Chưa trả lời: 1.",
    ],
    [[3, 0, 0, 0], "Tất cả đã thuộc | Tình Ca Đêm Đông, 12 ngày nữa diễn."],
    [
      [0, 0, 0, 3],
      "Chưa có câu trả lời nào | Tình Ca Đêm Đông, 12 ngày nữa diễn. Mỗi người tự trả lời trên trang của từng bài.",
    ],
  ])("%j", ([ready, nearly, learning, unsaid], words) => {
    const show = { ...stats.readiness[0], ready, nearly, learning, unsaid }
    expect(answer(readinessAnswer(t, [show], "club", () => 12))).toBe(words)
  })

  it("reads a part of a whole out in words, never as a date", () => {
    const { container } = render(
      <p>{t.ready.headline({ ready: 5, total: 13 })}</p>
    )
    expect(container.querySelector("[aria-hidden]")).toHaveTextContent("5/13")
    expect(container.querySelector(".sr-only")).toHaveTextContent("5 trong 13")
  })
})

describe("when people are free", () => {
  const free = (
    [soon, later]: [number, number],
    members: number,
    booked = [0, 0],
    scope: InsightScope = "club"
  ) =>
    plain(
      freeTimeAnswer(
        t,
        {
          scope,
          freeTime: {
            people: members,
            marked: members,
            cells: [],
            best: {
              weekday: 5,
              fromHour: 19,
              toHour: 21,
              people: (soon + later) / 2,
              next: [
                {
                  startsAt: "2026-12-25T12:00:00.000Z",
                  people: soon,
                  booked: booked[0],
                },
                {
                  startsAt: "2027-01-01T12:00:00.000Z",
                  people: later,
                  booked: booked[1],
                },
              ],
            },
          },
        },
        format.dayOf
      ).text
    ).replace(" Đây là khung 2 tiếng nhiều người rảnh nhất.", "")

  it("says who can on both days", () => {
    expect(free([17, 15], 24)).toBe(
      "17 người rảnh thứ Sáu 25/12, 15 người rảnh thứ Sáu 1/1, trong tổng số 24 người."
    )
    expect(free([18, 18], 24)).toBe(
      "Cả thứ Sáu 25/12 lẫn thứ Sáu 1/1 đều có 18 người rảnh, trong tổng số 24 người."
    )
    expect(free([9, 9], 9)).toBe(
      "Cả 9 người đều rảnh thứ Sáu 25/12 và thứ Sáu 1/1."
    )
    expect(free([5, 5], 9, [0, 0], "shows")).toBe(
      "Cả thứ Sáu 25/12 lẫn thứ Sáu 1/1 đều có 5 người rảnh, trong tổng số 9 người ở các chương trình bạn phụ trách."
    )
  })

  it("begins with the day on which somebody can", () => {
    expect(free([0, 1], 24)).toBe(
      "1 người rảnh thứ Sáu 1/1, trong tổng số 24 người. Thứ Sáu 25/12 không ai rảnh."
    )
    expect(free([1, 0], 24)).toBe(
      "1 người rảnh thứ Sáu 25/12, trong tổng số 24 người. Thứ Sáu 1/1 không ai rảnh."
    )
  })

  it("compares nothing while there is one person", () => {
    expect(free([1, 1], 1)).toBe("Mới có giờ rảnh của 1 người.")
  })

  it("says what is booked at that time", () => {
    expect(free([9, 9], 9, [2, 0])).toMatch(
      / Thứ Sáu 25\/12 đã có 2 buổi tập vào giờ này\.$/
    )
    expect(free([9, 9], 9, [1, 1])).toMatch(
      / Cả 2 ngày đều đã có buổi tập vào giờ này\.$/
    )
  })

  it("has a sentence for no time at all", () => {
    const without = (marked: number) =>
      answer(
        freeTimeAnswer(
          t,
          { ...stats, freeTime: { ...stats.freeTime, best: null, marked } },
          format.dayOf
        )
      )
    expect(without(0)).toBe("Chưa ai điền giờ rảnh cho 2 tuần tới.")
    expect(without(2)).toBe(
      "2 tuần tới, không ai rảnh trọn 2 tiếng liền trong khoảng 07:00–22:00. Ở đây tính theo giờ tròn, ví dụ 19:00–21:00."
    )
  })
})

describe("which parts are short", () => {
  const parts = (...list: Parameters<typeof part>[]) =>
    answer(
      partsAnswer(
        t,
        list.map((p) => part(...p)),
        "club"
      )
    )

  it("names them and explains the worst", () => {
    expect(parts(["Trống", 8, 3, 1])).toBe(
      "Thiếu người: Trống | 8 bài cần Trống, 1 người có thể nhận. 3 bài chưa có người nhận."
    )
    expect(parts(["Cajon", 1, 1, 0])).toBe(
      "Thiếu người: Cajon | 1 bài cần Cajon, chưa ai cho biết là có thể nhận. Bài này chưa có người nhận."
    )
    expect(parts(["Bass", 7, 7, 2])).toBe(
      "Thiếu người: Bass | 7 bài cần Bass, 2 người có thể nhận. Chưa bài nào có người nhận."
    )
    expect(
      parts(["A", 4, 1, 1], ["B", 4, 1, 1], ["C", 4, 1, 1], ["D", 4, 1, 1])
    ).toMatch(/^Thiếu người: A, B và 2 vị trí khác \|/)
  })

  it("asks to choose somebody when there are enough people", () => {
    expect(parts(["Keyboard", 8, 3, 6])).toBe(
      "Keyboard: 3 bài chưa có người | 6 người có thể nhận, bạn chỉ cần chọn."
    )
    expect(parts(["Keyboard", 8, 3, 6], ["Bass", 2, 1, 6])).toMatch(
      / Bass cũng có bài chưa có người\.$/
    )
  })

  it("has a sentence for none", () => {
    expect(parts(["Vocals", 4, 0, 2])).toBe(
      "Vị trí nào cũng có người | Tính trong setlist của các chương trình sắp tới."
    )
    expect(parts(["Rap", 0, 0, 2])).toBe(
      "Chưa bài nào trong các chương trình sắp tới có danh sách vị trí."
    )
  })
})

describe("who is on many songs", () => {
  const people = (...songs: number[]) =>
    songs.map((n, i) => ({
      ...stats.load[0],
      name: ["An", "Bình", "Chi"][i] ?? "Dương",
      songs: n,
    }))
  const load = (songs: number[], without = 0) =>
    answer(loadAnswer(t, people(...songs), without, "club"))

  it("names one or two, and counts more", () => {
    expect(load([7, 5, 4], 8)).toBe(
      "2 người có từ 5 bài trở lên | An có 7 bài, trong 2 chương trình. 8 người chưa có bài nào."
    )
    expect(load([9, 9, 4])).toMatch(/\| An và Bình cùng có 9 bài\.$/)
    expect(load([9, 9, 9, 4])).toMatch(
      /\| 3 người cùng có 9 bài, không ai nhiều hơn\.$/
    )
    expect(load([1, 1])).toBe(
      "Chưa có người nào có từ 5 bài trở lên | Chưa ai có hơn 1 bài."
    )
    expect(load([])).toBe("Chưa ai có bài trong các chương trình sắp tới.")
  })

  it.each([
    [[3], "1 người khác có 3 bài."],
    [[1, 1], "2 người khác có 1 bài mỗi người."],
    [[2, 1], "2 người khác có 1 hoặc 2 bài mỗi người."],
    [[5, 3, 1], "3 người khác có từ 1 đến 5 bài mỗi người."],
  ])("sums up those the short list leaves out: %j", (songs, words) => {
    expect(plain(restSentence(t, people(...songs)))).toBe(
      `${words} Dạng bảng có đủ mọi người.`
    )
  })
})

describe("over time", () => {
  const week = (yes: number, late: number, no: number, silent: number) => ({
    from: "2026-12-14",
    rehearsals: 1,
    yes,
    late,
    no,
    silent,
  })
  const came = (...answers: Parameters<typeof week>) =>
    answer(rehearsalsAnswer(t, [week(...answers)], PERIOD, "club"))

  it("leaves out every answer that nobody gave", () => {
    expect(came(74, 6, 4, 18)).toBe(
      "Báo đến được 80/102 lần | 8 tuần qua có 1 buổi tập. Trong 80 lần đến được có 6 lần đến muộn. 4 lần không đến được, 18 lần không trả lời."
    )
    expect(came(3, 0, 1, 0)).toBe(
      "Báo đến được 3/4 lần | 8 tuần qua có 1 buổi tập. 1 lần không đến được."
    )
    expect(came(0, 1, 0, 1)).toMatch(/ Lần đó là đến muộn\. 1 lần không trả/)
    expect(came(0, 2, 0, 0)).toBe(
      "Mọi người đều đến được | 8 tuần qua có 1 buổi tập. Cả 2 lần đều là đến muộn."
    )
    expect(came(0, 0, 2, 0)).toBe(
      "Không có người nào báo đến được | 8 tuần qua có 1 buổi tập. 2 lần không đến được."
    )
  })

  it("has a sentence for each kind of nothing", () => {
    expect(came(0, 0, 0, 4)).toBe(
      "8 tuần qua có 1 buổi tập nhưng không ai trả lời. Khi mọi người trả lời ở Trang chủ, kết quả sẽ hiện ở đây."
    )
    expect(came(0, 0, 0, 0)).toBe(
      "8 tuần qua có 1 buổi tập nhưng buổi đó không có người tập."
    )
    const none = { ...week(0, 0, 0, 0), rehearsals: 0 }
    expect(answer(rehearsalsAnswer(t, [none], PERIOD, "shows"))).toBe(
      "8 tuần qua, các chương trình bạn phụ trách không có buổi tập nào."
    )
  })

  it("counts who joined", () => {
    const joined = (n: number, total: number) =>
      answer(
        joinedAnswer(t, [{ from: "2026-12-14", joined: n, total }], PERIOD)
      )
    expect(joined(6, 24)).toBe(
      "6 thành viên mới | Tính trong 8 tuần qua. Câu lạc bộ hiện có 24 thành viên."
    )
    expect(joined(0, 9)).toBe(
      "8 tuần qua không có thành viên mới. Câu lạc bộ hiện có 9 thành viên."
    )
    expect(joined(1, 1)).toBe("Hiện câu lạc bộ chỉ có mình bạn.")
  })

  it("counts messages to the AI, and what is left of the allowance", () => {
    const messages = (n: number) =>
      answer(
        aiAnswer(
          t,
          {
            bins: [{ from: "2026-12-14", messages: n }],
            people: 3,
            monthShare: 0,
          },
          { range: "months", bins: 1 }
        )
      )
    expect(messages(1204)).toBe(
      "1.204 tin nhắn | 3 người đã hỏi trong tháng này."
    )
    expect(messages(0)).toBe("Tháng này không ai dùng Lossify AI.")
    expect(allowanceSentence(t, 0.004)).toContain("chưa đến 1%")
    expect(allowanceSentence(t, 0.999)).toContain("99%")
    expect(allowanceSentence(t, 1)).toMatch(/^Đã hết hạn mức AI/)
  })
})

it("leaves out of a bar what is not there, and says only its name when nothing is", () => {
  const read = (...values: number[]) =>
    vi.core.shared.chart.withNumbers({
      name: "Acoustic Night",
      parts: values.map((value, i) => ({
        value,
        label: [t.ready.legend.ready, t.ready.legend.unsaid][i],
      })),
    })
  expect(read(5, 2)).toBe("Acoustic Night: 5 đã thuộc, 2 chưa trả lời")
  expect(read(0, 2)).toBe("Acoustic Night: 2 chưa trả lời")
  expect(read(0, 0)).toBe("Acoustic Night")
})

describe("the names of the bars", () => {
  const texts = { ...vi.core, ...vi.club }
  const bins = (...from: string[]) => from.map((day) => ({ from: day }))

  it("writes the month into the first day of it, and nothing below", () => {
    const named = nameBins(
      texts,
      bins("2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14"),
      "weeks"
    )
    expect(named.map((b) => b.tick)).toEqual(["23/11", "30", "7/12", "Nay"])
    expect(named.every((b) => b.group === "")).toBe(true)
    expect(named.map((b) => b.name)).toEqual([
      "23–29/11",
      "30/11–6/12",
      "7–13/12",
      "Tuần này, tính đến hôm nay",
    ])
  })

  it("numbers the months, with the year below", () => {
    const named = nameBins(
      texts,
      bins("2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01"),
      "months"
    )
    expect(named.map((b) => b.tick)).toEqual(["11", "12", "1", "Nay"])
    expect(named.map((b) => b.group)).toEqual(["2026", "", "2027", ""])
    expect(named[0].name).toBe("Tháng 11/2026")
  })

  it("says what happened in one of them", () => {
    const { bar } = t.rehearsals
    const week = { name: "7–13/12", running: false, called: 9 }
    expect(plain(bar({ ...week, rehearsals: 2 }))).toBe("7–13/12, 2 buổi tập")
    expect(plain(bar({ ...week, rehearsals: 1, called: 0 }))).toBe(
      "7–13/12, 1 buổi tập, không có người tập"
    )
    expect(bar({ ...week, rehearsals: 0 })).toBe("7–13/12, không có buổi tập")
    expect(bar({ ...week, running: true, rehearsals: 0 })).toBe(
      "7–13/12, chưa có buổi tập"
    )
  })
})
