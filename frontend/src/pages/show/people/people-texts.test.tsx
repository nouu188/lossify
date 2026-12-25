import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const { people } = en.show
/** With ordinary spaces: between a number and its word stands one that never breaks. */
const read = (text: string) => text.replaceAll("\u00a0", " ")

const parts = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    part: "Vocals",
    song: `Song ${i + 1}`,
  }))

describe("the people of a show, in English", () => {
  it("counts people", () => {
    expect(people.open.answer(8)).toBe("8 people haven't answered")
    expect(people.open.songs(1)).toBe("1 person doesn't have a song yet")
  })

  it("counts the places to fill down", () => {
    expect([2, 1, 0].map(people.remove.toFill)).toEqual([
      "2 parts to fill.",
      "1 part to fill.",
      "Every part has someone.",
    ])
  })

  it("asks before the last show admin loses the role", () => {
    const { question, questionWhy } = people.role
    expect(question({ name: "Linh" })).toBe("Remove Linh as show admin?")
    expect(questionWhy).toBe(
      "This show will have no show admin. Club admins can still change it."
    )
  })

  it("looks back once the show is over", () => {
    const past = (isMe: boolean, songs: number) =>
      read(people.past({ isMe, songs }))
    expect(past(true, 0)).toBe("You had no songs.")
    expect(past(false, 0)).toBe("Had no songs.")
    expect(past(true, 1)).toBe("You performed 1 song.")
    expect(past(false, 3)).toBe("Performed 3 songs.")
  })

  it("says who stays", () => {
    const { placeWhy } = people.remove
    expect(placeWhy({ staying: ["Thắng Vũ"], isIdea: false })).toBe(
      "Thắng Vũ is still on this part"
    )
    expect(placeWhy({ staying: ["An", "Duy"], isIdea: true })).toBe(
      "Song idea, An and Duy are still on this part"
    )
  })

  it.each([
    [0, 0, "You have no songs or upcoming rehearsals."],
    [0, 1, "You'll be removed from 1 upcoming rehearsal."],
    [1, 0, "Someone else will have to take over Vocals in “Song 1”."],
    [
      6,
      2,
      "Someone else will have to take over Vocals in “Song 1”, Vocals in “Song 2”, Vocals in “Song 3”, Vocals in “Song 4” and 2 more. You'll also be removed from 2 upcoming rehearsals.",
    ],
  ])("leaving %i parts and %i rehearsals", (songs, rehearsals, text) => {
    expect(people.leave.why({ parts: parts(songs), rehearsals })).toBe(text)
  })
})

