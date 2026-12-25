import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { writerName } from "@/lib/names"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"
import type { Day } from "@/texts/day"

const t = vi.core
afterEach(cleanup)

/** Some spaces and dashes do not break. */
const plain = (text: ReactNode) =>
  render(text)
    .container.textContent.replaceAll("\u00a0", " ")
    .replaceAll("\u2060", "")

const link = (words: string) => <a href="/">{words}</a>
const FRIDAY: Day = { weekday: 5, day: 25, month: 12, year: 2026 }
const MONDAY: Day = { weekday: 1, day: 4, month: 1, year: 2027 }
const SUNDAY: Day = { weekday: 0, day: 10, month: 1, year: 2027 }

describe("the way into a club, in Vietnamese", () => {
  it("says who invites, also when nobody knows", () => {
    const { invitedBy, dead } = t.invitations
    expect(invitedBy("Mai Phương")).toBe("Mai Phương mời bạn tham gia")
    expect(invitedBy(null)).toBe("Bạn được mời tham gia")
    expect(dead.why("Mai Phương")).toBe("Nhờ Mai Phương gửi link mới.")
    expect(dead.why(null)).toBe("Hỏi người đã gửi hoặc đăng link này.")
    expect(dead.expiredMeanwhile("Mai Phương")).toBe(
      "Link mời này đã hết hạn. Nhờ Mai Phương gửi link mới."
    )
  })

  it("counts the clubs that invite", () => {
    const { others, noClub } = t.invitations
    expect(others(1)).toBe("Có câu lạc bộ khác mời bạn tham gia")
    expect(plain(others(3))).toBe("3 câu lạc bộ khác mời bạn tham gia")
    expect(plain(noClub.several(2))).toBe("2 câu lạc bộ mời bạn tham gia")
    expect(noClub.whoSees(1)).toBe(
      "Khi bạn tham gia, câu lạc bộ sẽ thấy tên và ảnh đại diện của bạn, quản trị viên thấy cả email."
    )
    expect(noClub.whoSees(2)).toBe(
      "Câu lạc bộ bạn tham gia sẽ thấy tên và ảnh đại diện của bạn, quản trị viên thấy cả email."
    )
  })

  it("speaks of another email only to somebody whom nobody invited", () => {
    const { account } = t.invitations.noClub
    expect(account({ email: "a@b.vn", invited: true })).toBe(
      "Bạn đang dùng tài khoản a@b.vn."
    )
    expect(account({ email: "a@b.vn", invited: false })).toMatch(
      /^Bạn đang dùng tài khoản a@b\.vn\. Nếu .+ email khác/
    )
  })

  it("says what somebody who has asked can expect", () => {
    const { ask, noClub } = t.invitations
    expect(plain(ask.declined({ day: MONDAY }))).toBe(
      "Câu lạc bộ không nhận đăng ký của bạn lúc này. Nếu có nhầm lẫn, nhắn cho người đăng bài. Bạn đăng ký lại được từ thứ Hai 4/1."
    )
    expect(plain(noClub.waitingFor(2))).toBe(
      "2 câu lạc bộ đang xem đăng ký của bạn"
    )
    expect(plain(t.needs.requests.title(3))).toBe(
      "3 người đăng ký tham gia câu lạc bộ"
    )
  })

  it("names the app that is in the way, and what the browser is for", () => {
    const { why, byHand } = t.signIn.inApp
    expect(why({ app: "Zalo", to: "join" })).toBe(
      "Google không cho đăng nhập bên trong ứng dụng Zalo. Mở trang này bằng trình duyệt để tham gia."
    )
    expect(why({ app: null, to: "lossify" })).toBe(
      "Google không cho đăng nhập bên trong ứng dụng này. Mở trang này bằng trình duyệt để đăng nhập."
    )
    expect(byHand({ canOpen: true })).toMatch(/^Không mở được\? Bấm/)
    expect(byHand({ canOpen: false })).toMatch(/^Bấm/)
  })

  it("has a post without a greeting and with the link last", () => {
    const { recruit, result } = t.copied
    expect(recruit.text({ club: "CLB Lossless" })).toBe(
      "CLB Lossless tuyển thành viên mới.\nAi hát hoặc chơi nhạc cụ thì đăng ký tham gia nhé. Đăng nhập bằng Google, không cần bình luận."
    )
    for (const text of [
      recruit.link({ link: "https://a.vn/join/x" }),
      result({ club: "CLB Lossless", link: "https://a.vn/join/x" }),
    ])
      expect(text).toMatch(/: https:\/\/a\.vn\/join\/x$/)
  })

  it("names the one club to leave, or all of them", () => {
    const { leaveFirst, hint } = t.start
    expect(plain(leaveFirst({ clubs: 1, link }))).toBe(
      "Muốn tạo câu lạc bộ mới thì cần rời câu lạc bộ này trước."
    )
    expect(plain(leaveFirst({ clubs: 2, link }))).toBe(
      "Muốn tạo câu lạc bộ mới thì cần rời các câu lạc bộ đang tham gia trước."
    )
    expect(plain(hint({ email: "a@b.vn", days: 60 }))).toBe(
      "Bạn sẽ là quản trị viên, với tài khoản a@b.vn. Câu lạc bộ sẽ bị xóa nếu chỉ có mình bạn, chưa có chương trình nào và bạn không đăng nhập trong 60 ngày."
    )
  })

  it("lists the shows somebody is in already", () => {
    const { shows, lead } = t.welcome
    expect(shows([])).toBe(
      "Chương trình của bạn sẽ hiện ở Trang chủ khi người phụ trách thêm bạn vào."
    )
    expect(shows(["Acoustic"])).toBe(
      "Bạn đã được thêm vào Acoustic. Xem ở Trang chủ."
    )
    expect(shows(["Acoustic", "Tình Ca", "Welcome"])).toBe(
      "Bạn đã được thêm vào Acoustic, Tình Ca và Welcome. Xem ở Trang chủ."
    )
    expect(plain(lead({ club: <b>Lossless</b> }))).toBe(
      "Bạn đã tham gia Lossless. Trả lời 2 câu hỏi ngắn trước khi bắt đầu."
    )
  })
})

