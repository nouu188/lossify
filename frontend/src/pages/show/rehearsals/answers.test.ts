import { describe, expect, it } from "vitest"

import type { RehearsalReply } from "@/contracts/api"
import {
  answerSummary,
  groupAnswers,
  toRemind,
} from "@/pages/show/rehearsals/answers"
import { en } from "@/test/setup-texts"

const TAM = { memberId: "tam", name: "Tam Lê" }
const reply = (
  memberId: string,
  answer: RehearsalReply,
  note = "",
  setBy: typeof TAM | null = null
) => ({ memberId, reply: answer, note, setBy })

describe("groupAnswers", () => {
  it("puts everyone called in one group, with their notes and who wrote them down", () => {
    const groups = groupAnswers({
      calledMemberIds: ["an", "lan", "duy", "ngan"],
      replies: [
        reply("lan", "late", "Class ends 19:00"),
        reply("an", "yes"),
        reply("ngan", "no", "", TAM),
      ],
    })
    expect(groups).toEqual({
      yes: [{ memberId: "an", note: "", setBy: null }],
      late: [{ memberId: "lan", note: "Class ends 19:00", setBy: null }],
      no: [{ memberId: "ngan", note: "", setBy: TAM }],
      none: [{ memberId: "duy", note: "", setBy: null }],
    })
  })

  it("ignores answers of people who are no longer called", () => {
    const groups = groupAnswers({
      calledMemberIds: ["an"],
      replies: [reply("lan", "yes")],
    })
    expect(groups.yes).toEqual([])
    expect(groups.none).toEqual([{ memberId: "an", note: "", setBy: null }])
  })
})

describe("answerSummary", () => {
  const summary = (
    calledMemberIds: string[],
    replies: ReturnType<typeof reply>[],
    isOver = false
  ) =>
    answerSummary(
      en.core,
      groupAnswers({ calledMemberIds, replies }),
      isOver
    ).replaceAll("\u00a0", " ")

  it("counts only the answers that exist", () => {
    expect(
      summary(
        ["a", "b", "c", "d"],
        [reply("a", "yes"), reply("b", "late"), reply("c", "no")]
      )
    ).toBe("1 coming, 1 late, 1 can't come, 1 no answer")
    expect(summary(["a", "b"], [reply("a", "yes")])).toBe(
      "1 coming, 1 no answer"
    )
  })

  it("waits for nobody once the rehearsal is over", () => {
    expect(summary(["a", "b"], [], true)).toBe("2 people, nobody answered")
    expect(summary(["a", "b"], [reply("a", "yes")], true)).toBe(
      "1 coming, 1 no answer"
    )
    expect(summary([], [], true)).toBe("Nobody needed")
  })

  it("has short words for all or nobody", () => {
    expect(summary(["a", "b"], [])).toBe("2 people, no answers yet")
    expect(summary(["a", "b"], [reply("a", "yes"), reply("b", "yes")])).toBe(
      "Both are coming"
    )
    expect(summary([], [])).toBe("Nobody needed yet")
  })
})

it("does not remind somebody of their own answer", () => {
  const r = {
    calledMemberIds: ["an", "lan", "duy"],
    replies: [reply("lan", "no")],
  }
  expect(toRemind(r, "an")).toEqual(["duy"])
  expect(toRemind(r, null)).toEqual(["an", "duy"])
})
