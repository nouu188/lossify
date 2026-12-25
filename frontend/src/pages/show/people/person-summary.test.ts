import { describe, expect, it } from "vitest"

import type { RehearsalDto, RehearsalReply } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import {
  freeDays,
  hoursOf,
  personSummary,
  rehearsalsOf,
} from "@/pages/show/people/person-summary"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const ZONE = "Asia/Ho_Chi_Minh"
/** Wed 23 Dec 2026, 09:00 in the club. */
const NOW = Date.parse("2026-12-23T02:00:00.000Z")
const local = (text: string) => Date.parse(`${text}:00+07:00`)
const slot = (start: string, end: string) => ({
  start: local(start),
  end: local(end),
})
const rehearsal = (
  id: string,
  startsIn: number,
  called: string[],
  replies: [string, RehearsalReply][] = []
) =>
  ({
    id,
    startsAt: new Date(NOW + startsIn).toISOString(),
    endsAt: new Date(NOW + startsIn + 2 * HOUR).toISOString(),
    calledMemberIds: called,
    replies: replies.map(([memberId, reply]) => ({
      memberId,
      reply,
      note: "",
      setBy: null,
    })),
  }) as unknown as RehearsalDto

describe("rehearsalsOf", () => {
  it("has the ones still ahead or on now that call the person, soonest first", () => {
    const list = rehearsalsOf(
      "linh",
      [
        rehearsal("late", 3 * DAY, ["linh"]),
        rehearsal("over", -3 * HOUR, ["linh"]),
        rehearsal("other", DAY, ["an"]),
        rehearsal("on", -HOUR, ["linh"], [["linh", "yes"]]),
      ],
      NOW
    )
    expect(list.map((r) => [r.rehearsal.id, r.answer?.reply])).toEqual([
      ["on", "yes"],
      ["late", undefined],
    ])
  })
})

describe("free days", () => {
  it("are all days of a time that goes on over several", () => {
    const days = freeDays(
      [slot("2026-12-22T08:00", "2026-12-26T00:00")],
      NOW,
      ZONE
    )
    expect(days.map((day) => [day.ymd, ...hoursOf(day, ZONE)])).toEqual([
      ["2026-12-23", "all-day"],
      ["2026-12-24", "all-day"],
      ["2026-12-25", "all-day"],
    ])
  })
  const { times } = en.show.people.freeTime
  const text = (...slots: ReturnType<typeof slot>[]) =>
    freeDays(slots, NOW, ZONE).map((day) => times(hoursOf(day, ZONE)))

  it("covers the next two weeks and joins the times of one day", () => {
    const days = freeDays(
      [
        slot("2026-12-27T18:00", "2026-12-27T21:00"),
        slot("2026-12-22T18:00", "2026-12-22T21:00"),
        slot("2026-12-27T08:00", "2026-12-27T12:00"),
        slot("2027-01-07T18:00", "2027-01-07T21:00"),
      ],
      NOW,
      ZONE
    )
    expect(days.map((d) => d.ymd)).toEqual(["2026-12-27"])
    expect(times(hoursOf(days[0], ZONE))).toBe("08:00–12:00 and 18:00–21:00")
  })

  it("says it the way people would", () => {
    expect(text(slot("2026-12-26T08:00", "2026-12-26T23:00"))).toEqual([
      "all day",
    ])
    expect(text(slot("2026-12-24T18:00", "2026-12-25T00:00"))).toEqual([
      "from 18:00",
    ])
    expect(text(slot("2026-12-24T07:00", "2026-12-24T12:00"))).toEqual([
      "07:00–12:00",
    ])
  })
})

describe("personSummary", () => {
  const answers = (...replies: (RehearsalReply | undefined)[]) =>
    replies.map((reply, i) => ({
      rehearsal: rehearsal(`r${i}`, DAY, []),
      answer: reply && { memberId: "linh", reply, note: "", setBy: null },
    }))
  const about = (
    more: Partial<Parameters<typeof personSummary>[1]> = {},
    { core, show } = en
  ) =>
    personSummary(
      { ...core, ...show },
      {
        isMe: false,
        songs: 4,
        rehearsals: answers("yes", undefined),
        freeDays: 3,
        ...more,
      }
    )

  it("says what is open, and what comes with it", () => {
    expect(about()).toBe(
      "Has 4 songs. Hasn't said if they're coming to 1 rehearsal. Free on 3 days in the next two weeks."
    )
    expect(
      about({ rehearsals: answers("no", "no", undefined), freeDays: 0 })
    ).toBe(
      "Has 4 songs. Hasn't said if they're coming to 1 rehearsal. Can't come to 2 rehearsals. Hasn't marked free time for the next two weeks."
    )
  })

  it("says that somebody is coming only when nothing else is to say", () => {
    expect(about({ rehearsals: answers("yes", "late") })).toContain(
      "Coming to 2 rehearsals."
    )
    expect(about({ rehearsals: answers("yes", "no") })).not.toContain("Coming")
  })

  it("leaves out what is not known or not for the reader", () => {
    expect(about({ rehearsals: null, freeDays: null, songs: 1 })).toBe(
      "Has 1 song."
    )
    expect(about({ songs: 0, rehearsals: [], freeDays: null })).toBe(
      "Doesn't have a song yet."
    )
  })

  it("remembers only the songs once the show is over", () => {
    expect(about({ isOver: true, freeDays: 0 })).toBe("Performed 4 songs.")
    expect(about({ isOver: true, isMe: true, songs: 0 })).toBe(
      "You had no songs."
    )
  })

  it("talks to the reader about themselves", () => {
    expect(about({ isMe: true, freeDays: 0 })).toBe(
      "You have 4 songs. You haven't said if you're coming to 1 rehearsal. You haven't marked free time for the next two weeks."
    )
  })

  it("says the same in Vietnamese", () => {
    const viet = (more: Parameters<typeof about>[0]) =>
      about(more, vi).replaceAll("\u00a0", " ")
    expect(viet({})).toBe(
      "Có 4 bài. Chưa trả lời 1 buổi tập. Rảnh 3 ngày trong 2 tuần tới."
    )
    expect(viet({ isMe: true, songs: 0, freeDays: 0 })).toBe(
      "Bạn chưa có bài nào. Chưa trả lời 1 buổi tập. Chưa điền giờ rảnh cho 2 tuần tới."
    )
    expect(viet({ rehearsals: answers("no"), freeDays: 14 })).toBe(
      "Có 4 bài. Không đến được 1 buổi tập. Rảnh cả 2 tuần tới."
    )
    expect(
      viet({ songs: null, rehearsals: answers("yes"), freeDays: null })
    ).toBe("Đến được buổi tập sắp tới.")
    expect(viet({ rehearsals: answers("yes", "late"), freeDays: null })).toBe(
      "Có 4 bài. Đến được cả 2 buổi tập."
    )
    expect(viet({ isOver: true })).toBe("Đã diễn 4 bài.")
    expect(viet({ isOver: true, isMe: true, songs: 0 })).toBe(
      "Bạn không có bài nào."
    )
  })
})
