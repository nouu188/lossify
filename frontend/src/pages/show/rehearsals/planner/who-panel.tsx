import type { ReactNode } from "react"

import { CopyButton } from "@/components/shared/copy-button"
import { MemberAvatar } from "@/components/shared/member-avatar"
import type { SpaceMemberDto } from "@/contracts/api"
import type { Interval } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { endHm } from "@/lib/clock"
import { compareNames, memberName } from "@/lib/names"
import type {
  Attendee,
  Likelihood,
} from "@/pages/show/rehearsals/planner/attendance"
import type { OtherTimes } from "@/pages/show/rehearsals/planner/hour-counts"
import { useTexts } from "@/texts"

const GROUPS: Likelihood[] = ["cannot", "other-times", "unsure", "can"]

/** Everyone called, those with a problem first, each with the part of the rehearsal they are needed for. */
export function WhoPanel({
  calledIds,
  attendees,
  span,
  wholeCast,
  memberById,
  showNames,
  reminder,
}: {
  calledIds: string[]
  /** null until a time is chosen, and when their free time is not for the reader or not loaded. */
  attendees: Attendee[] | null
  span: Interval | null
  wholeCast: boolean
  memberById: Map<string, SpaceMemberDto>
  showNames: Map<string, string>
  /** Chat text for people whose free time we do not know. null: there is nobody to ask. */
  reminder: string | null
}) {
  const t = useTexts("show")
  const { who } = t.planner
  const format = useFormat()
  const byName = (a: string, b: string) =>
    compareNames(memberName(t, memberById, a), memberName(t, memberById, b))
  const range = (w: Interval) =>
    format.timeRange(
      new Date(w.start).toISOString(),
      new Date(w.end).toISOString()
    )

  if (calledIds.length === 0)
    return <p className="text-pretty text-muted-foreground">{who.pickSongs}</p>

  if (!attendees || !span)
    return (
      <ul className="grid gap-2">
        {[...calledIds].sort(byName).map((id) => (
          <Person key={id} member={memberById.get(id)} />
        ))}
      </ul>
    )

  const clock = (at: number) => format.time(new Date(at).toISOString())
  const markedInstead = (marked: OtherTimes): string => {
    switch (marked.kind) {
      case "from":
        return who.freeFrom({ time: clock(marked.at) })
      case "until":
        return who.freeUntil({ time: endHm(clock(marked.at)) })
      case "that-day":
        return who.freeThatDay({ times: marked.times.map(range) })
      case "none":
        return who.notThatDay
    }
  }
  const why = (a: Attendee): string | null => {
    switch (a.reason) {
      case "said-no":
        return who.said.no
      case "said-late":
        return who.said.late
      case "said-yes":
        return who.said.yes
      case "elsewhere":
        return a.clash
          ? who.elsewhere({
              show: showNames.get(a.clash.spaceId),
              time: range(a.clash),
            })
          : null
      case "not-that-week":
      case "nothing":
        return t.shared.freeTime[a.reason]
      case "free-for-part":
        return who.freeForSongs
      case "other-times":
        return a.marked ? markedInstead(a.marked) : null
      // Their heading says it.
      case "free":
        return null
    }
  }
  const needed = (a: Attendee) =>
    a.window.start === span.start && a.window.end === span.end
      ? who.wholeTime
      : range(a.window)

  return (
    <div className="grid gap-5">
      {GROUPS.map((likelihood) => {
        const people = attendees
          .filter((a) => a.likelihood === likelihood)
          .sort(
            (a, b) =>
              a.window.start - b.window.start || byName(a.memberId, b.memberId)
          )
        if (people.length === 0) return null
        return (
          <section key={likelihood}>
            <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {who.groups[likelihood]}{" "}
                <span className="font-normal text-muted-foreground">
                  {people.length}
                </span>
              </h3>
              {likelihood === "unsure" && reminder && (
                <CopyButton text={reminder} what={t.shared.send.reminder} />
              )}
            </div>
            <ul className="grid gap-2.5">
              {people.map((a) => (
                <Person
                  key={a.memberId}
                  member={memberById.get(a.memberId)}
                  detail={why(a)}
                  trailing={!wholeCast && needed(a)}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function Person({
  member,
  detail,
  trailing,
}: {
  member: SpaceMemberDto | undefined
  detail?: string | null
  trailing?: ReactNode
}) {
  const { who } = useTexts("show").planner
  const name = member?.name ?? who.someone
  return (
    <li className="flex items-center gap-2.5 text-sm">
      <MemberAvatar name={name} avatarUrl={member?.avatarUrl} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{name}</span>
        {detail && (
          <span className="block text-pretty text-muted-foreground">
            {detail}
          </span>
        )}
      </span>
      {trailing && (
        <span className="shrink-0 text-muted-foreground">{trailing}</span>
      )}
    </li>
  )
}
