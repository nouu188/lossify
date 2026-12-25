import { cleanup, render } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"
import type { Day } from "@/texts/day"

afterEach(cleanup)

const said = (words: ReactNode) => {
  const { container, unmount } = render(<p>{words}</p>)
  const text = container.textContent.replaceAll("\u00a0", " ")
  unmount()
  return text
}
const friday: Day = { weekday: 5, day: 25, month: 12, year: 2026 }
const same = (words: string) => words

it("promises an AI only where there is one", () => {
  const { ask } = vi.core.frame
  expect([true, false, undefined].map(ask)).toEqual([
    "Hỏi AI",
    "Hỏi nhanh",
    "Hỏi",
  ])
  expect([true, false, undefined].map(en.core.frame.ask)).toEqual([
    "Ask",
    "Ask",
    "Ask",
  ])
})

describe("the chat", () => {
  const { chat, answer, suggestion } = vi.ai.assistant

  it("asks about the show on the page, when there is one", () => {
    expect(chat.start({ show: undefined })).toBe("Bạn muốn biết gì?")
    expect(chat.start({ show: "Đêm nhạc" })).toBe(
      "Bạn muốn biết gì về Đêm nhạc?"
    )
  })

  it.each([
    [null, "", ""],
    [0, " No messages left today.", " Hôm nay bạn đã hết lượt dùng."],
    [1, " 1 message left today.", " Hôm nay bạn còn gửi được 1 tin nhắn."],
    [5, " 5 messages left today.", " Hôm nay bạn còn gửi được 5 tin nhắn."],
  ])("says how many messages are left: %s", (left, english, vietnamese) => {
    expect(en.ai.assistant.chat.hint({ left })).toBe(
      `Don't include health, ID or bank details.${english}`
    )
    expect(said(chat.hint({ left }))).toBe(
      `Đừng nhập thông tin về sức khỏe, giấy tờ tùy thân hay ngân hàng.${vietnamese}`
    )
  })

  it("says what the answer was read from", () => {
    expect(answer.doing("get_show")).toBe("Đang xem chương trình")
    expect(answer.doing("propose_key")).toBe("Đang chuẩn bị gợi ý đổi tông")
    expect(en.ai.assistant.answer.doing("propose_key")).toBe(
      "Preparing a new key"
    )
    expect(answer.lookedAt(["get_my_schedule"])).toBe(
      "Đã xem bài và lịch tập của bạn"
    )
    expect(answer.lookedAt(["get_show", "get_my_schedule", "find_times"])).toBe(
      "Đã xem chương trình, bài và lịch tập của bạn, giờ rảnh"
    )
  })

  it("reads a change out as one sentence, also when there was nothing before", () => {
    const change = (texts: typeof suggestion, before: string) =>
      said(
        texts.change({
          before,
          after: "D",
          faint: same,
          spoken: same,
          arrow: (words) => ` ${words} `,
        })
      )
    expect(change(suggestion, "C")).toBe("từ C sang D")
    expect(change(suggestion, "")).toBe("trước đó chưa có nay là D")
    expect(change(en.ai.assistant.suggestion, "C")).toBe("from C to D")
    expect(change(en.ai.assistant.suggestion, "")).toBe("from nothing to D")
  })
})

describe("the ready answers", () => {
  const { questions, quick } = vi.ai.assistant

  it("say when and where the next rehearsal is", () => {
    const next = (place: string) =>
      said(
        quick.rehearsal({
          when: { day: friday, time: "19:00–21:00" },
          place,
          show: "Đêm nhạc",
          bold: same,
        })
      )
    expect(next("Phòng CLB")).toBe(
      "Thứ Sáu 25/12, 19:00–21:00, Phòng CLB. Buổi tập Đêm nhạc."
    )
    expect(next("")).toBe("Thứ Sáu 25/12, 19:00–21:00. Buổi tập Đêm nhạc.")
    expect(said(quick.neededOn({ day: friday }))).toBe("Buổi T6 25/12")
  })

  it("are about one show", () => {
    expect(questions.missingIn({ show: "Đêm nhạc" })).toBe(
      "Đêm nhạc còn thiếu gì?"
    )
    expect(quick.nothingMissing({ show: "Đêm nhạc" })).toBe(
      "Không còn việc gì cần làm cho các bài của Đêm nhạc."
    )
  })
})

/** Privacy: neither language may promise more, or say less. */
describe("how the assistant uses data", () => {
  const languages = [
    [en.ai, "en"],
    [vi.ai, "vi"],
  ] as const

  it("has the same points in both languages", () => {
    const shape = ({ about, consent }: typeof en.ai) => [
      about.does.list.length,
      about.doesNot.list.length,
      about.sent.list.length,
      about.kept.list.length,
      consent.body("CLB").length,
    ]
    expect(shape(vi.ai)).toEqual(shape(en.ai))
  })

  it.each(languages)("names who gets it, and all the times: %#", (texts) => {
    const { about, consent, assistant } = texts
    const sent = about.sent.to({ model: null }) + about.sent.kept
    expect(sent).toMatch(/Anthropic/)
    expect(sent).toMatch(/30/)
    expect(about.kept.list[0]).toMatch(/30/)
    expect(about.kept.list[1]).toMatch(/180.*35/)
    expect(consent.body("CLB").join(" ")).toMatch(/Anthropic.*30.*30.*CLB/)
    expect(assistant.deleteChats.why).toMatch(/Anthropic.*30/)
  })

  it("names the model and the club only when they are known", () => {
    const { sent, choices } = vi.ai.about
    expect(sent.to({ model: "Claude X" })).toContain(
      "một công ty ở Mỹ, để mô hình Claude X xử lý. Tùy câu hỏi"
    )
    expect(sent.to({ model: undefined })).toContain(
      "một công ty ở Mỹ. Tùy câu hỏi"
    )
    expect(choices.text({ club: "CLB Guitar" })).toMatch(
      /hỏi quản trị viên của CLB Guitar\.$/
    )
    expect(choices.text({ club: undefined })).toMatch(
      /hỏi quản trị viên câu lạc bộ\.$/
    )
  })
})
