import { Link } from "react-router-dom"

import { DateStub } from "@/components/shared/date-stub"
import { OwnWish } from "@/components/shared/own-wish"
import { RehearsalReply } from "@/components/shared/rehearsal-reply"
import { Button } from "@/components/ui/button"
import type { HomeShowDto, RehearsalDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { newsText, newsTone } from "@/lib/rehearsal-move"
import { cn } from "@/lib/utils"
import { LATER_ON_HOME } from "@/pages/home/asks-something"
import { findCrossShowOverlaps } from "@/pages/home/rehearsal-overlaps"
import { useTexts } from "@/texts"

/** Later rehearsals, with an answer for each, and a nudge when nobody can plan around the caller. */
export function ComingUp({
  shows,
  rehearsals,
  hasNext,
  hasFreeTime,
}: {
  shows: HomeShowDto[]
  rehearsals: RehearsalDto[]
  /** The poster has the first one. */
  hasNext: boolean
  hasFreeTime: boolean
}) {
  const t = useTexts()
  const format = useFormat()
  const now = useNow()
  const nameOf = (sid: string) =>
    shows.find((s) => s.space.id === sid)?.space.name ?? ""
  const clashes = findCrossShowOverlaps(shows.flatMap((s) => s.nextRehearsals))

  const isEmpty = rehearsals.length === 0
  // Without any, the poster has said so.
  if (isEmpty && !hasNext && hasFreeTime) return null
  return (
    <section>
      {(!isEmpty || hasNext) && (
        <h2 className="font-poster text-section">{t.home.later.title}</h2>
      )}
      {isEmpty && hasNext && (
        <p className="mt-2 text-muted-foreground">{t.home.later.none}</p>
      )}
      {!isEmpty && (
        <ul className="@container/day mt-2 divide-y">
          {rehearsals.slice(0, LATER_ON_HOME).map((r) => {
            const clash = clashes.get(r.id) ?? []
            const news = newsText(t, r, now, format)
            return (
              <li
                key={r.id}
                className="group/row relative flex gap-4 py-4 @max-[16rem]/day:flex-col @max-[16rem]/day:items-start"
              >
                <DateStub iso={r.startsAt} />
                <div className="grid min-w-0 flex-1 gap-1 wrap-anywhere @max-[16rem]/day:w-full">
                  {/* The whole row opens the rehearsal, apart from the answers. */}
                  <Link
                    to={`/app/shows/${r.spaceId}/rehearsals?answers=${r.id}`}
                    className="justify-self-start font-semibold group-hover/row:underline before:absolute before:inset-0 before:rounded-lg focus-visible:outline-none focus-visible:before:outline-2 focus-visible:before:outline-ring"
                  >
                    <span className="sr-only">{format.day(r.startsAt)}, </span>
                    {format.timeRange(r.startsAt, r.endsAt)}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {[nameOf(r.spaceId), r.location].filter(Boolean).join(", ")}
                  </p>
                  {news && (
                    <p
                      className={cn(
                        "text-sm font-medium text-pretty",
                        newsTone(r, now)
                      )}
                    >
                      {news}
                    </p>
                  )}
                  {r.again?.state === "open" && (
                    <p className="text-sm font-medium text-pretty">
                      {t.shared.poll.presentShort}
                    </p>
                  )}
                  {clash.length > 0 && (
                    <p className="text-sm font-medium text-warning-text">
                      {t.home.later.sameTime({
                        show: nameOf(clash[0].spaceId),
                      })}
                    </p>
                  )}
                  <RehearsalReply
                    rehearsal={r}
                    besideDate
                    className="relative z-1 mt-1 text-sm"
                  />
                  <OwnWish
                    rehearsal={r}
                    className="relative z-1 justify-self-start text-sm"
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {!hasFreeTime && (
        <div className="mt-4 grid justify-items-start gap-3 rounded-xl bg-muted p-4 first:mt-0">
          <p className="text-pretty">{t.home.later.noFreeTime}</p>
          <Button
            size="sm"
            // What a show needs comes first on this page and has the solid one.
            variant="outline"
            className="bg-background"
            nativeButton={false}
            render={<Link to="/app/me#free-time" />}
          >
            {t.common.markFreeTime}
          </Button>
        </div>
      )}
    </section>
  )
}
