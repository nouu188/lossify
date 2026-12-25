import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import type { Day } from "@/texts/day"

afterEach(cleanup)

const { rehearsals: t } = vi.show
const saturday: Day = { weekday: 6, day: 26, month: 12, year: 2026 }
const sunday: Day = { weekday: 0, day: 27, month: 12, year: 2026 }
/** Some spaces do not break. */
const plain = (text: string | null) => text?.replaceAll("\u00a0", " ")
const shown = (text: ReactNode) =>
  plain(render(<p>{text}</p>).container.textContent)
const bold = (words: string) => <b>{words}</b>

describe("the rehearsals in Vietnamese", () => {
  it("says how many are left, and that none is", () => {
    expect([0, 1, 4].map((n) => plain(t.toGo(n)))).toEqual([
      "Sắp tới chưa có buổi tập nào",
      "Còn 1 buổi tập",
      "Còn 4 buổi tập",
    ])
    expect(plain(t.others(1))).toBe("1 buổi tập tiếp theo")
    expect(t.past(5)).toBe("Buổi tập đã qua (5)")
  })

  it("writes the weekday small inside a sentence, and Sunday always big", () => {
    expect([t.next(0), t.next(1), t.next(2)].map(plain)).toEqual([
      "Buổi tập tới, hôm nay",
      "Buổi tập tới, ngày mai",
      "Buổi tập tới, 2 ngày nữa",
    ])
    expect([t.editOn(saturday), t.moreOn(sunday)].map(plain)).toEqual([
      "Sửa buổi tập thứ Bảy 26/12",
      "Thao tác khác cho buổi tập Chủ nhật 27/12",
    ])
    expect(plain(t.cancelQuestion(saturday))).toBe(
      "Hủy buổi tập thứ Bảy 26/12?"
    )
    expect(
      [t.removal.cancel.done(sunday), t.removal.delete.done(saturday)].map(
        plain
      )
    ).toEqual([
      "Đã hủy buổi tập Chủ nhật 27/12",
      "Đã xóa buổi tập thứ Bảy 26/12",
    ])
  })

  it("names the days of the calendar", () => {
    const { calendar } = t
    expect(
      [
        calendar.booked({ day: saturday, rehearsals: 2 }),
        calendar.showOn(sunday),
        calendar.showDay(saturday),
      ].map(plain)
    ).toEqual([
      "Thứ Bảy 26/12, 2 buổi tập",
      "Chủ nhật 27/12, ngày diễn",
      "Ngày diễn: thứ Bảy 26/12",
    ])
  })

  it("speaks of one person or of many before it cancels", () => {
    expect(plain(t.cancelText({ people: 1, share: false }))).toBe(
      "Buổi này có 1 người tập. Lossify không tự báo cho người đó. Hủy xong, bạn có thể sao chép tin báo hủy để gửi vào nhóm chat."
    )
    expect(plain(t.cancelText({ people: 11, share: true }))).toBe(
      "Buổi này có 11 người tập. Lossify không tự báo cho họ. Hủy xong, bạn có thể chia sẻ tin báo hủy để gửi vào nhóm chat."
    )
  })

  it("tells what each person on a song answered", () => {
    const { said, song } = t.now
    expect(plain(t.now.earlier(1))).toBe("1 bài trước đó")
    expect(
      shown(song({ from: "19:40", to: "20:20", plan: (words) => words }))
    ).toBe("Bây giờ, dự kiến 19:40–20:20")
    expect(
      [
        said.yes({ name: "An" }),
        said.late({ name: "An", note: "19:30", mark: bold }),
        said.late({ name: "An", note: "", mark: bold }),
        said.no({ name: "An", mark: bold }),
        said.none({ name: "An", mark: bold }),
      ].map(shown)
    ).toEqual([
      "An",
      "An đến muộn (19:30)",
      "An đến muộn",
      "An không đến được",
      "An chưa trả lời",
    ])
    const { wrote } = t.answers
    expect([
      wrote.late({ name: "An", time: "19:30" }),
      wrote.late({ name: "An", time: "" }),
    ]).toEqual(["An: đến muộn, lúc 19:30", "An: đến muộn"])
  })

  it("joins the names in a warning, also when the other show is unknown", () => {
    const { warnings } = t
    expect(
      warnings.doubleBooked({ names: ["An", "Lan"], show: "Acoustic Night" })
    ).toBe("An và Lan có buổi tập Acoustic Night cùng giờ.")
    expect(
      plain(
        warnings.doubleBooked({
          names: ["An", "Lan", "Vũ", "Thu", "Chi"],
          show: undefined,
        })
      )
    ).toBe("An, Lan, Vũ và 2 người khác có buổi tập khác cùng giờ.")
    expect(warnings.notFree({ names: ["An"] })).toBe(
      "An chưa báo rảnh trọn buổi này."
    )
    expect(
      warnings.without({
        names: ["An", "Vũ"],
        parts: ["Vocals", "Guitar"],
        song: "Tình Cờ",
      })
    ).toBe("Vắng An và Vũ thì “Tình Cờ” thiếu Vocals và Guitar.")
    expect(plain(warnings.withoutMore(2))).toBe("2 bài khác cũng thiếu người.")
  })

  it("lists what somebody else changed", () => {
    expect(t.changed(["songs", "place", "note"])).toBe(
      "các bài cần tập, địa điểm và ghi chú"
    )
    expect(t.changed([])).toBe("")
  })
})
