import type { RehearsalDto, RehearsalReply } from "@/contracts/api"
import { MINUTE } from "@/contracts/logic"
import { writerName } from "@/lib/names"
import type { Texts } from "@/texts"

export type AnswerKind = RehearsalReply | "none"

export interface Answer {
  memberId: string
  note: string
  /** The show admin who wrote it down for them. */
  setBy: RehearsalDto["replies"][number]["setBy"]
}

export type Answers = Record<AnswerKind, Answer[]>

/** Under a name: their own words in quotes, or the time that somebody else wrote down, and who that was. */
export function answerDetail(
  t: Texts,
  { note, setBy }: Pick<Answer, "note" | "setBy">,
  meId: string | null
): string {
  if (!setBy) return note && `“${note}”`
  const isMe = setBy.memberId !== null && setBy.memberId === meId
  const by = isMe ? null : writerName(t, setBy)
  return t.shared.answers.told({ time: note, by })
}

/** They wrote more than a time. */
export const saysWhy = ({ note, setBy }: Pick<Answer, "note" | "setBy">) =>
  note !== "" && !setBy && !/^\d\d:\d\d$/.test(note)

/** Times somebody who is late can still come at, every five minutes from now or from the start. */
export function arrivalTimes(
  r: Pick<RehearsalDto, "startsAt" | "endsAt">,
  now: number
): string[] {
  const step = 5 * MINUTE
  const from = Math.max(Date.parse(r.startsAt), now)
  const times: string[] = []
  for (
    let time = Math.floor(from / step + 1) * step;
    time < Date.parse(r.endsAt);
    time += step
  )
    times.push(new Date(time).toISOString())
  return times
}

/** Everyone called, by what they said. An answer of somebody no longer called does not count. */
export function groupAnswers(
  r: Pick<RehearsalDto, "calledMemberIds" | "replies">
): Answers {
  const groups: Answers = { yes: [], late: [], no: [], none: [] }
  for (const memberId of r.calledMemberIds) {
    const reply = r.replies.find((x) => x.memberId === memberId)
    groups[reply?.reply ?? "none"].push({
      memberId,
      note: reply?.note ?? "",
      setBy: reply?.setBy ?? null,
    })
  }
  return groups
}

/** "6 coming, 1 late, 1 can't come, 2 no answer". */
export const answerSummary = (
  t: Texts,
  answers: Answers,
  isOver = false
): string =>
  t.shared.answers.counts({
    yes: answers.yes.length,
    late: answers.late.length,
    no: answers.no.length,
    none: answers.none.length,
    isOver,
  })

/** The people a reminder is for: nobody writes one to themselves. */
export const toRemind = (
  r: Pick<RehearsalDto, "calledMemberIds" | "replies">,
  meId: string | null
): string[] =>
  groupAnswers(r)
    .none.map((answer) => answer.memberId)
    .filter((id) => id !== meId)
