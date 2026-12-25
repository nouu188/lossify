import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { useGetSortListQuery } from "@/app/api/endpoints/picture-sort"
import { Button } from "@/components/ui/button"
import type { PictureSortDto } from "@/contracts/api"
import type { SortList } from "@/contracts/constants"
import { BY_TAB } from "@/hooks/use-view-params"
import { problemMessage } from "@/lib/problem"
import { FIRST } from "@/pages/show/pictures/album-section"
import { NotLoaded } from "@/pages/show/pictures/not-loaded"
import { GreySquares, PictureGrid } from "@/pages/show/pictures/picture-grid"
import { sizeOf, useFirstSorted } from "@/pages/show/pictures/sort/sort-lists"
import { useTexts } from "@/texts"

/**
 * The pictures of one list. It loads when somebody opens it, and after that only when they ask for more: while people
 * sort, nothing moves under whoever looks at it.
 */
export function SortedPictures({
  spaceId,
  sort,
  only,
  isWhole,
  round,
}: {
  spaceId: string
  sort: PictureSortDto
  only: SortList
  /** All of them, not only the first ones. */
  isWhole: boolean
  round: number
}) {
  const t = useTexts("pictures")
  const words = t.sort
  const size = sizeOf(sort, only)
  const first = useFirstSorted()
  const { currentData, error, isFetching, refetch } = useGetSortListQuery(
    { sid: spaceId, only },
    { skip: size === 0, refetchOnMountOrArgChange: true }
  )
  const [failed, setFailed] = useState(0)
  const [retries, setRetries] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  /** The first one that "See more" brought. */
  const [isNew, setNew] = useState<string | null>(null)
  useEffect(() => {
    if (isNew)
      box.current
        ?.querySelector<HTMLElement>(`[data-docks="${CSS.escape(isNew)}"]`)
        ?.focus()
  }, [isNew])

  if (size === 0)
    return <p className="text-sm text-muted-foreground">{words.none[only]}</p>
  if (!currentData)
    return error && !isFetching ? (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <p role="status">{problemMessage(error, words.notListed)}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {t.common.retry}
        </Button>
      </div>
    ) : (
      <div role="status">
        <span className="sr-only">{t.pictures.album.loading}</span>
        <GreySquares count={Math.min(size, isWhole ? FIRST : first)} />
        {/* The room of the button that will stand under them. */}
        {!isWhole && size > first && <div className="mt-3 h-8" />}
      </div>
    )

  const { pictures } = currentData
  const more = size - pictures.length
  const isCut = !isWhole && size > first
  const seeMore = async () => {
    const { data } = await refetch()
    const added = data?.pictures.find(
      ({ driveId }) => !pictures.some((one) => one.driveId === driveId)
    )
    if (added) setNew(added.driveId)
  }
  return (
    <div ref={box}>
      {pictures.length > 0 && (
        <PictureGrid
          key={only}
          spaceId={spaceId}
          from={{ sorted: only }}
          pictures={pictures}
          shown={isWhole ? pictures.length : Math.min(pictures.length, first)}
          round={round + retries}
          onLoaded={(loaded) => setFailed(loaded.failed)}
        />
      )}
      <NotLoaded pictures={failed} onRetry={() => setRetries(retries + 1)} />
      {more > 0 && !isCut && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          aria-busy={isFetching || undefined}
          onClick={() => void seeMore()}
        >
          {only === "chosen" ? words.moreChosen(more) : words.moreOther(more)}
        </Button>
      )}
      {isCut && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          nativeButton={false}
          render={
            <Link
              to={{ search: searchOf(only) }}
              state={BY_TAB}
              preventScrollReset
              onClick={() => more > 0 && void refetch()}
            />
          }
        >
          {words.seeAll(size)}
        </Button>
      )}
    </div>
  )
}

const searchOf = (only: SortList) =>
  `?album=chosen${only === "chosen" ? "" : `&only=${only}`}`
