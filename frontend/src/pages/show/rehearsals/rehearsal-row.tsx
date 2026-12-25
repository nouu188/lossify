import { MapPin } from "lucide-react"

import { useSession } from "@/app/session/use-session"
import { OwnWish } from "@/components/shared/own-wish"
import { RehearsalReply } from "@/components/shared/rehearsal-reply"
import type { RehearsalDto, RehearsalWarning } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useLanding } from "@/hooks/use-open-row"
import { isJustSet, newsText, newsTone } from "@/lib/rehearsal-move"
import { nowWords } from "@/lib/rehearsal-now"
import { cn } from "@/lib/utils"
import { OwnNote } from "@/pages/show/rehearsals/own-note"
import { AgainBlock } from "@/pages/show/rehearsals/polls/again-block"
import { RehearsalAnswers } from "@/pages/show/rehearsals/rehearsal-answers"
import { callTimes } from "@/pages/show/rehearsals/rehearsal-model"
import { RehearsalSongs } from "@/pages/show/rehearsals/rehearsal-songs"
import { RowActions } from "@/pages/show/rehearsals/row-actions"
import {
  answersOf,
  thingsToKnow,
  type RowContext,
} from "@/pages/show/rehearsals/row-context"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { useTexts } from "@/texts"

/** One rehearsal: when, where, what, whether I am needed, and one tap to answer. */
export function RehearsalRow({
  rehearsal: r,
  warnings = [],
  isNext = false,
  ctx,
}: {
  rehearsal: RehearsalDto
  warnings?: RehearsalWarning[]
  /** The next one the caller has to be at. */
  isNext?: boolean
  ctx: RowContext
}) {
  const t = useTexts("show")
  const format = useFormat()
  const { memberId } = useSession()
  const { now, memberById, songById, manage, answers, polls } = ctx
  const row = useLanding<HTMLLIElement>(
    answers.open === r.id && polls.setHereId !== r.id
  )
  const start = Date.parse(r.startsAt)
  const end = Date.parse(r.endsAt)
  const over = end <= now
  const called = memberId !== null && r.calledMemberIds.includes(memberId)
  // The box right above has just said that its time is set.
  const isSaid = isJustSet(r, now) && polls.setHereId === r.id
  const news = over || isSaid ? null : newsText(t, r, now, format)
  const mine = called
    ? callTimes({ ...r, start, end }, songById).get(memberId)
    : undefined
  const forPart = mine && (mine.start > start || mine.end < end)

  return (
    <li ref={row} className="py-5 first:pt-0 last:pb-0">
      <div className="relative grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 @xl:grid-cols-[19rem_minmax(0,1fr)]">
        <div className="min-w-0">
          {isNext && (
            <p className="text-sm font-semibold text-ink-text">
              {nowWords(t, r.startsAt, now) ??
                t.rehearsals.next(format.daysUntil(r.startsAt, now))}
            </p>
          )}
          <h3
            id={`rehearsal-${r.id}`}
            tabIndex={-1}
            className="scroll-mt-20 text-xl leading-tight font-semibold outline-none"
          >
            <span className="sr-only">{format.day(r.startsAt)}, </span>
            {format.timeRange(r.startsAt, r.endsAt)}
          </h3>
          <p className="mt-1 flex gap-1.5">
            <MapPin
              className="mt-1 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">{r.location}</span>
          </p>
          {r.note && (
            <p className="text-pretty break-words whitespace-pre-line text-muted-foreground">
              {r.note}
            </p>
          )}
          {news && (
            <p
              className={cn(
                "mt-1 text-sm font-medium text-pretty",
                newsTone(r, now)
              )}
            >
              {news}
            </p>
          )}
          {!over && called && (
            <>
              <p className="mt-2 font-semibold">
                {forPart
                  ? t.rehearsals.neededAround({
                      time: format.timeRange(
                        new Date(mine.start).toISOString(),
                        new Date(mine.end).toISOString()
                      ),
                    })
                  : t.rehearsals.neededAll}
              </p>
              <RehearsalReply rehearsal={r} besideDate className="mt-1" />
              <OwnWish rehearsal={r} className="mt-1 text-sm" />
            </>
          )}
          {!over && !called && memberId && memberById.has(memberId) && (
            <p className="mt-2 text-muted-foreground">
              {t.rehearsals.notNeeded}
            </p>
          )}
          {(over || !called) && memberId && (
            <OwnNote rehearsal={r} memberId={memberId} />
          )}
        </div>
        <RehearsalSongs
          rehearsal={r}
          songById={songById}
          className={cn("min-w-0", manage && "@xl:pr-24")}
        />
        {manage && <RowActions rehearsal={r} manage={manage} now={now} />}
        {!over && r.again && (
          <div className="min-w-0 empty:hidden @xl:col-span-2">
            <AgainBlock rehearsal={r} ctx={ctx} />
          </div>
        )}
        {manage && (
          <div className="min-w-0 @xl:col-span-2">
            <RehearsalAnswers
              {...answersOf(r, warnings, ctx)}
              open={answers.open === r.id}
              onToggle={(button) => answers.toggle(r.id, button)}
            />
            {!over && (
              <WarningsList
                className="mt-2"
                items={thingsToKnow(t, r, warnings, ctx)}
              />
            )}
          </div>
        )}
      </div>
    </li>
  )
}
