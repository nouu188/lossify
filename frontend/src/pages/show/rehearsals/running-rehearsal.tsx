import { useId, useRef, useState, type ReactNode } from "react"

import { useSession } from "@/app/session/use-session"
import { RehearsalReply } from "@/components/shared/rehearsal-reply"
import { Button } from "@/components/ui/button"
import type { RehearsalDto, RehearsalWarning } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useLanding } from "@/hooks/use-open-row"
import { nowWords } from "@/lib/rehearsal-now"
import { cn } from "@/lib/utils"
import { AnswerGroups } from "@/pages/show/rehearsals/answer-groups"
import { answerSummary, groupAnswers } from "@/pages/show/rehearsals/answers"
import { RowActions } from "@/pages/show/rehearsals/row-actions"
import {
  answersOf,
  thingsToKnow,
  type RowContext,
} from "@/pages/show/rehearsals/row-context"
import { RunningSongs } from "@/pages/show/rehearsals/running-songs"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { useTexts } from "@/texts"

/**
 * The rehearsal that is on, for show admins, called or not. Read standing, at arm's length, with one hand: how many
 * come, what falls apart without the others, what is on by now, and everyone's name to write down what they say.
 */
export function RunningRehearsal({
  rehearsal: r,
  warnings,
  ctx,
  toTheOthers,
}: {
  rehearsal: RehearsalDto
  warnings: RehearsalWarning[]
  ctx: RowContext
  /** The way past all of this to the list below. A phone has its first lines for what counts now. */
  toTheOthers?: ReactNode
}) {
  const t = useTexts("show")
  const format = useFormat()
  const { memberId } = useSession()
  const titleId = useId()
  const section = useLanding<HTMLElement>(ctx.answers.open === r.id)
  const people = useRef<HTMLHeadingElement>(null)
  const counts = answerSummary(t, groupAnswers(r))
  const mine = r.replies.find((reply) => reply.memberId === memberId)
  // With picked songs the list below says the rest. For the whole cast there is no such list.
  const [showsAll, setShowsAll] = useState(false)
  const things = thingsToKnow(t, r, warnings, ctx, showsAll)
  const isShortened =
    r.fullCast &&
    thingsToKnow(t, r, warnings, ctx).join() !==
      thingsToKnow(t, r, warnings, ctx, true).join()
  // What somebody else wrote down for the reader has to be easy to find and to put right.
  const asksMe =
    memberId !== null &&
    r.calledMemberIds.includes(memberId) &&
    (!mine || mine.setBy !== null)
  // Stays after the answer, which may still get a note.
  const [askedMe, setAskedMe] = useState(asksMe)
  if (asksMe && !askedMe) setAskedMe(true)

  return (
    <section
      ref={section}
      id={`now-${r.id}`}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="mb-12 outline-none"
    >
      <header className="@container relative grid gap-1">
        <h2 id={titleId} className="pr-24 font-poster text-title text-ink-text">
          {nowWords(t, r.startsAt, ctx.now)}
        </h2>
        {ctx.manage && (
          <RowActions rehearsal={r} manage={ctx.manage} now={ctx.now} />
        )}
        <p className="text-lg leading-snug font-semibold break-words">
          {t.rehearsals.now.where({
            time: format.timeRange(r.startsAt, r.endsAt),
            place: r.location,
            wholeCast: r.fullCast,
          })}
        </p>
        {r.note && (
          <p className="text-pretty break-words whitespace-pre-line text-muted-foreground">
            {r.note}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-6 max-lg:hidden">
          <p className="text-lg">{counts}</p>
          {toTheOthers}
        </div>
        <button
          type="button"
          onClick={() => {
            people.current?.scrollIntoView({ block: "start" })
            people.current?.focus({ preventScroll: true })
          }}
          className="min-h-11 justify-self-start rounded-sm text-left text-lg underline underline-offset-4 lg:hidden"
        >
          {counts}
        </button>
      </header>
      <WarningsList className="mt-1 text-base lg:mt-3" items={things} />
      {isShortened && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showsAll}
          className="mt-1 ml-3"
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll ? t.rehearsals.now.fewerSongs : t.rehearsals.now.allSongs}
        </Button>
      )}
      {askedMe && <RehearsalReply rehearsal={r} className="mt-4" />}
      <div
        className={cn(
          "mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 lg:mt-6",
          !r.fullCast && "lg:grid-cols-2"
        )}
      >
        {!r.fullCast && (
          <RunningSongs
            rehearsal={r}
            now={ctx.now}
            songById={ctx.songById}
            memberById={ctx.memberById}
          />
        )}
        <section aria-labelledby={`${titleId}-people`}>
          <h3
            ref={people}
            id={`${titleId}-people`}
            tabIndex={-1}
            className="mb-3 text-xl font-semibold outline-none"
          >
            {t.rehearsals.now.whoComes}
          </h3>
          <AnswerGroups {...answersOf(r, warnings, ctx)} />
        </section>
      </div>
    </section>
  )
}
