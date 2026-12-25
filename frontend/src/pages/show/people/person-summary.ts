import type { RehearsalDto } from "@/contracts/api"
import { FREE_DAYS_AHEAD } from "@/contracts/constants"
import { DAY, zonedParts, type Interval } from "@/contracts/logic"
import { byDay } from "@/lib/free-time"
import type { FreeHours } from "@/texts/en/show/people"
import type { TextsOf } from "@/texts/packs"

/** How one person is doing in a show, from what everybody has said themselves. Facts to plan with, never a grade. */

export interface PersonRehearsal {
  rehearsal: RehearsalDto
  /** Missing: no answer yet. */
  answer?: RehearsalDto["replies"][number]
}

/** The rehearsals still ahead that somebody is called to, with their answers. */
export function rehearsalsOf(
  memberId: string,
  rehearsals: RehearsalDto[],
  now: number
): PersonRehearsal[] {
  return rehearsals
    .filter(
      (r) => Date.parse(r.endsAt) > now && r.calledMemberIds.includes(memberId)
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((rehearsal) => ({
      rehearsal,
      answer: rehearsal.replies.find((r) => r.memberId === memberId),
    }))
}

export interface FreeDay {
  ymd: string
  times: Interval[]
}

/** The days of the next two weeks with free time, by the same rule as the club's overview. */
export function freeDays(
  slots: Interval[],
  now: number,
  timeZone: string
): FreeDay[] {
  const days = new Map<string, Interval[]>()
  for (const slot of byDay(slots, timeZone).sort((a, b) => a.start - b.start)) {
    if (slot.end <= now || slot.start >= now + FREE_DAYS_AHEAD * DAY) continue
    const { ymd } = zonedParts(slot.start, timeZone)
    days.set(ymd, [...(days.get(ymd) ?? []), slot])
  }
  return [...days].map(([ymd, times]) => ({ ymd, times }))
}

/** From when to when a day counts as whole. */
const DAY_BEGINS = "08:00"
const DAY_ENDS = "23:00"

/** When somebody is free on one day, as people would say it: until the evening has no end. */
export const hoursOf = ({ times }: FreeDay, timeZone: string): FreeHours[] =>
  times.map(({ start, end }) => {
    const from = zonedParts(start, timeZone)
    const to = zonedParts(end, timeZone)
    const isLate = to.ymd !== from.ymd || to.hm >= DAY_ENDS
    if (isLate && from.hm <= DAY_BEGINS) return "all-day"
    return { from: from.hm, to: isLate ? null : to.hm }
  })

/** In one breath: "On 4 songs. Hasn't answered for 1 rehearsal. Free on 3 days in the next two weeks." */
export function personSummary(
  { people }: TextsOf<"show">,
  {
    isMe,
    songs,
    rehearsals,
    freeDays: free,
    isOver = false,
  }: {
    isMe: boolean
    /** In the lineup. Like the others null while not known, or not for the reader to see: then it is left out. */
    songs: number | null
    rehearsals: PersonRehearsal[] | null
    freeDays: number | null
    /** The show has been played. */
    isOver?: boolean
  }
): string {
  if (isOver) return songs === null ? "" : people.past({ isMe, songs })
  const count = (kind: "yes" | "late" | "no" | undefined) =>
    rehearsals?.filter(({ answer }) => answer?.reply === kind).length ?? 0
  const unanswered = count(undefined)
  const cannot = count("no")
  return people.summary({
    isMe,
    songs,
    unanswered,
    cannot,
    coming: unanswered + cannot === 0 ? count("yes") + count("late") : 0,
    freeDays: free,
  })
}
