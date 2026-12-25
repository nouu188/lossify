import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"
import type { Day } from "@/texts/day"

afterEach(cleanup)

/** What a screen reader says. A part of a whole stands there twice: "3/10 bài" is only seen. */
function said(words: ReactNode) {
  const { container, unmount } = render(<p>{words}</p>)
  container.querySelectorAll("[aria-hidden]").forEach((seen) => seen.remove())
  const text = container.textContent.replaceAll("\u00a0", " ")
  unmount()
  return text
}
const friday: Day = { weekday: 5, day: 25, month: 12, year: 2026 }
const same = (words: string) => words

it("answers requests to join by name, or by number when there are several", () => {
  const { requests } = vi.club.people
  expect(said(requests.title(1))).toBe("1 người đăng ký")
  expect(said(requests.acceptAll(12))).toBe("Duyệt cả 12 người")
  expect(said(requests.allText({ folded: 0, marked: 0 }))).toBe(
    "Họ vào câu lạc bộ ngay."
  )
  expect(said(requests.allText({ folded: 2, marked: 1 }))).toBe(
    "Họ vào câu lạc bộ ngay. 2 người trong số này chưa hiện trong danh sách. Không gồm 1 người trùng tên hoặc từng bị đưa ra khỏi câu lạc bộ, bạn duyệt riêng."
  )
  expect(said(requests.declineText({ folded: 1 }))).toBe(
    "Họ đăng ký lại được sau khoảng 14 ngày. 1 người trong số này chưa hiện trong danh sách."
  )
  expect(said(en.club.people.requests.allText({ folded: 0, marked: 2 }))).toBe(
    "They're in the club right away. This leaves out 2 people who have the same name as someone else or were removed before. Accept them separately."
  )
  expect(said(requests.done(["Minh An"]))).toBe("Đã duyệt Minh An")
  expect(said(requests.done(["Minh An", "Hà Thu"]))).toBe("Đã duyệt 2 người")
  expect(said(requests.declined(["Minh An"]))).toBe("Đã từ chối Minh An")
  expect(said(en.club.people.requests.changed(1))).toBe(
    "1 person has withdrawn or was answered by someone else."
  )
})

describe("the overview", () => {
  it.each([
    [0, 0, "No songs yet", "Chưa có bài nào"],
    [1, 0, "1 song, enough people", "1 bài, đủ người"],
    [1, 1, "1 song, needs people", "1 bài, chưa đủ người"],
    [2, 0, "Both have enough people", "Cả 2 bài đều đủ người"],
    [5, 0, "All 5 have enough people", "Cả 5 bài đều đủ người"],
    [5, 4, "1 of 5 has enough people", "1 trong 5 bài đủ người"],
    [5, 2, "3 of 5 have enough people", "3 trong 5 bài đủ người"],
    [5, 5, "All 5 need people", "Cả 5 bài đều chưa đủ người"],
  ])(
    "says how many of %i songs have everyone, when %i need people",
    (songs, needPeople, english, vietnamese) => {
      const fact = { songs, needPeople }
      expect(said(en.club.overview.shows.songsFact(fact))).toBe(english)
      expect(said(vi.club.overview.shows.songsFact(fact))).toBe(vietnamese)
    }
  )

  it.each([
    [0, 0, "No songs yet", "Chưa có bài nào"],
    [1, 0, "No songs ready yet", "Chưa có bài nào mà ai cũng thuộc"],
    [1, 1, "1 song, ready", "1 bài, mọi người đều thuộc"],
    [2, 2, "Both songs are ready", "Cả 2 bài, mọi người đều thuộc"],
    [5, 3, "3 of 5 songs ready", "3 trong 5 bài mọi người đều thuộc"],
    [5, 5, "All 5 songs are ready", "Cả 5 bài, mọi người đều thuộc"],
  ])(
    "says how many of %i songs are ready, when %i are",
    (songs, ready, english, vietnamese) => {
      const fact = { songs, ready }
      expect(said(en.club.overview.shows.practiceFact(fact))).toBe(english)
      expect(said(vi.club.overview.shows.practiceFact(fact))).toBe(vietnamese)
    }
  )

  it("puts the countdown behind the name of the show with a small letter", () => {
    const { show, open, steps } = vi.club.overview
    expect(said(show({ show: "Đêm nhạc", days: 1 }))).toBe(
      "Đêm nhạc, ngày mai diễn"
    )
    expect(said(show({ show: "Đêm nhạc", days: 5 }))).toBe(
      "Đêm nhạc, 5 ngày nữa diễn"
    )
    expect(said(open.show({ show: "Đêm nhạc", days: 0 }))).toBe(
      "Đêm nhạc, hôm nay diễn."
    )
    expect(
      [open.more(3), open.moreByShow(3), open.moreWaiting(1)].map(said)
    ).toEqual(["Xem thêm 3 việc", "Xem thêm 3 việc", "Xem 1 việc chưa gấp"])
    expect(said(steps.invite.joined(1))).toBe("Đã có 1 thành viên.")
  })

  it("keeps the number of days and its word in one text", () => {
    const wraps = { big: same, small: same }
    expect(
      [en, vi].map(({ club }) =>
        said(club.overview.shows.daysLeft({ days: 1, ...wraps }))
      )
    ).toEqual(["1 day", "1 ngày nữa"])
  })
})