describe("the page about the reader, in Vietnamese", () => {
  it("says what they are in the club", () => {
    const { roleIn } = t.me
    const me = { name: "Linh", club: "Lossless" }
    expect(roleIn({ ...me, isAdmin: true })).toBe(
      "Linh, quản trị viên của Lossless"
    )
    expect(roleIn({ ...me, isAdmin: false })).toBe(
      "Linh, thành viên của Lossless"
    )
  })

  it("says who filled in what they play, also when that person has left", () => {
    const by = (memberId: string | null) =>
      t.me.partsBy({ by: writerName(t, { memberId, name: "Lê Tâm" }) })
    expect(by("tam")).toBe(
      "Mục này do Lê Tâm chọn giúp. Chưa đúng thì bạn sửa lại."
    )
    expect(by(null)).toBe(
      "Mục này do một thành viên cũ chọn giúp. Chưa đúng thì bạn sửa lại."
    )
  })

  it("names the club only to somebody who is in several", () => {
    const { leave, deleteClub } = t.me
    expect(leave.button({ club: null })).toBe("Rời câu lạc bộ")
    expect(leave.button({ club: "Lossless" })).toBe("Rời Lossless")
    expect(deleteClub.button({ club: null })).toBe("Xóa câu lạc bộ")
    expect(deleteClub.button({ club: "Lossless" })).toBe("Xóa Lossless")
  })

  it("mentions invitations only while there are some", () => {
    const { why } = t.me.deleteClub
    expect(why({ invited: true })).toBe(
      "Bạn là thành viên duy nhất. Mọi chương trình, bài hát và buổi tập sẽ bị xóa cùng câu lạc bộ. Lời mời đang chờ không dùng được nữa. Xóa rồi không khôi phục được."
    )
    expect(why({ invited: false })).toBe(
      "Bạn là thành viên duy nhất. Mọi chương trình, bài hát và buổi tập sẽ bị xóa cùng câu lạc bộ. Xóa rồi không khôi phục được."
    )
  })
})

