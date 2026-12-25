import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const { show, ideas, song, songForm } = vi.show
afterEach(cleanup)

const plain = (text: string | null) => (text ?? "").replaceAll("\u00a0", " ")
/** `gone`: what the other sense gets. */
function without(text: ReactNode, gone: string) {
  const page = render(text).container.cloneNode(true) as HTMLElement
  page.querySelectorAll(gone).forEach((part) => part.remove())
  return plain(page.textContent)
}
const seen = (text: ReactNode) => without(text, ".sr-only")
const heard = (text: ReactNode) => without(text, "[aria-hidden]")
const same = (words: ReactNode) => words

describe("the show, in Vietnamese", () => {
  it("says how long it is until the show", () => {
    expect([0, 1, 21].map((days) => plain(show.onStage(days)))).toEqual([
      "Hôm nay diễn",
      "Ngày mai diễn",
      "21 ngày nữa diễn",
    ])
  })

  it("lists what somebody got to do", () => {
    expect(
      show.newParts([
        { title: "Quá Lâu", parts: ["Trống", "Hát bè"] },
        { title: "Tình Cờ", parts: ["Bass"] },
      ])
    ).toBe("Trống và Hát bè bài Quá Lâu; Bass bài Tình Cờ")
  })
})

describe("the ideas, in Vietnamese", () => {
  it("say who suggested a song, also when that person has left", () => {
    expect(ideas.suggestedBy({ name: "Lý Anh" })).toBe("Lý Anh đề xuất")
    expect(ideas.suggestedBy({ name: null })).toBe("Một thành viên cũ đề xuất")
  })

  it("begin the heart's name with its word, and leave a zero out", () => {
    const like = (likes: number) => plain(ideas.like({ song: "Có Em", likes }))
    expect(like(0)).toBe("Thích Có Em")
    expect(like(1)).toBe("Thích Có Em, 1 người thích")
    expect(like(5)).toBe("Thích Có Em, 5 người thích")
  })

  it("say where a song went", () => {
    const added = (section: string | null) =>
      ideas.added({ song: "Có Em", section })
    expect(added("Phần 1")).toBe("Đã thêm “Có Em” vào “Phần 1”")
    expect(added(null)).toBe("Đã thêm “Có Em” vào Đề xuất")
    expect(ideas.details.submit({ section: "Phần 1" })).toBe("Thêm vào Phần 1")
    expect(ideas.details.submit({ section: null })).toBe("Thêm vào Đề xuất")
  })

  it("recognize a song that is there, with or without an artist", () => {
    const { alreadyHere } = ideas.search
    expect(alreadyHere({ artist: "Vũ." })).toBe("Vũ., đã có trong chương trình")
    expect(alreadyHere({ artist: "" })).toBe("Đã có trong chương trình")
  })

  it("tell whose idea came first, and what to do with another version", () => {
    const duplicate = (inLineup: boolean, name: string | null) =>
      seen(
        ideas.details.duplicate({
          song: "Có Em",
          inLineup,
          name,
          strong: same,
          link: same,
        })
      )
    const other =
      "Mở bài đó, hoặc nếu đây là bản khác thì ghi thêm vào tên, ví dụ “Có Em (acoustic)”."
    expect(duplicate(false, "Lý Anh")).toBe(
      `Lý Anh đã đề xuất Có Em rồi. ${other}`
    )
    expect(duplicate(false, null)).toBe(`Có Em đã có trong Đề xuất. ${other}`)
    expect(duplicate(true, "Lý Anh")).toBe(
      `Có Em đã có trong setlist. ${other}`
    )
  })

  it("say which rehearsals a song is taken out of", () => {
    expect(plain(ideas.returnedFrom({ title: "Có Em", rehearsals: 2 }))).toBe(
      "Đã chuyển “Có Em” về Đề xuất. Bài này bị bỏ khỏi 2 buổi tập."
    )
  })
})

