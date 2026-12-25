import { render } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

/** With ordinary spaces: between a number and its word stands one that never breaks. */
const read = (text: string) => text.replaceAll("\u00a0", " ")

describe("the lineup, in English", () => {
  const { lineup } = en.show

  it("announces the position within the section", () => {
    expect(
      lineup.moved({ song: "Nơi Này Có Anh", number: 2, section: "Opening" })
    ).toBe("Moved “Nơi Này Có Anh” to number 2 in “Opening”")
  })

  it("announces section moves", () => {
    const { movedUp, movedDown } = lineup.section
    expect(movedUp({ section: "Opening" })).toBe("Moved “Opening” up")
    expect(movedDown({ section: "Opening" })).toBe("Moved “Opening” down")
  })

  it("asks for people even when nobody has said which parts there are", () => {
    expect(lineup.needs({ parts: ["Bass", "Cajon"] })).toBe("Needs Bass, Cajon")
    expect(lineup.needs({ parts: [] })).toBe("Needs people")
  })

  it("says when a section starts", () => {
    const timing = (startsAbout: boolean, takesAbout: boolean) =>
      read(
        lineup.timing({ time: "19:45", minutes: 12, startsAbout, takesAbout })
      )
    expect(timing(false, true)).toBe("19:45, about 12 min")
    expect(timing(true, false)).toBe("About 19:45, 12 min")
  })
})

describe("the lineup, in Vietnamese", () => {
  const { lineup } = vi.show

  it("adds songs and minutes up", () => {
    const length = (songs: number, minutes: number | null, estimated = false) =>
      read(lineup.length({ songs, minutes, estimated }))
    expect(length(0, null)).toBe("Chưa có bài nào")
    expect(length(1, null)).toBe("1 bài")
    expect(length(12, 48, true)).toBe("12 bài, khoảng 48 phút")
    expect(length(12, 65)).toBe("12 bài, 1 tiếng 5 phút")
  })

  it("says when a section starts", () => {
    const timing = (startsAbout: boolean, takesAbout: boolean) =>
      read(
        lineup.timing({ time: "19:45", minutes: 12, startsAbout, takesAbout })
      )
    expect(timing(false, false)).toBe("19:45, dài 12 phút")
    // Only the songs before it have no length, or only its own.
    expect(timing(true, false)).toBe("Khoảng 19:45, dài 12 phút")
    expect(timing(false, true)).toBe("19:45, dài khoảng 12 phút")
  })

  it("shows a part of a whole short and reads it out in words", () => {
    const seenAndSpoken = (text: ReactNode) => {
      const { container } = render(<p>{text}</p>)
      const hidden = container.querySelector("[aria-hidden]")?.textContent
      const spoken = container.querySelector(".sr-only")?.textContent
      return [hidden, spoken]
    }
    expect(seenAndSpoken(lineup.ready({ ready: 3, people: 5 }))).toEqual([
      "3/5",
      "3 trong 5",
    ])
    expect(seenAndSpoken(lineup.cast.step({ n: 1, of: 3 }))).toEqual([
      "1/3",
      "1 trong 3",
    ])
    expect(lineup.cast.stepSpoken({ n: 1, of: 3, song: "Tình Cờ" })).toBe(
      "Bài 1 trong 3, Tình Cờ"
    )
  })

  it("begins the name of a cell with what stands in it", () => {
    const cell = (names: string[], hasPart: boolean) =>
      lineup.cell({ names, hasPart, part: "Trống", song: "Tình Cờ" })
    expect(cell(["An", "Bạn"], true)).toBe(
      "An, Bạn: Trống, bài Tình Cờ. Đổi người"
    )
    expect(cell([], true)).toBe("Chưa có người: Trống, bài Tình Cờ")
    expect(cell([], true).startsWith(vi.core.music.needsSomeone)).toBe(true)
    expect(cell([], false)).toBe("Thêm người: Trống, bài Tình Cờ")
  })

  it("begins the name of the button with what stands on it", () => {
    for (const parts of [["Bass", "Trống"], []])
      expect(
        lineup
          .needsSpoken({ parts, song: "Tình Cờ" })
          .startsWith(lineup.needs({ parts }))
      ).toBe(true)
  })

  it("reads out where a dragged song is", () => {
    const place = { number: 2, section: "Mở màn" }
    expect(lineup.drag.over({ song: "Tình Cờ", place })).toBe(
      "“Tình Cờ”, bài thứ 2 trong “Mở màn”"
    )
    expect(lineup.drag.picked({ song: "Tình Cờ", place: null })).toBe(
      "Đã nhấc “Tình Cờ”, chưa có chỗ"
    )
  })

  it("says where a song went", () => {
    const place = { song: "Tình Cờ", number: 2, section: "Mở màn" }
    expect(lineup.movedUndo(place)).toBe(
      "Đã chuyển “Tình Cờ” thành bài thứ 2 trong “Mở màn”"
    )
    expect(read(lineup.toIdeas.why(2))).toBe(
      "Bài này cũng bị bỏ khỏi 2 buổi tập sắp tới."
    )
  })

  it("says why a section cannot go yet", () => {
    expect(read(lineup.section.deleteFirst(3))).toBe(
      "Chuyển 3 bài trong phần này đi rồi mới xóa được."
    )
  })

  it("names who stays on a part", () => {
    expect(lineup.cast.staying(["An"])).toBe("Vẫn còn An.")
    expect(read(lineup.cast.staying(["An", "Bình", "Chi", "Duy"]))).toBe(
      "Vẫn còn An, Bình và 2 người khác."
    )
  })

  it("says what goes with a deleted song", () => {
    expect(read(lineup.deleteWhy(2))).toBe(
      "Phân công, ghi chú và câu trả lời của mọi người về bài này cũng bị xóa. Bài này bị bỏ khỏi 2 buổi tập sắp tới. Nếu hoàn tác ngay, bài trở lại mục Đề xuất, nhưng không trở lại lịch tập."
    )
    expect(lineup.deleteWhy(0)).toMatch(/bài trở lại mục Đề xuất\.$/)
    expect(lineup.deleteWhy(0)).not.toMatch(/buổi tập|lịch tập/)
  })

  it("names a deleted song when it is known", () => {
    expect(lineup.cast.gone({ song: "Tình Cờ" })).toBe(
      "Bài “Tình Cờ” đã bị xóa"
    )
    expect(lineup.cast.gone({})).toBe("Bài này đã bị xóa")
  })
})