describe("free time, in Vietnamese", () => {
  const { freeTime } = t

  it("names the weeks and what happened to them", () => {
    expect([0, 1, 2, 3].map((n) => plain(freeTime.week(n)))).toEqual([
      "Tuần này",
      "Tuần sau",
      "2 tuần nữa",
      "3 tuần nữa",
    ])
    const last = (n: number) => plain(freeTime.sameAs({ n, before: null }))
    expect([0, 1].map(last)).toEqual(["Giống tuần trước", "Giống tuần này"])
    const days = { first: MONDAY, last: SUNDAY }
    expect(plain(freeTime.sameAs({ n: 3, before: days }))).toBe(
      "Giống tuần 4–10/1"
    )
    const { notThatWeek } = freeTime.fill
    expect(
      [0, 1, 2].map((n) => plain(notThatWeek({ name: "An", n, week: days })))
    ).toEqual([
      "An chưa điền tuần này",
      "An chưa điền tuần sau",
      "An chưa điền tuần 4–10/1",
    ])
    expect(plain(freeTime.copyTo({ weeks: 1 }))).toBe(
      "Chép sang tuần còn trống"
    )
    expect(plain(freeTime.copyTo({ weeks: 2 }))).toBe(
      "Chép sang 2 tuần còn trống"
    )
    const { week, copied, days: several } = freeTime.done
    expect(week({ n: 0, week: days, name: null })).toBe(
      "Đã bỏ giờ rảnh tuần này"
    )
    expect(plain(week({ n: 2, week: days, name: "Minh An" }))).toBe(
      "Đã bỏ giờ rảnh tuần 4–10/1 của Minh An"
    )
    expect(plain(copied({ weeks: [days], name: "Minh An" }))).toBe(
      "Đã điền tuần 4–10/1 cho Minh An"
    )
    const three = [FRIDAY, days.first, days.last]
    expect(plain(several({ days: three, name: null }))).toBe(
      "Đã đổi giờ rảnh của 3 ngày"
    )
    expect(plain(several({ days: three, name: "Minh An" }))).toBe(
      "Đã đổi giờ rảnh 3 ngày của Minh An"
    )
    expect(plain(several({ days: [days.first], name: "Minh An" }))).toBe(
      "Đã đổi giờ rảnh T2 4/1 của Minh An"
    )
  })

  it("reads a cell out as a whole sentence", () => {
    const { day, cell, some, now } = freeTime.spoken
    expect(plain(day({ day: FRIDAY, isToday: false }))).toBe(
      "Thứ Sáu 25/12, điền giờ lẻ"
    )
    expect(day({ day: FRIDAY, isToday: true })).toBe(
      "Hôm nay 25/12, điền giờ lẻ"
    )
    const evening = { day: FRIDAY, from: "18:00", to: "22:00" }
    expect(plain(cell({ ...evening, part: "evening" }))).toBe(
      "Thứ Sáu 25/12, buổi tối, từ 18:00 đến 22:00"
    )
    expect(plain(cell({ ...evening, part: "all" }))).toBe(
      "Thứ Sáu 25/12, cả ngày"
    )
    expect(plain(cell(evening))).toBe("Thứ Sáu 25/12, từ 18:00 đến 22:00")
    const times = [
      { from: "19:00", to: "21:00" },
      { from: "22:00", to: "23:00" },
    ]
    expect(plain(some(times.slice(0, 1)))).toBe(
      "rảnh từ 19:00 đến 21:00, sửa giờ"
    )
    expect(plain(now({ day: SUNDAY, times }))).toBe(
      "Chủ nhật 10/1: rảnh từ 19:00 đến 21:00 và từ 22:00 đến 23:00."
    )
    expect(plain(now({ day: SUNDAY, times: [] }))).toBe(
      "Chủ nhật 10/1: không có giờ rảnh."
    )
  })

  it("says what a change was about, with the day behind the part of the day", () => {
    const { marked, cleared, saved } = freeTime.done
    const evening = { day: FRIDAY, part: "evening" } as const
    expect(plain(marked({ ...evening, name: null }))).toBe(
      "Đã chọn tối T6 25/12"
    )
    expect(plain(cleared({ ...evening, part: "all", name: "Minh An" }))).toBe(
      "Đã bỏ cả ngày T6 25/12 của Minh An"
    )
    expect(plain(saved({ days: [MONDAY, FRIDAY, SUNDAY], name: null }))).toBe(
      "Đã lưu giờ rảnh T2, T6 và CN"
    )
    expect(freeTime.dialog.remove({ from: "19:00", to: "21:00" })).toBe(
      "Bỏ khoảng từ 19:00 đến 21:00"
    )
    expect(freeTime.dialog.add({ isFirst: true })).toBe("Thêm giờ rảnh")
    expect(freeTime.dialog.add({ isFirst: false })).toBe("Thêm khoảng giờ khác")
  })

  it("says whose clock counts", () => {
    expect(freeTime.zone({ zone: null, offset: "GMT+7" })).toBe(
      "Giờ ở đây tính theo giờ Việt Nam (GMT+7)."
    )
    expect(freeTime.zone({ zone: "Europe/Berlin", offset: "GMT+1" })).toBe(
      "Giờ ở đây tính theo múi giờ Europe/Berlin (GMT+1)."
    )
  })
})