describe("a song, in Vietnamese", () => {
  it("shows its place short, and reads it out in full", () => {
    const place = song.place({ number: 3, songs: 12, section: "Phần 1" })
    expect(seen(place)).toBe("Bài 3/12, Phần 1")
    expect(heard(place)).toBe("Bài 3 trong 12 bài, Phần 1")
  })

  it("counts likes, and says a zero as a sentence", () => {
    expect([0, 1, 9].map((people) => plain(song.likes(people)))).toEqual([
      "Chưa có lượt thích nào.",
      "1 người thích bài này.",
      "9 người thích bài này.",
    ])
  })

  it("measures the way to the recording in cung, as musicians say it", () => {
    const from = (semitones: number) =>
      seen(song.key.recordingIn({ key: "C", semitones, strong: same }))
    expect([1, 2, 3, 4, -5, -6].map(from)).toEqual(
      [
        "cao hơn nửa cung",
        "cao hơn 1 cung",
        "cao hơn 1 cung rưỡi",
        "cao hơn 2 cung",
        "thấp hơn 2 cung rưỡi",
        "thấp hơn 3 cung",
      ].map((steps) => `Bản thu ở tông C. Diễn ${steps}.`)
    )
    expect(seen(song.key.capo({ fret: 3, shape: "G" }))).toBe(
      "Guitar: kẹp capo ngăn 3, chơi thế G."
    )
  })

  it("names a tempo, a time signature or both", () => {
    const { tempo } = song
    const tried = [{ tempo: 96 }, { meter: "6/8" }, { tempo: 96, meter: "6/8" }]
    expect(tried.map((pace) => plain(tempo.use(pace)))).toEqual([
      "Dùng 96 BPM cho chương trình",
      "Dùng nhịp 6/8 cho chương trình",
      "Dùng 96 BPM và nhịp 6/8 cho chương trình",
    ])
    expect(plain(tempo.saved({ song: "Có Em", tempo: 96 }))).toBe(
      "Đã lưu 96 BPM cho “Có Em”"
    )
    expect(seen(tempo.withUnit(96))).toBe("96 BPM")
    expect(heard(tempo.withUnit(96))).toBe("96 nhịp mỗi phút")
  })

  it("says who was faster with another tempo", () => {
    const changed = (
      name: string | null,
      ago: string | null,
      pace: { tempo?: number; meter?: string }
    ) => plain(song.tempo.changedByOther({ name, ago, ...pace }))
    const again = "Chọn lần nữa để dùng tempo của bạn."
    expect(changed("Minh An", null, { tempo: 88, meter: "4/4" })).toBe(
      `Minh An vừa đổi tempo thành 88 BPM và nhịp 4/4. ${again}`
    )
    expect(changed("Minh An", "5 phút trước", { tempo: 88 })).toBe(
      `5 phút trước, Minh An đổi tempo thành 88 BPM. ${again}`
    )
    expect(changed(null, null, {})).toBe(`Có người vừa bỏ tempo. ${again}`)
  })

  it("explains a time signature that is counted in threes", () => {
    expect(song.metronome.threeClicks({ meter: "6/8", beats: 2 })).toBe(
      "Nhịp 6/8 đếm 2 phách, mỗi phách kêu 3 lần. Khi gõ nhịp, mỗi phách gõ 1 lần."
    )
  })
})

/** What a change of who is on a part did. */
describe("who plays what", () => {
  const changed = (
    { cast }: typeof en.show.song,
    added: string[],
    removed: string[] = []
  ) => plain(cast.changed({ song: "Về Ăn Cơm", part: "Bass", added, removed }))

  it("says in English who is on the part, and who is not anymore", () => {
    const text = changed.bind(null, en.show.song)
    expect(text(["Mỹ Ngọc"])).toBe("Added Mỹ Ngọc to Bass in “Về Ăn Cơm”")
    expect(text(["Mỹ Ngọc", "Hà Thu"])).toBe(
      "Added Mỹ Ngọc and Hà Thu to Bass in “Về Ăn Cơm”"
    )
    expect(text(["Mỹ Ngọc"], ["Hà Thu"])).toBe(
      "Mỹ Ngọc takes over Bass in “Về Ăn Cơm” from Hà Thu"
    )
    expect(text([], ["Hà Thu"])).toBe("Removed Hà Thu from Bass in “Về Ăn Cơm”")
    expect(text([])).toBe("Added Bass to “Về Ăn Cơm”")
  })

  it("says the same in Vietnamese", () => {
    const text = changed.bind(null, song)
    expect(text(["Mỹ Ngọc"])).toBe("Mỹ Ngọc nhận Bass bài “Về Ăn Cơm”")
    expect(text(["Mỹ Ngọc", "Hà Thu", "An", "Tú"])).toBe(
      "Mỹ Ngọc, Hà Thu và 2 người khác nhận Bass bài “Về Ăn Cơm”"
    )
    expect(text(["Mỹ Ngọc"], ["Hà Thu"])).toBe(
      "Mỹ Ngọc nhận Bass bài “Về Ăn Cơm” thay Hà Thu"
    )
    expect(text([], ["Hà Thu"])).toBe(
      "Hà Thu không nhận Bass bài “Về Ăn Cơm” nữa"
    )
    expect(text([])).toBe("Đã thêm Bass vào “Về Ăn Cơm”")
  })

  it("names every part that was not saved", () => {
    const failed = (parts: string[]) =>
      song.cast.failed({ parts, song: "Quá Lâu" })
    expect(failed(["Trống"])).toBe(
      "Chưa lưu được phân công Trống bài “Quá Lâu”."
    )
    expect(failed(["Trống", "Bass"])).toBe(
      "Chưa lưu được phân công Trống và Bass bài “Quá Lâu”."
    )
  })

  it("says about a person what they have already", () => {
    const detail = (parts: string[], songs: number) =>
      plain(
        song.cast.detail({
          alsoOn: parts,
          songs,
        })
      )
    expect(detail([], 0)).toBe("Chưa có bài nào")
    expect(detail([], 3)).toBe("3 bài")
    expect(detail(["Bass"], 0)).toBe("Đã nhận Bass, chưa có bài nào")
    expect(detail(["Bass", "Hát bè"], 2)).toBe("Đã nhận Bass và Hát bè, 2 bài")
  })

  it("names the song only where there are several, and whom it is about", () => {
    const { change, choose, whoIsOn } = song.cast
    expect(change({ part: "Trống", song: null })).toBe("Đổi người nhận Trống")
    expect(change({ part: "Trống", song: "Quá Lâu" })).toBe(
      "Đổi người nhận Trống, bài Quá Lâu"
    )
    const place = { part: "Trống", song: "Quá Lâu" }
    expect(choose({ ...place, instead: null })).toBe(
      "Chọn người nhận Trống, bài Quá Lâu"
    )
    expect(choose({ ...place, instead: "An" })).toBe(
      "Chọn người nhận Trống thay An, bài Quá Lâu"
    )
    expect(whoIsOn({ part: "Trống" })).toBe("Ai nhận Trống?")
    expect(whoIsOn({ part: "" })).toBe("Ai nhận vị trí này?")
  })
})