describe("the members", () => {
  const { list, person, takeBack, addToShow, byEmail, invite } = vi.club.people

  it("counts them above the list, also while only some are shown", () => {
    const joined = 24
    expect(said(list.title({ shown: 24, joined, invited: 0 }))).toBe(
      "24 thành viên"
    )
    expect(said(list.title({ shown: 24, joined, invited: 1 }))).toBe(
      "24 thành viên, 1 người được mời"
    )
    expect(said(list.title({ shown: 3, joined, invited: 2 }))).toBe(
      "3 trong 24 thành viên, 2 người được mời"
    )
  })

  it("has words of its own for nobody and for one", () => {
    expect([0, 1, 12].map((n) => said(list.found(n)))).toEqual([
      "Không tìm thấy ai",
      "Tìm thấy 1 người",
      "Tìm thấy 12 người",
    ])
    expect([0, 1].map((n) => said(list.picked(n)))).toEqual([
      "Chưa chọn ai",
      "Đã chọn 1 người",
    ])
    expect([1, 12].map((n) => said(list.pickAll(n)))).toEqual([
      "Chọn 1 người",
      "Chọn cả 12 người",
    ])
    expect([0, 1, 3].map((n) => said(takeBack.done(n)))).toEqual([
      "Không còn lời mời nào để thu hồi",
      "Đã thu hồi 1 lời mời",
      "Đã thu hồi 3 lời mời",
    ])
    expect(takeBack.text(1)).toMatch(/^Người này /)
    expect(takeBack.text(3)).toMatch(/^Những người này /)
  })

  it("puts together what stands under a name", () => {
    const note = { invitedBy: null, shows: [], noShow: false }
    expect(person.note(note)).toBe("")
    expect(person.note({ ...note, invitedBy: "Hà Thu", noShow: true })).toBe(
      "Hà Thu mời. Chưa có chương trình nào"
    )
    expect(
      said(
        person.note({ ...note, shows: ["Tình Ca", "Đêm nhạc", "Unplugged"] })
      )
    ).toBe("Tham gia Tình Ca và 2 chương trình khác")
  })

  it("says who of the chosen is in a show already", () => {
    const show = { date: friday, members: 12, already: 0 }
    expect(said(addToShow.show(show))).toBe("T6 25/12, 12 người")
    expect(said(addToShow.show({ ...show, already: 2 }))).toBe(
      "T6 25/12, 12 người, 2 người vừa chọn đã tham gia"
    )
  })

  it("names the addresses it left out, and the ones it can't read", () => {
    const four = ["a@x.vn", "b@x.vn", "c@x.vn", "d@x.vn"]
    expect(said(byEmail.skipped({ members: ["a@x.vn"], invited: four }))).toBe(
      "Đã ở trong câu lạc bộ: a@x.vn. Đã mời từ trước: a@x.vn, b@x.vn và 2 email khác."
    )
    expect(byEmail.skipped({ members: [], invited: [] })).toBe("")
    expect(said(byEmail.misspelled(["linh@gmail"]))).toBe(
      "linh@gmail không phải là email. Kiểm tra lại cách viết."
    )
  })

  it("asks any of the club admins", () => {
    expect(invite.askToTurnOn({ admins: ["An", "Bình"] })).toBe(
      "Link mời đang tắt. Nhờ An hoặc Bình bật giúp."
    )
  })
})

it("says in one line what is in a show, and what the reader does in it", () => {
  const { lineup, mine } = vi.core.shows
  const length = (estimated: boolean) =>
    said(lineup({ songs: 12, minutes: 65, estimated }))
  expect(length(false)).toBe("12 bài, 1 tiếng 5 phút")
  expect(length(true)).toBe("12 bài, khoảng 1 tiếng 5 phút")
  expect([mine.songs(1), mine.past(4)].map(said)).toEqual([
    "Bạn có 1 bài",
    "Bạn đã diễn 4 bài",
  ])
})

it("says until when the invite link works", () => {
  expect(said(vi.club.club.inviteLink.works({ until: friday }))).toBe(
    "Ai mở link này và đăng nhập là vào được câu lạc bộ. Link dùng được đến thứ Sáu 25/12."
  )
})