describe("free time that somebody else has filled in", () => {
  const { fill, helped } = t.freeTime
  const { fill: fillEn, helped: helpedEn } = en.core.freeTime
  const days = [
    { day: FRIDAY, times: ["evening" as const] },
    { day: MONDAY, times: ["morning" as const, "afternoon" as const] },
    { day: SUNDAY, times: ["all" as const] },
    {
      day: { ...FRIDAY, day: 26, weekday: 6 },
      times: [{ time: "19:00–22:30" }],
    },
  ]

  it("names who it was, and says whether anything was taken away", () => {
    const by = ["Tam Lê"]
    expect(helped.note({ by, changed: false })).toBe(
      "Tam Lê điền giúp bạn giờ rảnh."
    )
    expect(helped.note({ by, changed: true })).toBe(
      "Tam Lê sửa giúp bạn giờ rảnh."
    )
    expect(fill.byOther({ by, changed: false })).toBe("Tam Lê điền giúp")
    expect(fill.byOther({ by, changed: true })).toBe("Tam Lê sửa giúp")
    expect(helpedEn.note({ by, changed: false })).toBe(
      "Tam Lê marked free time for you."
    )
    expect(helpedEn.note({ by, changed: true })).toBe(
      "Tam Lê changed your free time."
    )
    expect(fillEn.byOther({ by, changed: true })).toBe("Changed by Tam Lê")
  })

  it("names two of them, and somebody who has left", () => {
    const gone = (texts: typeof t) =>
      writerName(texts, { memberId: null, name: "x" })
    const two = { by: ["Tam Lê", "Minh An"], changed: false }
    expect(plain(helped.note(two))).toBe(
      "Tam Lê và Minh An điền giúp bạn giờ rảnh."
    )
    expect(helpedEn.note(two)).toBe(
      "Tam Lê and Minh An marked free time for you."
    )
    expect(plain(helped.note({ by: [gone(t)], changed: false }))).toBe(
      "Một thành viên cũ điền giúp bạn giờ rảnh."
    )
    expect(helpedEn.note({ by: [gone(en.core)], changed: false })).toBe(
      "A former member marked free time for you."
    )
    expect(fillEn.byOther({ by: [gone(en.core)], changed: false })).toBe(
      "Added by a former member"
    )
  })

  it("lists the times by day, in the words of the week, with hours behind their day", () => {
    expect(plain(helped.added({ weeks: null, days }))).toBe(
      "Thêm: tối T6 25/12; sáng và chiều T2 4/1; cả ngày CN 10/1; T7 26/12, 19:00–22:30"
    )
    const hours = [
      { day: MONDAY, times: ["morning" as const, { time: "19:30–22:00" }] },
      { day: SUNDAY, times: [{ time: "20:00–01:00 hôm sau" }] },
    ]
    expect(plain(helped.added({ weeks: null, days: hours }))).toBe(
      "Thêm: T2 4/1, sáng và 19:30–22:00; CN 10/1, 20:00–01:00 hôm sau"
    )
    expect(plain(helped.removed({ weeks: null, days: days.slice(0, 1) }))).toBe(
      "Bỏ: tối T6 25/12"
    )
    expect(plain(helpedEn.added({ weeks: null, days }))).toBe(
      "Added: Fri 25 Dec evening, Mon 4 Jan morning and afternoon, Sun 10 Jan all day, Sat 26 Dec 19:00–22:30"
    )
  })

  it("ends no line inside a day and its hours", () => {
    const one = { weeks: null, days: days.slice(3) }
    expect(helped.added(one)).toBe(
      "Thêm: T7\u00a026/12,\u00a019:00–\u206022:30"
    )
    expect(helpedEn.added(one)).toBe(
      "Added: Sat\u00a026\u00a0Dec\u00a019:00–\u206022:30"
    )
  })

  it("tells people who have not joined yet apart from those who can read it now", () => {
    const name = "Minh An"
    expect(fill.howTo({ name, isInvited: false })).toBe(
      "Chọn đến đâu lưu đến đó. Minh An thấy bạn điền giúp và sửa lại được."
    )
    expect(fill.howTo({ name, isInvited: true })).toBe(
      "Chọn đến đâu lưu đến đó. Khi tham gia, Minh An sẽ thấy bạn điền giúp và sửa lại được."
    )
    expect(fillEn.howTo({ name, isInvited: true })).toBe(
      "Changes are saved as you make them. Once they join, Minh An can see that you added this, and can change it."
    )
  })

  it("says a weekday once for several weeks", () => {
    const weeks = { count: 4, from: { ...MONDAY, day: 28, month: 12 } }
    expect(plain(helped.added({ weeks, days: days.slice(0, 2) }))).toBe(
      "Thêm trong 4 tuần từ 28/12: tối T6; sáng và chiều T2"
    )
    expect(plain(helpedEn.removed({ weeks, days: days.slice(0, 2) }))).toBe(
      "Removed for 4 weeks from 28 Dec: Fri evening, Mon morning and afternoon"
    )
  })
})
