import { useId } from "react"

import { useSession } from "@/app/session/use-session"
import { AnswerIcon, ReplyButtons } from "@/components/shared/rehearsal-reply"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import type { PollTimeDto, RehearsalPollDto } from "@/contracts/api"
import { coversRange, type Interval } from "@/contracts/logic"
import { useAnswerTimes } from "@/hooks/use-answer-times"
import { useFormat } from "@/hooks/use-format"
import { freeTimeSaid } from "@/lib/free-time"
import { answerOf, spanOfTime } from "@/lib/polls"
import { useTexts } from "@/texts"

/** Writes down which times somebody can come, as they said it. What they answered themselves stays theirs. */
export function VoiceAnswers({
  poll,
  person,
  slots,
  now,
  onNext,
  onClose,
  fallbackFocus,
}: {
  poll: RehearsalPollDto
  person: { memberId: string; name: string }
  /** Their free time. null: not known. */
  slots: Interval[] | null
  now: number
  /** Goes on with the next one who has not answered. */
  onNext?: () => void
  onClose: () => void
  /** The name they were opened from may stand in another group by then. */
  fallbackFocus: () => HTMLElement | null
}) {
  const t = useTexts("show")
  const words = t.polls.sheet
  const { memberId: meId } = useSession()
  const answer = useAnswerTimes(poll, person)
  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      step={person.memberId}
      title={words.title({ name: person.name })}
      description={
        poll.times.some((time) => isTheirWord(time, person.memberId, meId)) &&
        words.ownWord({ name: person.name })
      }
      fallbackFocus={fallbackFocus}
      footer={
        <>
          {onNext && (
            <Button variant="outline" onClick={onNext}>
              {words.next}
            </Button>
          )}
          <Button onClick={onClose}>{t.common.done}</Button>
        </>
      }
    >
      <ul className="divide-y">
        {poll.times.map((time) => (
          <VoiceLine
            key={time.id}
            time={time}
            memberId={person.memberId}
            slots={slots}
            now={now}
            onAnswer={(reply) => void answer([{ timeId: time.id, reply }])}
          />
        ))}
      </ul>
    </ResponsiveDialog>
  )
}

/** Nobody changes for somebody what they have said themselves. */
const isTheirWord = (
  time: PollTimeDto,
  memberId: string,
  meId: string | null
) => {
  const said = answerOf(time, memberId)
  return said !== undefined && !said.setBy && memberId !== meId
}

function VoiceLine({
  time,
  memberId,
  slots,
  now,
  onAnswer,
}: {
  time: PollTimeDto
  memberId: string
  slots: Interval[] | null
  now: number
  onAnswer: (reply: PollTimeDto["answers"][number]["reply"] | null) => void
}) {
  const t = useTexts("show")
  const words = t.polls.sheet
  const format = useFormat()
  const { memberId: meId } = useSession()
  const id = useId()
  const said = answerOf(time, memberId)
  const { start, end } = spanOfTime(time)
  return (
    <li className="grid gap-2 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p id={id} className="font-semibold">
          {format.dayTimeRange(time.startsAt, time.endsAt)}
        </p>
        {!said && slots && (
          <p className="text-sm text-muted-foreground">
            {coversRange(slots, start, end)
              ? words.free
              : t.shared.freeTime[
                  freeTimeSaid(slots, start, now, format.timeZone)
                ]}
          </p>
        )}
      </div>
      {said && isTheirWord(time, memberId, meId) ? (
        <p className="flex items-center gap-2 font-medium">
          <AnswerIcon reply={said.reply} className="size-4" />
          {t.shared.poll.answers[said.reply]}
        </p>
      ) : (
        <div role="group" aria-labelledby={id}>
          <ReplyButtons
            inPoll
            chosen={said?.reply}
            onChoose={(reply) => onAnswer(reply === said?.reply ? null : reply)}
          />
        </div>
      )}
    </li>
  )
}
