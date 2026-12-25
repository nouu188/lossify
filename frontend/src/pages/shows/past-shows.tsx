import { Link } from "react-router-dom"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { Button } from "@/components/ui/button"
import type { SpaceSummaryDto } from "@/contracts/api"
import { useFocusAgain } from "@/hooks/use-focus-again"
import { useFormat } from "@/hooks/use-format"
import { useCameFrom } from "@/hooks/use-way-back"
import { usePicturesShortcut } from "@/pages/show/pictures/use-pictures-shortcut"
import { lineupFact, myPastFact } from "@/pages/shows/show-facts"
import { SHELF, ShowCover } from "@/pages/shows/upcoming-shelf"
import { useTexts } from "@/texts"

/** So long after a show people look for its pictures. */
const PICTURES_FOR_DAYS = 14

/** One row of the shelf on a laptop. */
const ON_SHELF = 3

/** Newest first. While nothing is ahead the last ones have the covers of the page, otherwise they are rows. */
export function PastShows({
  shows,
  now,
  withCovers,
}: {
  shows: SpaceSummaryDto[]
  now: number
  withCovers: boolean
}) {
  const t = useTexts()
  const format = useFormat()
  const onShelf = withCovers ? shows.slice(0, ON_SHELF) : []
  const rows = shows.slice(onShelf.length)
  const latest = withCovers ? undefined : rows.at(0)
  const isFresh =
    latest !== undefined &&
    format.daysUntil(latest.eventAt, now) >= -PICTURES_FOR_DAYS
  const pictures = usePicturesShortcut(isFresh ? latest.id : null)
  const isSorted = pictures === "sort"
  const from = useCameFrom()
  const { button, onLeave } = useFocusAgain("sort")
  return (
    <section>
      <h2 className="mb-2 font-poster text-section">{t.shows.past}</h2>
      {onShelf.length > 0 && (
        <ul className={`${SHELF} mt-4 mb-8`}>
          {onShelf.map((show) => (
            <ShowCover
              key={show.id}
              show={show}
              now={now}
              when={format.fullDate(show.eventAt)}
              mine={myPastFact(t, show)}
              titleAs="h3"
            />
          ))}
        </ul>
      )}
      <ul className="-mx-2">
        {rows.map((show) => (
          <li key={show.id} className="flex items-center gap-2">
            <Link
              to={`/app/shows/${show.id}`}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 hover:bg-muted"
            >
              <CoverThumb cover={show.cover} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-semibold wrap-break-word">
                  {show.name}
                </p>
                <p className="line-clamp-3 text-sm wrap-break-word text-muted-foreground">
                  {format.fullDate(show.eventAt)}
                  {show.venue && `, ${show.venue}`}
                </p>
              </div>
              <p className="shrink-0 text-sm text-muted-foreground max-sm:hidden">
                {lineupFact(t, show)}
              </p>
            </Link>
            {pictures && show === latest && (
              <Button
                ref={button}
                variant="outline"
                size="sm"
                className="mr-2"
                aria-label={(isSorted ? t.shows.sortOf : t.shows.picturesOf)({
                  show: show.name,
                })}
                nativeButton={false}
                render={
                  <Link
                    to={`/app/shows/${show.id}/pictures${isSorted ? "/sort" : ""}`}
                    state={from}
                    onClick={onLeave}
                  />
                }
              >
                {isSorted ? t.shows.sort : t.shows.pictures}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
