import { ChevronDown } from "lucide-react"
import { useId, useRef, useState } from "react"

import { useSession } from "@/app/session/use-session"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { PersonStack } from "@/components/shared/person-stack"
import { Button } from "@/components/ui/button"
import type { PollTimeDto, RehearsalPollDto } from "@/contracts/api"
import { coversRange } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { freeTimeSaid } from "@/lib/free-time"
import { compareNames, memberName } from "@/lib/names"
import { answerOf, silentIn, spanOfTime } from "@/lib/polls"
import { VoiceAnswers } from "@/pages/show/rehearsals/polls/voice-answers"
import type { RowContext } from "@/pages/show/rehearsals/row-context"
import { useTexts } from "@/texts"

/** For whoever runs it: how many have answered, and everybody's name to write down what they say. */
export function PollAnswers({
  poll,
  ctx: { now, memberById, slotsByMember, mayWriteDown },
  open,
  onToggle,
}: {
  poll: RehearsalPollDto
  ctx: RowContext
  open: boolean
  onToggle: (button: Element) => void
}) {
  const t = useTexts("show")
  const words = t.polls
  const format = useFormat()
  const { memberId: meId } = useSession()
  const panelId = useId()
  const summary = useRef<HTMLButtonElement>(null)
  /** `queue`: who had not answered when the first name was pressed. */
  const [asking, setAsking] = useState<{
    memberId: string
    queue: string[]
  } | null>(null)

  const personOf = (memberId: string) => ({
    memberId,
    name: memberName(t, memberById, memberId),
    avatarUrl: memberById.get(memberId)?.avatarUrl,
  })
  const people = poll.calledMemberIds
    .map(personOf)
    .sort((a, b) => compareNames(a.name, b.name))
  if (people.length === 0 || poll.times.length === 0) return null
  const silentIds = silentIn(poll)
  const silent = people.filter((p) => silentIds.includes(p.memberId))
  const answered = people.filter((p) => !silentIds.includes(p.memberId))

  const short = (times: PollTimeDto[]) =>
    times.map(
      ({ startsAt }) => `${format.dayShort(startsAt)} ${format.time(startsAt)}`
    )
  const detailOf = (memberId: string): string => {
    if (silentIds.includes(memberId)) {
      const slots = slotsByMember?.get(memberId) ?? []
      if (!slotsByMember) return ""
      const free = poll.times.filter((time) => {
        const { start, end } = spanOfTime(time)
        return coversRange(slots, start, end)
      })
      return free.length > 0
        ? words.person.free({ times: short(free) })
        : t.shared.freeTime[
            freeTimeSaid(
              slots,
              Date.parse(poll.times[0].startsAt),
              now,
              format.timeZone
            )
          ]
    }
    const said = (reply: "late" | "no" | undefined) =>
      short(
        poll.times.filter((time) => answerOf(time, memberId)?.reply === reply)
      )
    const [late, no, none] = [said("late"), said("no"), said(undefined)]
    const rest = [
      late.length > 0 && words.person.late({ times: late }),
      no.length > 0 && words.person.no({ times: no }),
      none.length > 0 && words.person.none({ times: none }),
    ].filter(Boolean)
    return rest.length > 0 ? rest.join(". ") : words.person.allTimes
  }

  const next = asking?.queue.find(
    (id) => id !== asking.memberId && silentIds.includes(id)
  )
  const groups = [
    { title: t.shared.answers.none, members: silent },
    { title: words.haveAnswered, members: answered },
  ].filter(({ members }) => members.length > 0)

  return (
    <div>
      <button
        ref={summary}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(event) => onToggle(event.currentTarget)}
        className="group -mx-2 flex min-h-9 items-center gap-2.5 rounded-lg px-2 text-left text-sm font-medium transition-colors duration-(--duration-fast) hover:bg-muted @max-[12rem]:flex-wrap pointer-coarse:min-h-11"
      >
        {answered.length > 0 && (
          <span aria-hidden="true">
            <PersonStack people={answered} />
          </span>
        )}
        <span className="text-balance">
          {answered.length > 0
            ? words.answered({ people: answered.length, needed: people.length })
            : t.shared.poll.counts({
                yes: 0,
                late: 0,
                no: 0,
                none: people.length,
              })}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--duration-base) group-aria-expanded:rotate-180"
        />
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="mt-2 grid gap-5 rounded-xl bg-muted p-4"
      >
        {open &&
          groups.map(({ title, members }) => (
            <section key={title}>
              <h5 className="font-semibold">
                {title}{" "}
                <span className="font-normal text-muted-foreground">
                  {members.length}
                </span>
              </h5>
              <ul className="mt-2 flex flex-wrap items-start gap-2 max-sm:grid">
                {members.map(({ memberId, name, avatarUrl }) => {
                  const person = (
                    <>
                      <MemberAvatar
                        name={name}
                        avatarUrl={avatarUrl}
                        size="sm"
                      />
                      <span className="min-w-0 text-left">
                        <span className="block leading-tight break-words">
                          {name}
                          {memberId === meId && ` ${t.common.you}`}
                        </span>
                        <span className="block text-xs leading-snug font-normal text-pretty text-muted-foreground empty:hidden">
                          {detailOf(memberId)}
                        </span>
                      </span>
                    </>
                  )
                  return (
                    <li key={memberId} className="max-w-full">
                      {mayWriteDown ? (
                        <Button
                          variant="outline"
                          onClick={() =>
                            setAsking({
                              memberId,
                              queue: silent.map((p) => p.memberId),
                            })
                          }
                          className="h-auto min-h-10 max-w-full justify-start gap-2 rounded-2xl bg-background py-1 pr-3.5 pl-2 text-left whitespace-normal max-sm:w-full pointer-coarse:min-h-11"
                        >
                          {person}
                          <span className="sr-only">
                            , {t.rehearsals.answers.writeDown}
                          </span>
                        </Button>
                      ) : (
                        <span className="flex items-center gap-2 py-1 pr-3 text-sm">
                          {person}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
      </div>
      {asking && (
        <VoiceAnswers
          poll={poll}
          person={personOf(asking.memberId)}
          slots={slotsByMember && (slotsByMember.get(asking.memberId) ?? [])}
          now={now}
          onNext={
            next ? () => setAsking({ ...asking, memberId: next }) : undefined
          }
          onClose={() => setAsking(null)}
          fallbackFocus={() => summary.current}
        />
      )}
    </div>
  )
}
