import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

afterEach(cleanup)

const { planner: t } = vi.show
/** Some spaces and dashes do not break. */
const plain = (text: string | null) =>
  text?.replaceAll("\u00a0", " ").replaceAll("\u2060", "")
const shown = (text: ReactNode) =>
  plain(render(<p>{text}</p>).container.textContent)

describe("the planner in English", () => {
  it("says how long only when somebody is needed", () => {
    const { calledFor } = en.show.planner.who
    const text = (people: number) =>
      shown(calledFor({ people, minutes: 90, aside: (words) => words }))
    expect([0, 9].map(text)).toEqual([
      "Nobody needed yet",
      "9 needed, 1 h 30 min",
    ])
  })
})

describe("the planner in Vietnamese", () => {
  it("says when the show is, or that it has been", () => {
    expect(
      [0, 1, 21].map((days) => plain(t.forShow({ show: "Tình Ca", days })))
    ).toEqual([
      "Tình Ca, hôm nay diễn",
      "Tình Ca, ngày mai diễn",
      "Tình Ca, 21 ngày nữa diễn",
    ])
    expect(
      plain(
        t.showOverWhy({
          show: "Tình Ca",
          day: { weekday: 0, day: 27, month: 12, year: 2026 },
          mayMove: true,
        })
      )
    ).toBe(
      "Tình Ca đã diễn hôm Chủ nhật 27/12/2026. Nếu chương trình dời sang ngày khác, đổi ngày diễn rồi xếp lịch tập."
    )
  })

  it("counts rehearsals and people, none and one included", () => {
    const { songs, who } = t
    expect([0, 1, 3].map((n) => plain(songs.bookedIn(n)))).toEqual([
      "Chưa có trong buổi tập nào",
      "Có trong 1 buổi tập",
      "Có trong 3 buổi tập",
    ])
    expect([0, 1].map((n) => plain(songs.bookedInOther(n)))).toEqual([
      "Chưa có trong buổi tập nào khác",
      "Có trong 1 buổi tập khác",
    ])
    expect([0, 1, 18].map((n) => plain(songs.everyoneText(n)))).toEqual([
      "Chương trình này chưa có thành viên.",
      "Chương trình này mới có 1 thành viên. Người đó tập cả buổi.",
      "Cả 18 người trong chương trình tập từ đầu đến cuối buổi.",
    ])
    expect([1, 2].map((n) => plain(songs.leftLineup(n)))).toEqual([
      "1 bài đã ra khỏi setlist. Khi lưu, bài này cũng bị bỏ khỏi buổi tập.",
      "2 bài đã ra khỏi setlist. Khi lưu, các bài này cũng bị bỏ khỏi buổi tập.",
    ])
    const calledFor = (people: number) =>
      shown(who.calledFor({ people, minutes: 90, aside: (words) => words }))
    expect([0, 9].map(calledFor)).toEqual([
      "Chưa có người tập",
      "9 người tập 1 tiếng rưỡi",
    ])
    expect([1, 3].map((n) => plain(t.when.askedAgain(n)))).toEqual([
      "1 người đã trả lời. Đổi giờ hoặc địa điểm thì người đó phải trả lời lại.",
      "3 người đã trả lời. Đổi giờ hoặc địa điểm thì họ phải trả lời lại.",
    ])
  })

  it("says how much waiting the new order saves, and where a song is", () => {
    const { order } = t
    expect(
      [0, 45].map((minutes) => plain(order.shortened({ minutes })))
    ).toEqual([
      "Đã đổi thứ tự. Mọi người bớt phải chờ một chút.",
      "Đã đổi thứ tự. Mọi người bớt chờ tổng cộng 45 phút.",
    ])
    const at = { song: "Tình Cờ", place: 2, all: 5 }
    expect(
      [
        order.pickedUp(at),
        order.over(at),
        order.moved(at),
        order.stays(at),
      ].map(plain)
    ).toEqual([
      "Đã nhấc Tình Cờ, bài thứ 2 trong 5 bài.",
      "Tình Cờ sẽ là bài thứ 2 trong 5 bài.",
      "Tình Cờ giờ là bài thứ 2 trong 5 bài.",
      "Tình Cờ vẫn là bài thứ 2 trong 5 bài.",
    ])
  })

  it("speaks of the days that were looked at: two weeks, or until the show", () => {
    const { times } = t
    expect([false, true].map((until) => plain(times.none(until)))).toEqual([
      "2 tuần tới không ai rảnh trọn buổi. Thử rút ngắn buổi tập hoặc tự chọn giờ.",
      "Từ nay đến ngày diễn không ai rảnh trọn buổi. Thử rút ngắn buổi tập hoặc tự chọn giờ.",
    ])
    expect(
      [false, true].map((until) => plain(times.nobodyMarked(until)))
    ).toEqual([
      "Chưa ai điền giờ rảnh cho 2 tuần tới. Nhắc mọi người điền, hoặc tự chọn giờ.",
      "Chưa ai điền giờ rảnh từ nay đến ngày diễn. Nhắc mọi người điền, hoặc tự chọn giờ.",
    ])
  })

  it("explains a suggested time", () => {
    const { times } = t
    // Seen and spoken: "1/9 người", "1 trong 9 người".
    expect(
      [1, 3].map((unknown) => shown(times.someUnknown({ unknown, called: 9 })))
    ).toEqual([
      "1/9 người1 trong 9 người tập buổi này chưa điền giờ rảnh, nên chưa biết người đó có đến được không.",
      "3/9 người3 trong 9 người tập buổi này chưa điền giờ rảnh, nên chưa biết họ có đến được không.",
    ])
    expect(
      [
        times.free({ free: 5, called: 9 }),
        times.more(4),
        times.otherTimes({ names: ["An", "Lan"] }),
        times.notThatWeek({ names: ["An"] }),
        times.elsewhere({ names: ["An", "Lan", "Vũ", "Thu"] }),
        times.anyTime({ from: "18:00", to: "21:00" }),
        times.sameFree({ people: 1, from: "18:00", to: "21:00" }),
      ].map(plain)
    ).toEqual([
      "5 người rảnh",
      "Xem thêm 4 khung giờ",
      "An và Lan rảnh giờ khác.",
      "An chưa điền giờ rảnh tuần đó.",
      "An, Lan và 2 người khác có buổi tập khác.",
      "Giờ nào từ 18:00 đến 21:00 cũng được.",
      "Từ 18:00 đến 21:00 đều có 1 người rảnh.",
    ])
  })

  it("speaks of a week in the middle of a sentence", () => {
    const { hours } = t
    const week = (n: number) => ({
      n,
      first: { weekday: 1, day: 28, month: 12, year: 2026 },
      last: { weekday: 0, day: 3, month: 1, year: 2027 },
    })
    expect(
      [0, 1, 2].map((n) =>
        shown(hours.someUnknown({ unknown: 9, called: 14, week: week(n) }))
      )
    ).toEqual([
      "9 người chưa điền giờ rảnh tuần này.",
      "9 người chưa điền giờ rảnh tuần sau.",
      "9 người chưa điền giờ rảnh tuần 28/12–3/1.",
    ])
    expect(plain(hours.nobody({ week: week(1) }))).toBe(
      "Chưa ai điền giờ rảnh tuần sau. Nhắc mọi người điền, hoặc tự chọn giờ."
    )
  })

  it("sums up who is free, and says what somebody has marked instead", () => {
    const { who } = t
    expect(
      [
        who.free(0),
        who.free(7),
        who.cannot(1),
        who.otherTimes(5),
        who.unsure(2),
        who.freeFrom({ time: "18:00" }),
        who.freeUntil({ time: "18:00" }),
        who.freeThatDay({ times: ["09:00–12:00", "20:00–22:00"] }),
        who.notThatDay,
      ].map(plain)
    ).toEqual([
      "Không ai rảnh",
      "7 người rảnh",
      "1 bận",
      "5 rảnh giờ khác",
      "2 chưa rõ",
      "Rảnh từ 18:00",
      "Rảnh đến 18:00",
      "Hôm đó rảnh 09:00–12:00 và 20:00–22:00",
      "Không điền giờ nào ngày này",
    ])
  })

  it("names the other rehearsal, or only that there is one", () => {
    const time = "19:30–21:00"
    expect([
      t.who.elsewhere({ show: "Acoustic Night", time }),
      t.who.elsewhere({ show: undefined, time }),
    ]).toEqual([
      "Có buổi tập Acoustic Night, 19:30–21:00",
      "Có buổi tập khác, 19:30–21:00",
    ])
  })
})
