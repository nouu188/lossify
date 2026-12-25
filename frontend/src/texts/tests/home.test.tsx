import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, expect, it } from "vitest"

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
const saturday: Day = { weekday: 6, day: 26, month: 12, year: 2026 }
const sunday: Day = { weekday: 0, day: 27, month: 12, year: 2026 }

it("says when the next rehearsal is", () => {
  const { rehearsal } = vi.core.home
  expect(
    [
      rehearsal.now,
      rehearsal.startsIn(1),
      rehearsal.startsIn(11),
      rehearsal.soon({ ahead: vi.core.dates.inHours(3) }),
      rehearsal.next({ days: 0 }),
      rehearsal.next({ days: 1 }),
      rehearsal.next({ days: 48 }),
    ].map(said)
  ).toEqual([
    "Buổi tập đang diễn ra",
    "Buổi tập tới, 1 phút nữa",
    "Buổi tập tới, 11 phút nữa",
    "Buổi tập tới, 3 giờ nữa",
    "Buổi tập tới, hôm nay",
    "Buổi tập tới, ngày mai",
    "Buổi tập tới, 48 ngày nữa",
  ])
})

it("writes the weekday out on the poster, in words that may stand on two lines", () => {
  const { title, until } = vi.core.home.rehearsal
  expect(title({ day: saturday, time: "19:00" })).toBe("Thứ Bảy 19:00")
  expect(title({ day: sunday, time: "09:00" })).toBe("Chủ nhật 09:00")
  expect(until({ day: saturday, time: "21:00" })).toBe(
    "Ngày 26/12, tập đến 21:00"
  )
  expect(en.core.home.rehearsal.title({ day: saturday, time: "19:00" })).toBe(
    "Sat 19:00"
  )
})

it("says who the rehearsal is for", () => {
  const { wholeCast, yourSongs } = vi.core.home.rehearsal
  expect(said(wholeCast({ show: <a href="/">Đêm nhạc</a> }))).toBe(
    "Đêm nhạc, tập cả chương trình"
  )
  expect(said(yourSongs({ songs: 1, time: "19:00–19:40" }))).toBe(
    "Bạn tập 1 bài, khoảng 19:00–19:40"
  )
  expect(
    said(en.core.home.rehearsal.yourSongs({ songs: 1, time: "19:00–19:40" }))
  ).toBe("You have 1 song, around 19:00–19:40")
})

it.each([
  [
    0,
    "You don't have a song yet. You have no upcoming rehearsals.",
    "Sắp tới bạn chưa có bài hay buổi tập nào.",
  ],
  [
    1,
    "You have 1 song. You have no upcoming rehearsals.",
    "Bạn có 1 bài. Sắp tới bạn chưa có buổi tập nào.",
  ],
  [
    3,
    "You have 3 songs. You have no upcoming rehearsals.",
    "Bạn có 3 bài. Sắp tới bạn chưa có buổi tập nào.",
  ],
])(
  "says it to a member with %i songs and no rehearsal",
  (songs, english, vietnamese) => {
    expect(en.core.home.show.noRehearsalForYou({ songs })).toBe(english)
    expect(said(vi.core.home.show.noRehearsalForYou({ songs }))).toBe(
      vietnamese
    )
  }
)

it("tells whoever runs the show about rehearsals for others", () => {
  const { show } = vi.core.home
  expect(
    [
      show.today,
      show.next({ days: 9 }),
      show.noRehearsal({ songs: 0 }),
      show.noRehearsal({ songs: 2 }),
      show.rehearsalForOthers({ songs: 2, day: saturday, time: "19:00" }),
      show.rehearsalForOthers({ songs: 0, day: sunday, time: "19:00" }),
    ].map(said)
  ).toEqual([
    "Hôm nay diễn",
    "Buổi diễn tới, 9 ngày nữa",
    "Bạn chưa có bài nào. Sắp tới chưa có buổi tập nào.",
    "Bạn có 2 bài. Sắp tới chưa có buổi tập nào.",
    "Bạn có 2 bài. Buổi tập tới là thứ Bảy 26/12, 19:00. Buổi này không có bài của bạn.",
    "Bạn chưa có bài nào. Buổi tập tới là Chủ nhật 27/12, 19:00. Buổi này không có bài của bạn.",
  ])
})

it("looks back at the last show", () => {
  const { last } = vi.core.home
  expect(said(last.title({ days: -1 }))).toBe("Buổi diễn gần nhất, hôm qua")
  expect(said(last.title({ days: -4 }))).toBe(
    "Buổi diễn gần nhất, 4 ngày trước"
  )
  expect(said(last.songs({ songs: 10, mine: 1 }))).toBe(
    "Bạn diễn 1 trong 10 bài"
  )
  expect(said(last.songs({ songs: 10, mine: 0 }))).toBe("10 bài")
  expect(said(en.core.home.last.songs({ songs: 1, mine: 1 }))).toBe(
    "1 song, and you performed 1"
  )
})

it("leads to the rest of what the shows need", () => {
  const { home } = vi.core
  expect([home.needsTitle(1), home.needsTitle(2)]).toEqual([
    "Việc cần làm",
    "Việc cần làm",
  ])
  expect(said(home.moreInClub(5))).toBe("Xem thêm 5 việc ở mục Câu lạc bộ")
  expect(home.later.sameTime({ show: "Đêm nhạc" })).toBe(
    "Trùng giờ với buổi tập Đêm nhạc."
  )
})
