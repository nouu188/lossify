import type { RehearsalDto } from "@/contracts/api"
import { withWaiting as withAnswers } from "@/app/api/poll-answers"

/** One person's answer to one rehearsal. null: they have not answered. */
export type Reply = RehearsalDto["replies"][number] | null

interface Line {
  reply: Reply
  /** The reader's own answer: with it goes whether they can suggest another time. */
  isOwn: boolean
}

/** An answer that is on its way, or that the server has confirmed. */
interface Kept extends Line {
  saved?: { at: number; canSuggestTime: boolean }
}

/**
 * The last answer that was given here, by rehearsal and person. Every list goes through here, so none that was asked
 * for before the server had the answer takes the tap back, however late it arrives.
 */
const kept = new Map<string, Kept>()
const keyOf = (rehearsalId: string, memberId: string) =>
  `${rehearsalId} ${memberId}`

export const replyIn = (r: RehearsalDto | undefined, memberId: string): Reply =>
  r?.replies.find((x) => x.memberId === memberId) ?? null

export function withReply(
  r: RehearsalDto,
  memberId: string,
  { reply, isOwn, saved }: Kept
): RehearsalDto {
  const others = r.replies.filter((x) => x.memberId !== memberId)
  return {
    ...r,
    replies: reply ? [...others, reply] : others,
    // As the server will say, so that its button is there with the answer and moves nothing later. Only where others have
    // suggested as many times as there can be the server knows better.
    canSuggestTime: !isOwn
      ? r.canSuggestTime
      : saved
        ? saved.canSuggestTime
        : r.again === null &&
          (reply?.reply === "late" || reply?.reply === "no") &&
          Date.parse(r.startsAt) > Date.now(),
  }
}

/** What to show for a rehearsal that the server sent. `askedAt`: when it was asked for (base-api.ts). */
export const withWaitingReplies = (
  r: RehearsalDto,
  askedAt = performance.now()
): RehearsalDto =>
  r.calledMemberIds.reduce(
    (shown, memberId) => {
      const line = kept.get(keyOf(r.id, memberId))
      const isNewer = line && (!line.saved || askedAt < line.saved.at)
      return isNewer ? withReply(shown, memberId, line) : shown
    },
    { ...r, again: r.again && withAnswers(r.again) }
  )

/**
 * Notes an answer that is about to be sent. `end` takes what the server says to it, null when it refused, and answers
 * whether this was the last word about it.
 */
export function waitFor(rehearsalId: string, memberId: string, line: Line) {
  const key = keyOf(rehearsalId, memberId)
  kept.set(key, line)
  return {
    end: (result: RehearsalDto | null): boolean => {
      if (kept.get(key) !== line) return false
      if (result)
        kept.set(key, {
          reply: replyIn(result, memberId),
          isOwn: line.isOwn,
          saved: {
            at: performance.now(),
            canSuggestTime: result.canSuggestTime,
          },
        })
      else kept.delete(key)
      return true
    },
  }
}