describe("the people of a show, in Vietnamese", () => {
  const { people } = vi.show
  const friday = { weekday: 5, day: 8, month: 1, year: 2027 }

  it("says whom to ask", () => {
    expect(people.hint({ ask: ["An", "Bình"] })).toBe(
      "Chọn tên để xem bài của từng người. Muốn đổi phân công hay lịch tập thì hỏi An hoặc Bình."
    )
    expect(people.hint({ ask: [] })).toContain("hỏi quản trị viên câu lạc bộ.")
    expect(people.hint({ ask: null })).toBe(
      "Chọn tên để xem bài của từng người."
    )
  })

  it("says that nobody was found", () => {
    expect(people.noMatch({ text: "bass", only: null })).toBe(
      "Không tìm thấy “bass” trong chương trình này."
    )
    expect(people.noMatch({ text: "bass", only: "answer" })).toBe(
      "Không tìm thấy “bass” trong số người chưa trả lời."
    )
  })

  it("names the rehearsal on the chip", () => {
    const { answerFor, answerForSpoken } = people.chips
    expect(read(answerFor({ day: friday, isNear: true }))).toBe(
      "Chưa trả lời buổi thứ Sáu"
    )
    expect(read(answerFor({ day: friday, isNear: false }))).toBe(
      "Chưa trả lời buổi T6 8/1"
    )
    expect(read(answerForSpoken({ day: friday }))).toBe(
      "Chưa trả lời buổi thứ Sáu 8/1"
    )
  })

  it("counts songs in a row", () => {
    const { songs } = people.row
    expect(read(songs({ songs: 3, isOver: false }))).toBe("3 bài")
    expect(songs({ songs: 0, isOver: false })).toBe("Chưa có bài")
    expect(songs({ songs: 0, isOver: true })).toBe("Không có bài")
  })

  it("says when somebody is free", () => {
    const { times } = people.freeTime
    expect(times(["all-day"])).toBe("cả ngày")
    expect(
      times([
        { from: "08:00", to: "12:00" },
        { from: "18:00", to: null },
      ])
    ).toBe("08:00–12:00 và từ 18:00")
  })

  it("starts a sentence with a capital letter, whoever filled the parts in", () => {
    const { chosenBy } = people.parts
    expect(chosenBy({ by: "một thành viên cũ" })).toBe(
      "Một thành viên cũ chọn giúp"
    )
  })

  it("says what adding people did", () => {
    const { add } = people
    expect(read(add.done({ names: ["An", "Bình"], show: "Tình Ca" }))).toBe(
      "Đã thêm 2 người vào Tình Ca"
    )
    expect(add.done({ names: ["An"], show: "Tình Ca" })).toBe(
      "Đã thêm An vào Tình Ca"
    )
    expect(read(add.returns({ songs: 3, takenOver: true }))).toBe(
      "Nhận lại 3 bài, người nhận thay vẫn giữ bài"
    )
    expect(add.returns({ songs: 0, takenOver: false })).toBe(
      "Trở lại như trước"
    )
    // Every reason for which the server keeps somebody.
    const why =
      "đã có bài, đã trả lời về buổi tập hoặc đồ cần mang, hoặc đã thêm ảnh hậu trường."
    expect(add.stillInWhy(1)).toBe(`Người này ${why}`)
    expect(add.stillInWhy(2)).toBe(`Họ ${why}`)
    expect(read(add.withoutSongs(["An", "Bình", "Chi", "Duy"]))).toBe(
      "Đã thêm lại An, Bình và 2 người khác, nhưng chưa có bài"
    )
  })

  it("says who cannot be added, and why", () => {
    const { add } = people
    expect(add.nobodyPlays(["Bass", "Trống"])).toBe(
      "Không còn ai trong câu lạc bộ có thể nhận Bass hoặc Trống."
    )
    expect(add.alreadyIn(["An", "Bình"])).toBe(
      "An và Bình đã ở trong chương trình này."
    )
    expect(
      read(add.undoFailed({ names: ["An", "Bình"], show: "Tình Ca" }))
    ).toBe("Chưa hoàn tác được. 2 người vẫn ở trong Tình Ca.")
  })

  it("counts what is picked", () => {
    const { picked, pickAll, submit, more } = people.add
    expect([0, 3].map((n) => read(picked(n)))).toEqual([
      "Chưa chọn ai",
      "Đã chọn 3 người",
    ])
    expect(read(pickAll(12))).toBe("Chọn cả 12 người")
    expect(read(submit(1))).toBe("Thêm 1 người")
    expect(read(more(9))).toBe("và 9 người khác")
  })

  it("says how somebody new gets in", () => {
    const { howTo } = people.newcomer
    const link = "Người mới vào câu lạc bộ bằng link mời."
    expect(howTo({ hasLink: true, ask: [] })).toBe(link)
    expect(howTo({ hasLink: true, ask: ["An", "Bình"] })).toBe(
      `${link} Nhờ An hoặc Bình gửi link.`
    )
    expect(howTo({ hasLink: false, ask: ["An"] })).toBe(
      `${link} Hiện chưa có link nào dùng được, nhờ An tạo link.`
    )
    expect(howTo({ hasLink: false, ask: [] })).toBe(
      `${link} Hiện chưa có link nào dùng được.`
    )
  })

  it("asks before the last show admin loses the role", () => {
    const { question, questionWhy } = people.role
    expect(question({ name: "Linh" })).toBe("Gỡ quyền phụ trách của Linh?")
    expect(questionWhy).toBe(
      "Chương trình này sẽ không còn người phụ trách. Quản trị viên câu lạc bộ vẫn sửa được."
    )
  })

  it("looks back once the show is over", () => {
    const past = (isMe: boolean, songs: number) =>
      read(people.past({ isMe, songs }))
    expect(past(true, 0)).toBe("Bạn không có bài nào.")
    expect(past(false, 0)).toBe("Không có bài nào.")
    expect(past(true, 3)).toBe("Bạn đã diễn 3 bài.")
    expect(past(false, 3)).toBe("Đã diễn 3 bài.")
  })

  it("says what a removal leaves behind", () => {
    const { place, placeWhy, toFill } = people.remove
    const { container } = render(
      <p>
        {place({ part: "Hát chính", song: "Tình Cờ", quiet: (word) => word })}
      </p>
    )
    expect(container).toHaveTextContent("Hát chính bài Tình Cờ")
    expect(placeWhy({ staying: [], isIdea: true })).toBe("Bài đề xuất")
    expect(placeWhy({ staying: ["An", "Duy"], isIdea: false })).toBe(
      "Vẫn còn An và Duy"
    )
    expect(placeWhy({ staying: ["An"], isIdea: true })).toBe(
      "Bài đề xuất, vẫn còn An"
    )
    expect([2, 1, 0].map((n) => read(toFill(n)))).toEqual([
      "2 vị trí cần người thay",
      "1 vị trí cần người thay",
      "Vị trí nào cũng có người",
    ])
  })

  it.each([
    [0, 0, "Bạn không có bài hay buổi tập nào sắp tới."],
    [0, 1, "Bạn sẽ rút khỏi 1 buổi tập sắp tới."],
    [1, 0, "Bạn rời đi thì cần người nhận thay Vocals bài “Song 1”."],
    [
      6,
      2,
      "Bạn rời đi thì cần người nhận thay Vocals bài “Song 1”, Vocals bài “Song 2”, Vocals bài “Song 3”, Vocals bài “Song 4” và 2 vị trí khác. Bạn cũng rút khỏi 2 buổi tập sắp tới.",
    ],
  ])("leaving %i parts and %i rehearsals", (songs, rehearsals, text) => {
    expect(read(people.leave.why({ parts: parts(songs), rehearsals }))).toBe(
      text
    )
  })
})
