import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import type { Wrap } from "@/texts/say"

const { setlist, stage } = vi.show

const spoken: Wrap = (words) => <span className="sr-only">{words}</span>
const shown: Wrap = (words) => <b>{words}</b>
const plain = (text: string) => text.replaceAll("\u00a0", " ")
const [seen, heard] = [".sr-only", "[aria-hidden]"].map(
  (hidden) => (words: ReactNode) => {
    const { container } = render(<p>{words}</p>)
    container.querySelectorAll(hidden).forEach((part) => part.remove())
    return plain(container.textContent)
  }
)

afterEach(cleanup)

describe("the printed setlist", () => {
  it("sums the show up, and says when the numbers are worked out", () => {
    const show = { songs: 10, length: 65, end: "20:35" }
    expect(plain(setlist.sum({ ...show, about: false }))).toBe(
      "10 bài, 1 tiếng 5 phút, kết thúc lúc 20:35"
    )
    expect(plain(setlist.sum({ ...show, about: true }))).toBe(
      "10 bài, khoảng 1 tiếng 5 phút, kết thúc khoảng 20:35"
    )
  })

  it("says how songs without a length are counted", () => {
    expect(plain(setlist.noLength({ songs: 1, each: 4 }))).toBe(
      "1 bài chưa có thời lượng, tạm tính 4 phút."
    )
    expect(plain(setlist.noLength({ songs: 3, each: 4 }))).toBe(
      "3 bài chưa có thời lượng, tạm tính mỗi bài 4 phút."
    )
  })

  it("shows a time under its column and reads a whole sentence", () => {
    const exact = setlist.startsAt({ time: "19:30", about: false, spoken })
    expect(seen(exact)).toBe("19:30")
    expect(heard(exact)).toBe("Bắt đầu lúc 19:30")
    const about = setlist.startsAt({ time: "19:37", about: true, spoken })
    expect(seen(about)).toBe("khoảng 19:37")
    expect(heard(about)).toBe("Bắt đầu khoảng 19:37")
    const length = setlist.lengthOf({ length: "3:52", spoken, unit: shown })
    expect(seen(length)).toBe("dài 3:52")
    expect(heard(length)).toBe("dài 3:52")
  })
})

describe("the stage view", () => {
  it("numbers the song", () => {
    const place = stage.place({ number: 3, songs: 10, big: shown })
    expect(seen(place)).toBe("Bài 3/10")
    expect(heard(place)).toBe("Bài 3 trong 10 bài")
    expect(
      plain(stage.turnedTo({ number: 3, songs: 10, title: "Quá Lâu" }))
    ).toBe("Bài 3 trong 10 bài, Quá Lâu")
  })

  it.each([
    [[], "Bạn"],
    [["Minh An"], "Bạn và Minh An"],
    [["Minh An", "Tam Lê"], "Bạn, Minh An và Tam Lê"],
  ])("says who shares the part: %j", (others, words) => {
    expect(stage.you({ others })).toBe(words)
  })

  it("names the song the reader is on, never how far away it is", () => {
    const next = { songs: 1, number: 4 }
    const later = { songs: 3, number: 6 }
    expect(stage.youAreOn(next)).toBe("Bạn lên ngay sau bài này")
    expect(stage.youAreOn(later)).toBe("Bạn lên ở bài 6")
    expect(stage.yourNext(next)).toBe("Bài tới của bạn")
    expect(stage.yourNext(later)).toBe("Bài tới của bạn: bài 6")
  })
})