/** Trống is a drum kit and "empty": nothing may read as "leave it empty". */
describe("removing a part, in Vietnamese", () => {
  const { removePart } = vi.show.lineup
  const one = { part: "Trống", songs: ["Quá Lâu"] }
  const three = { part: "Trống", songs: ["Quá Lâu", "Tình Cờ", "Lạc"] }

  it("puts the part before the verb, for one song and for several", () => {
    const place = { part: "Trống", song: "Quá Lâu" }
    expect(vi.show.song.cast.partRemoved(place)).toBe(
      "Trống: đã bỏ khỏi bài “Quá Lâu”"
    )
    expect(plain(removePart.button({ part: "Trống", songs: 3 }))).toBe(
      "Trống: bỏ khỏi 3 bài"
    )
    expect(removePart.button({ part: "Trống", songs: 0 })).toBe(
      "Trống: đóng cột này"
    )
    expect(plain(removePart.question(three))).toBe("Trống: bỏ khỏi 3 bài?")
    expect(removePart.question(one)).toBe("Trống: bỏ khỏi bài “Quá Lâu”?")
    expect(plain(removePart.action(three))).toBe("Bỏ khỏi 3 bài")
    expect(removePart.action(one)).toBe("Bỏ khỏi bài")
    expect(plain(removePart.done(three))).toBe("Trống: đã bỏ khỏi 3 bài")
    expect(plain(removePart.failed(three))).toBe(
      "Trống: chưa bỏ được khỏi 3 bài."
    )
    expect(vi.show.song.cast.partNotRemoved(place)).toBe(
      "Trống: chưa bỏ được khỏi bài “Quá Lâu”."
    )
    expect(removePart.gone(one)).toBe(
      "Trống: trong setlist không còn bài nào có vị trí này."
    )
  })

  it("says what Undo gives back and which songs have nothing else", () => {
    const why = (isTaken: boolean, songs: string[], bare: string[]) =>
      plain(removePart.why({ isTaken, songs, bare }))
    expect(why(false, three.songs, [])).toBe("")
    expect(why(true, three.songs, ["Quá Lâu"])).toBe(
      "Nếu hoàn tác, mọi người trở lại vị trí này. Bài “Quá Lâu” không có vị trí nào khác nên vẫn tính là chưa đủ người."
    )
    expect(why(false, three.songs, ["Quá Lâu", "Lạc"])).toBe(
      "2 bài không có vị trí nào khác nên vẫn tính là chưa đủ người."
    )
  })

  it("names a single song once, in the question", () => {
    expect(removePart.why({ isTaken: false, ...one, bare: one.songs })).toBe(
      "Bài này không có vị trí nào khác nên vẫn tính là chưa đủ người."
    )
    expect(removePart.people(["An", "Tú"])).toBe(
      "Đang nhận vị trí này: An và Tú"
    )
    expect(removePart.people([])).toBe("Chưa có người nhận vị trí này.")
  })
})

/** Trống is a drum kit and "empty": nothing may read as "leave it empty". */
describe("the form of a song, in Vietnamese", () => {
  it("asks before a part goes that somebody is on", () => {
    const { question, remove, peopleOn } = songForm.parts
    expect(question({ part: "Trống", people: ["An", "Tú"] })).toBe(
      "An và Tú đang nhận Trống. Bỏ vị trí này khỏi bài?"
    )
    expect(question({ part: "", people: ["An"] })).toBe(
      "An đang ở vị trí này. Bỏ vị trí này khỏi bài?"
    )
    expect(remove({ part: "Trống", number: 2 })).toBe("Trống: bỏ khỏi bài")
    expect(remove({ part: "", number: 2 })).toBe("Bỏ vị trí 2 khỏi bài")
    expect(peopleOn({ part: "" })).toBe("Người nhận vị trí này")
  })

  it("copies what was typed in lines that can be read alone", () => {
    const { key, part } = songForm.copy
    expect(key({ key: "G", change: null })).toBe("Tông G")
    expect(key({ key: "G", change: "A" })).toBe("Tông G, chuyển sang A")
    expect(part({ part: "Trống", people: [] })).toBe("Trống: chưa có ai")
    expect(part({ part: "Bass", people: ["An", "Tú"] })).toBe("Bass: An, Tú")
  })
})
