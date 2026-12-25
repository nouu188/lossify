import { describe, expect, it } from "vitest"

import { DAY } from "@/contracts/logic"
import type { Booking } from "@/pages/show/rehearsals/bookings"
import { attendance } from "@/pages/show/rehearsals/planner/attendance"

const at = (hm: string) => Date.parse(`2026-12-25T${hm}:00Z`)
const span = { start: at("12:00"), end: at("14:00") }
const other: Booking = {
  id: "other",
  spaceId: "",
  start: at("13:00"),
  end: at("15:00"),
  location: "",
  calledMemberIds: ["an"],
}

const judge = (input: Partial<Parameters<typeof attendance>[0]>) =>
  attendance({
    span,
    windows: new Map([["an", span]]),
    slotsByMember: new Map(),
    others: [],
    replies: [],
    now: at("01:00"),
    timeZone: "Asia/Ho_Chi_Minh",
    ...input,
  })[0]

describe("attendance", () => {
  it("is sure about people whose free time covers the whole block", () => {
    const slotsByMember = new Map([
      ["an", [{ start: at("11:00"), end: at("15:00") }]],
    ])
    expect(judge({ slotsByMember })).toMatchObject({
      likelihood: "can",
      reason: "free",
    })
  })

  it("accepts people who are only free for their own songs", () => {
    const slotsByMember = new Map([
      ["an", [{ start: at("11:00"), end: at("13:00") }]],
    ])
    const early = new Map([["an", { start: at("12:00"), end: at("12:40") }]])
    expect(judge({ slotsByMember, windows: early })).toMatchObject({
      likelihood: "can",
      reason: "free-for-part",
    })
    expect(judge({ slotsByMember })).toMatchObject({
      likelihood: "other-times",
      reason: "other-times",
    })
  })

  it("says what they have marked instead on that day", () => {
    const late = [{ start: at("13:00"), end: at("15:00") }]
    expect(judge({ slotsByMember: new Map([["an", late]]) }).marked).toEqual({
      kind: "from",
      at: at("13:00"),
    })
  })

  it("does not call someone busy who has marked nothing in that week", () => {
    const nextWeek = [
      { start: at("12:00") + 5 * DAY, end: at("14:00") + 5 * DAY },
    ]
    expect(judge({}).reason).toBe("nothing")
    expect(judge({ slotsByMember: new Map([["an", nextWeek]]) })).toMatchObject(
      { likelihood: "unsure", reason: "not-that-week" }
    )
  })

  it("does not ask somebody again who has marked another day of that week", () => {
    // It is over, and still an answer about this week.
    const tuesday = [
      { start: at("07:00") - 3 * DAY, end: at("10:00") - 3 * DAY },
    ]
    expect(judge({ slotsByMember: new Map([["an", tuesday]]) })).toMatchObject({
      likelihood: "other-times",
      marked: { kind: "none" },
    })
  })

  it("names the other rehearsal only when it overlaps their own part", () => {
    expect(judge({ others: [other] })).toMatchObject({
      likelihood: "cannot",
      reason: "elsewhere",
      clash: other,
    })
    const early = new Map([["an", { start: at("12:00"), end: at("13:00") }]])
    expect(judge({ others: [other], windows: early }).reason).toBe("nothing")
  })

  it("believes an answer over free time and other rehearsals", () => {
    const slotsByMember = new Map([
      ["an", [{ start: at("11:00"), end: at("15:00") }]],
    ])
    const no = [{ memberId: "an", reply: "no" as const, note: "", setBy: null }]
    const yes = [
      { memberId: "an", reply: "yes" as const, note: "", setBy: null },
    ]
    expect(judge({ slotsByMember, replies: no })).toMatchObject({
      likelihood: "cannot",
      reason: "said-no",
    })
    expect(judge({ others: [other], replies: yes })).toMatchObject({
      likelihood: "can",
      reason: "said-yes",
    })
  })
})
