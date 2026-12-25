import { useState } from "react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { AnswerBy, TimesQuestion } from "@/components/shared/times-question"
import { Button } from "@/components/ui/button"
import type { RehearsalDto } from "@/contracts/api"
import { useCameFrom } from "@/hooks/use-way-back"
import { PollAnswers } from "@/pages/show/rehearsals/polls/poll-answers"
import { PollButtons } from "@/pages/show/rehearsals/polls/poll-row"
import { TimeConsequences } from "@/pages/show/rehearsals/polls/time-consequences"
import type { RowContext } from "@/pages/show/rehearsals/row-context"
import { useTexts } from "@/texts"

/** Other times for a rehearsal that has one: everybody is asked, or somebody has only suggested one. */
export function AgainBlock({
  rehearsal,
  ctx,
}: {
  rehearsal: RehearsalDto
  ctx: RowContext
}) {
  const t = useTexts("show")
  const words = t.polls.again
  const cameFrom = useCameFrom()
  const { memberId } = useSession()
  const [showsNames, setShowsNames] = useState(false)
  const { manage, polls } = ctx
  const { again: poll } = rehearsal
  if (!poll || poll.times.length === 0) return null
  const isOpen = poll.state === "open"
  // Their own wish stands under their answer.
  const wishes = poll.times.flatMap((time) => time.answers)
  const others = [
    ...new Map(
      wishes
        .filter((wish) => wish.memberId !== memberId)
        .map((wish) => [wish.memberId, wish.name])
    ).values(),
  ]
  if (!isOpen && (poll.state === "kept" || !manage || others.length === 0))
    return null

  return (
    <div className="@container grid grid-cols-[minmax(0,1fr)] gap-2.5 rounded-xl bg-muted p-4 max-md:@min-[16rem]/day:-ml-16">
      <div id={`poll-${poll.id}`} tabIndex={-1} className="outline-none">
        <p className="font-semibold text-pretty">
          {isOpen ? words.open : words.asked({ names: others })}
        </p>
        {poll.answerBy && (
          <p className="text-sm text-muted-foreground">
            <AnswerBy ymd={poll.answerBy} />
          </p>
        )}
      </div>
      <TimesQuestion
        poll={isOpen ? poll : { ...poll, calledMemberIds: [] }}
        freeTime={polls.freeTime}
        isAskedBy={!isOpen && others.length === 1}
        onSet={(time) => polls.onSet(poll, time)}
        settingId={polls.settingId}
        detail={
          manage
            ? (time) => <TimeConsequences poll={poll} time={time} ctx={ctx} />
            : undefined
        }
      >
        {isOpen && <PollButtons poll={poll} ctx={ctx} />}
      </TimesQuestion>
      {manage && (
        <div className="flex flex-wrap gap-2">
          {!isOpen && (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={
                <Link
                  to={`/app/shows/${poll.spaceId}/rehearsals/${poll.id}/again`}
                  state={cameFrom}
                />
              }
            >
              {words.choose}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => polls.actions.requestKeep(rehearsal, poll)}
          >
            {words.keep}
          </Button>
        </div>
      )}
      {manage && isOpen && (
        <PollAnswers
          poll={poll}
          ctx={ctx}
          open={showsNames}
          onToggle={() => setShowsNames(!showsNames)}
        />
      )}
    </div>
  )
}
