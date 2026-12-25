import { useSession } from "@/app/session/use-session"
import { CopyButton } from "@/components/shared/copy-button"
import { SuggestTime } from "@/components/shared/suggest-time"
import { PollFacts, TimesQuestion } from "@/components/shared/times-question"
import { Button } from "@/components/ui/button"
import type { RehearsalPollDto } from "@/contracts/api"
import { useLanding } from "@/hooks/use-open-row"
import { isNeededIn, pollName } from "@/lib/polls"
import { cn } from "@/lib/utils"
import { PollActions } from "@/pages/show/rehearsals/polls/poll-actions"
import { PollAnswers } from "@/pages/show/rehearsals/polls/poll-answers"
import { TimeConsequences } from "@/pages/show/rehearsals/polls/time-consequences"
import type { RowContext } from "@/pages/show/rehearsals/row-context"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { useTexts } from "@/texts"

/** A rehearsal without a time yet: which times there are, who can come, and one tap to answer each. */
export function PollRow({
  poll,
  ctx,
}: {
  poll: RehearsalPollDto
  ctx: RowContext
}) {
  const t = useTexts("show")
  const { memberId } = useSession()
  const { answers, memberById, polls, manage } = ctx
  const row = useLanding<HTMLLIElement>(answers.open === poll.id)
  const isPassed = poll.times.length === 0
  const hasNoSongs = !poll.fullCast && poll.songIds.length === 0

  return (
    <li
      ref={row}
      className="@container relative grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-2.5 py-4 first:pt-3"
    >
      <div>
        <h4
          id={`poll-${poll.id}`}
          tabIndex={-1}
          className={cn(
            "text-lg leading-tight font-semibold wrap-anywhere outline-none",
            manage && "pr-24 @max-[12rem]:pr-0"
          )}
        >
          {pollName(t, poll)}
        </h4>
        <PollFacts poll={poll} className="mt-1" />
        {poll.note && (
          <p className="text-pretty break-words whitespace-pre-line text-muted-foreground">
            {poll.note}
          </p>
        )}
      </div>
      {manage && <PollActions poll={poll} actions={polls.actions} />}
      {hasNoSongs && <WarningsList items={[t.rehearsals.warnings.noSongs]} />}
      {!hasNoSongs &&
        !isNeededIn(poll, memberId) &&
        memberId &&
        memberById.has(memberId) && (
          <p className="text-muted-foreground">{t.rehearsals.notNeeded}</p>
        )}
      {isPassed ? (
        <p className="font-medium">{t.polls.passed}</p>
      ) : (
        <TimesQuestion
          poll={poll}
          freeTime={polls.freeTime}
          onSet={(time) => polls.onSet(poll, time)}
          settingId={polls.settingId}
          detail={
            manage
              ? (time) => <TimeConsequences poll={poll} time={time} ctx={ctx} />
              : undefined
          }
        >
          <PollButtons poll={poll} ctx={ctx} />
        </TimesQuestion>
      )}
      {isPassed && (
        <div className="flex flex-wrap gap-2">
          <PollButtons poll={poll} ctx={ctx} canCancel />
        </div>
      )}
      {manage && (
        <PollAnswers
          poll={poll}
          ctx={ctx}
          open={answers.open === poll.id}
          onToggle={(button) => answers.toggle(poll.id, button)}
        />
      )}
    </li>
  )
}

/** Below the times: another one, and for whoever runs it the reminder. */
export function PollButtons({
  poll,
  ctx: { manage, polls },
  canCancel = false,
}: {
  poll: RehearsalPollDto
  ctx: RowContext
  /** Nothing is left to choose from. */
  canCancel?: boolean
}) {
  const t = useTexts("show")
  const reminder =
    manage && poll.times.length > 0 ? polls.actions.reminderFor(poll) : null
  return (
    <>
      {poll.canAddTime && (
        <SuggestTime
          id={poll.id}
          spaceId={poll.spaceId}
          minutes={poll.minutes}
          times={poll.times}
          fallbackFocus={() => document.getElementById(`poll-${poll.id}`)}
          poll={poll}
        />
      )}
      {reminder && <CopyButton what={t.shared.send.reminder} text={reminder} />}
      {manage && canCancel && (
        <Button
          variant="destructive"
          size="sm"
          onClick={() => polls.actions.requestCancel(poll)}
        >
          {t.rehearsals.removal.cancel.action}
        </Button>
      )}
    </>
  )
}
