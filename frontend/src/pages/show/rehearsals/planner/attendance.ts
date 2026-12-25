import type { RehearsalDto } from "@/contracts/api"
import { coversRange, overlaps, type Interval } from "@/contracts/logic"
import { freeTimeSaid, type FreeTimeSaid } from "@/lib/free-time"
import type { Booking } from "@/pages/show/rehearsals/bookings"
import {
  otherTimes,
  type OtherTimes,
} from "@/pages/show/rehearsals/planner/hour-counts"

/** Why we think someone can or cannot come. Their own answer always wins over their free time. */
export type Reason =
  | "said-no"
  | "elsewhere"
  | FreeTimeSaid
  | "said-yes"
  | "said-late"
  | "free-for-part"
  | "free"

export type Likelihood = "cannot" | "other-times" | "unsure" | "can"

export interface Attendee {
  memberId: string
  /** Roughly when this person is needed. */
  window: Interval
  likelihood: Likelihood
  reason: Reason
  /** The other rehearsal, when `reason` is "elsewhere". */
  clash?: Booking
  /** What they have marked on that day, when `reason` is "other-times". */
  marked?: OtherTimes
}

const LIKELIHOOD: Record<Reason, Likelihood> = {
  "said-no": "cannot",
  elsewhere: "cannot",
  // Not a "can't": they have marked when they like to come, and nobody has asked them about this time.
  "other-times": "other-times",
  "not-that-week": "unsure",
  nothing: "unsure",
  "said-yes": "can",
  "said-late": "can",
  "free-for-part": "can",
  free: "can",
}
const SAID = { yes: "said-yes", late: "said-late", no: "said-no" } as const

/** Who can make a block, judged on the part of it each person is needed for. */
export function attendance({
  span,
  windows,
  slotsByMember,
  others,
  replies,
  now,
  timeZone,
}: {
  span: Interval
  windows: Map<string, Interval>
  /** From Monday of this week on. */
  slotsByMember: Map<string, Interval[]>
  /** Every other rehearsal in the club. */
  others: Booking[]
  /** Answers that still count after saving. */
  replies: RehearsalDto["replies"]
  now: number
  timeZone: string
}): Attendee[] {
  return [...windows].map(([memberId, window]) => {
    const said = replies.find((r) => r.memberId === memberId)
    const clash = others.find(
      (b) => b.calledMemberIds.includes(memberId) && overlaps(b, window)
    )
    const slots = slotsByMember.get(memberId) ?? []

    let reason: Reason
    if (said) reason = SAID[said.reply]
    else if (clash) reason = "elsewhere"
    else if (coversRange(slots, span.start, span.end)) reason = "free"
    else if (coversRange(slots, window.start, window.end))
      reason = "free-for-part"
    else reason = freeTimeSaid(slots, span.start, now, timeZone)

    return {
      memberId,
      window,
      reason,
      likelihood: LIKELIHOOD[reason],
      ...(reason === "elsewhere" && { clash }),
      ...(reason === "other-times" && {
        marked: otherTimes(slots, window, timeZone),
      }),
    }
  })
}
