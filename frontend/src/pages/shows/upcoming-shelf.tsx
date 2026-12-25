import { Link } from "react-router-dom"

import { SheetCover } from "@/components/shared/sheet-cover"
import { Skeleton } from "@/components/ui/skeleton"
import type { SpaceSummaryDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { cn } from "@/lib/utils"
import { lineupFact, myFact } from "@/pages/shows/show-facts"
import { useTexts } from "@/texts"

/** Two covers a row on phones, one when the text is set very large. */
export const SHELF =
  "grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.5rem),1fr))] items-start gap-x-4 gap-y-8 md:gap-x-6 lg:grid-cols-3 xl:gap-x-8 xl:gap-y-12"

export function ShelfSkeleton() {
  return (
    <div className={SHELF}>
      <Skeleton className="aspect-[5/7] rounded-cover" />
    </div>
  )
}

/** Covers on a shelf, soonest first. On wide screens the next show takes two places: its cover, and its facts beside it. */
export function UpcomingShelf({
  shows,
  now,
}: {
  shows: SpaceSummaryDto[]
  now: number
}) {
  const t = useTexts()
  const format = useFormat()
  return (
    <ul className={SHELF}>
      {shows.map((show, i) => (
        <ShowCover
          key={show.id}
          show={show}
          now={now}
          when={`${format.day(show.eventAt)}, ${format.time(show.eventAt)}`}
          mine={myFact(t, show)}
          titleAs="h2"
          isNext={i === 0}
        />
      ))}
    </ul>
  )
}

/** One show on the shelf: its cover, and under it when, where and how much. */
export function ShowCover({
  show,
  now,
  when,
  mine,
  titleAs,
  isNext = false,
}: {
  show: SpaceSummaryDto
  now: number
  /** On the cover, under the name. */
  when: string
  /** The reader's part in it. */
  mine: string | null
  titleAs: "h2" | "h3"
  isNext?: boolean
}) {
  const t = useTexts()
  const format = useFormat()
  return (
    <li className={cn("min-w-0", isNext && "lg:col-span-2")}>
      <Link
        to={`/app/shows/${show.id}`}
        className={cn(
          "group grid gap-3 rounded-cover",
          isNext && "lg:grid-cols-2 lg:items-end lg:gap-6 xl:gap-8"
        )}
      >
        <SheetCover
          cover={show.cover}
          title={show.name}
          titleAs={titleAs}
          meta={when}
          className="transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:-translate-y-1"
        />
        <div className={cn("min-w-0 text-sm", isNext && "lg:text-lg")}>
          <p
            className={cn(
              "text-base font-semibold first-letter:uppercase",
              isNext && "lg:mb-2 lg:font-poster lg:text-title"
            )}
          >
            {format.countdown(show.eventAt, now)}
          </p>
          {show.venue && <p className="line-clamp-2">{show.venue}</p>}
          <p className="text-muted-foreground">{lineupFact(t, show)}</p>
          {mine && <p className="text-muted-foreground">{mine}</p>}
        </div>
      </Link>
    </li>
  )
}
