import { Download, Images } from "lucide-react"
import { lazy, Suspense, useId, useState, type RefObject } from "react"
import { Link } from "react-router-dom"

import {
  useEditSortMutation,
  useLookAgainMutation,
} from "@/app/api/endpoints/picture-sort"
import { useAppDispatch } from "@/app/hooks"
import { CopyButton } from "@/components/shared/copy-button"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { PictureSortDto, ShowPicturesDto, SpaceDto } from "@/contracts/api"
import { SORT, SORT_LISTS, type SortList } from "@/contracts/constants"
import { useFocusAgain } from "@/hooks/use-focus-again"
import { useFormat } from "@/hooks/use-format"
import { useViewParams } from "@/hooks/use-view-params"
import { useCameFrom } from "@/hooks/use-way-back"
import { chatLinks } from "@/lib/chat-links"
import {
  buildEditorMessage,
  buildSortDone,
  buildSortRequest,
} from "@/lib/chat-messages"
import { notify } from "@/lib/notify"
import { onceLoaded } from "@/lib/once-loaded"
import { cn } from "@/lib/utils"
import { HowToShare } from "@/pages/show/pictures/how-to-share"
import { loadFolders } from "@/pages/show/pictures/shown-pictures"
import { SortedPictures } from "@/pages/show/pictures/sort/sort-list"
import { sizeOf } from "@/pages/show/pictures/sort/sort-lists"
import { SortMenu } from "@/pages/show/pictures/sort/sort-menu"
import { titleOfAlbum } from "@/pages/show/pictures/use-album-pictures"
import { useTexts } from "@/texts"

const loadOriginals = () => import("@/pages/show/pictures/sort/originals-sheet")
const OriginalsSheet = lazy(loadOriginals)
const originalsCode = onceLoaded(loadOriginals)

/** Two minutes for forty of them. */
const PER_MINUTE = 20

const isList = (value: string | undefined): value is SortList =>
  SORT_LISTS.some((list) => list === value)

/**
 * Sorting the pictures of the show together: how it stands, the way in, and what came out of it. The first thing in the
 * tab, above every album. Its places never change, only which button is the solid one.
 */
export function SortSection({
  ref,
  space,
  sort,
  shelf,
  admins,
  isWhole,
  round,
  onEdit,
  onRemoved,
}: {
  /** Its heading. */
  ref: RefObject<HTMLHeadingElement | null>
  space: SpaceDto
  sort: PictureSortDto
  shelf: ShowPicturesDto
  admins: string[]
  /** The page shows only this, with all of the pictures. */
  isWhole: boolean
  round: number
  onEdit: () => void
  /** Where the keyboard goes on when all of it is gone. */
  onRemoved: () => HTMLElement | null
}) {
  const t = useTexts("pictures")
  const words = t.sort
  const format = useFormat()
  const { id: spaceId, name: showName, canManage } = space
  const { view, setView } = useViewParams()
  const [editSort, { isLoading: isLetting }] = useEditSortMutation()
  const [lookAgain, { isLoading: isLooking }] = useLookAgainMutation()
  const [originals, setOriginals] = useState({ open: false, count: 0 })
  const headingId = useId()
  const dispatch = useAppDispatch()
  const from = useCameFrom()
  const { button, onLeave } = useFocusAgain("sort")

  const { state, pictures, seen, chosen, best, trouble, yours } = sort
  const isOver = state === "done" || state === "stopped"
  const title = isOver ? words.chosen : words.title
  const lists = SORT_LISTS.filter((list) => canManage || list !== "skipped")
  const only =
    isList(view.only) && lists.includes(view.only) ? view.only : "chosen"
  const left = pictures - seen

  const request = buildSortRequest(t, {
    showName,
    sort,
    link: chatLinks.sorting(spaceId),
  })
  const forEditor = buildEditorMessage(t, {
    showName,
    chosen,
    best,
    link: chatLinks.chosen(spaceId, best > 0 ? "best" : undefined),
  })

  const says = () => {
    switch (state) {
      case "reading":
        return words.is.reading({ found: sort.found })
      case "google":
        return canManage && trouble?.kind === "key"
          ? words.is.key
          : words.is.google
      case "empty":
        return sort.leftOut.unreadable > 0
          ? words.is.unreadable(sort.leftOut.unreadable)
          : words.is.empty
      case "stopped":
        return words.is.stopped({ seen, pictures })
      case "done":
        return words.is.done(pictures)
      case "closed":
        return seen > 0 ? words.is.seen({ seen, pictures, helping: 0 }) : null
      case "open":
        return seen === 0
          ? words.is.notStarted(pictures)
          : words.is.seen({ seen, pictures, helping: sort.helping })
    }
  }
  const line = says()

  const closedAlbums =
    trouble?.kind === "closed"
      ? shelf.albums.filter(({ id }) => trouble.albumIds.includes(id))
      : []
  /** What stops it: all of what is left is closed, or for admins one of the albums. How to open it the album says below. */
  const closed = (): string | null => {
    const names = closedAlbums.map((album) =>
      titleOfAlbum(t, format, album, null, shelf)
    )
    if (state === "closed") {
      if (!isWhole && names.length > 0) return words.is.closed({ names })
      return canManage
        ? t.pictures.album.closedForAdmins
        : t.pictures.album.closed({ names: admins })
    }
    return state === "open" && canManage && names.length > 0
      ? words.is.albumsClosed({ names })
      : null
  }
  const isClosed = closed()
  const retry = (
    <PendingButton
      variant="outline"
      size="sm"
      pending={isLooking}
      pendingLabel={t.common.loading}
      onClick={() => {
        void lookAgain({ sid: spaceId })
        const ids = closedAlbums.map(({ id }) => id)
        dispatch(loadFolders(spaceId, ids))
      }}
    >
      {t.common.retry}
    </PendingButton>
  )

  const letIn = async () => {
    try {
      await editSort({ sid: spaceId, body: { more: true } }).unwrap()
      // Its button goes.
      ref.current?.focus({ preventScroll: true })
    } catch (error) {
      notify.failed(error, words.notMore, { retry: () => void letIn() })
    }
  }
  const later = [
    sort.waiting > 0 && words.is.waiting(sort.waiting),
    sort.failed > 0 && words.is.failed(sort.failed),
  ].filter((said) => said !== false)
  const canLetIn = canManage && state === "done" && later.length > 0

  const isForEditor = canManage && state === "open" && best >= SORT.forEditor
  const toEditor = (className?: string) => (
    <CopyButton
      className={className}
      what={t.shared.send.editor}
      text={forEditor}
    />
  )
  const about = (count: number) => ({
    pictures: count,
    minutes: Math.max(1, Math.round(count / PER_MINUTE)),
  })
  const buttons = (
    <>
      <Button
        size="lg"
        variant={canManage && seen === 0 ? "outline" : "default"}
        nativeButton={false}
        ref={button}
        render={
          <Link
            to={`/app/shows/${spaceId}/pictures/sort`}
            state={from}
            onClick={onLeave}
          />
        }
      >
        <Images data-icon="inline-start" aria-hidden="true" />
        {words.go}
      </Button>
      <p className="mr-3 ml-1 text-sm text-muted-foreground">
        {yours
          ? words.yours(about(yours))
          : words.about(
              about(Math.min(SORT.perPerson, left || SORT.perPerson))
            )}
      </p>
      {canManage && (
        <CopyButton
          size="lg"
          variant={seen === 0 ? "default" : "outline"}
          what={t.shared.send.sorting}
          text={request}
        />
      )}
    </>
  )

  const { leftOut } = sort
  const hasLeftOut =
    leftOut.videos +
      leftOut.doubles +
      leftOut.raw +
      leftOut.unreadable +
      leftOut.closedFolders >
    0

  return (
    <section aria-labelledby={headingId}>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h3
          ref={ref}
          id={headingId}
          tabIndex={-1}
          className="min-w-0 text-lg leading-snug font-semibold outline-none"
        >
          {title}
        </h3>
        {canManage && (
          <SortMenu
            spaceId={spaceId}
            sort={sort}
            title={title}
            forEditor={forEditor}
            onEdit={onEdit}
            finalFocus={onRemoved}
          />
        )}
      </div>
      <div className="mt-0.5 grid gap-0.5 text-sm text-pretty text-muted-foreground">
        {line && <p>{line}</p>}
        {canLetIn && <p>{later.join(" ")}</p>}
      </div>
      {isForEditor && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <p className="text-pretty">{words.is.forEditor(best)}</p>
          {toEditor()}
        </div>
      )}
      {isClosed && (
        <div className="mt-3 rounded-lg bg-muted p-4 text-sm">
          <p className="max-w-prose text-pretty">{isClosed}</p>
          {canManage && isWhole ? (
            <HowToShare
              then="retry"
              variant="outline"
              beside={retry}
              className="mt-3"
            />
          ) : (
            <div className="mt-3">{retry}</div>
          )}
        </div>
      )}
      {(state === "open" || state === "reading") && (
        <div
          // While the folder is read their place is kept, so that nothing below jumps.
          className={cn(
            "mt-3 flex flex-wrap items-center gap-2",
            state === "reading" && "invisible"
          )}
        >
          {buttons}
        </div>
      )}
      {canManage && state === "done" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <CopyButton
            size="lg"
            what={t.shared.send.sorted}
            text={buildSortDone(t, {
              showName,
              chosen,
              link: chatLinks.chosen(spaceId),
            })}
          />
          {canLetIn && (
            <PendingButton
              variant="outline"
              size="lg"
              pending={isLetting}
              pendingLabel={t.common.adding}
              onClick={() => void letIn()}
            >
              {words.more}
            </PendingButton>
          )}
        </div>
      )}
      {seen > 0 && (
        <>
          <div className="mt-5 mb-3 flex flex-wrap items-center justify-between gap-2">
            <ToggleGroup
              aria-label={words.lists.label}
              variant="segmented"
              size="sm"
              spacing={1}
              value={[only]}
              onValueChange={([list]) =>
                list && setView({ only: list === "chosen" ? null : list })
              }
            >
              {lists.map((list) => (
                <ToggleGroupItem
                  key={list}
                  value={list}
                  className="max-[23rem]:px-2"
                >
                  {words.lists[list](sizeOf(sort, list))}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {only !== "skipped" && sizeOf(sort, only) > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="max-md:hidden"
                onClick={() =>
                  originalsCode.open(() =>
                    setOriginals(({ count }) => ({
                      open: true,
                      count: count + 1,
                    }))
                  )
                }
              >
                <Download data-icon="inline-start" aria-hidden="true" />
                {words.originals.title}
              </Button>
            )}
            {canManage &&
              only === "best" &&
              best > 0 &&
              !isForEditor &&
              toEditor("md:hidden")}
          </div>
          <SortedPictures
            // Another list starts anew, also with what did not load in it.
            key={only}
            spaceId={spaceId}
            sort={sort}
            only={only}
            isWhole={isWhole}
            round={round}
          />
        </>
      )}
      {canManage && (hasLeftOut || leftOut.more) && state !== "empty" && (
        <div className="mt-3 grid max-w-prose gap-0.5 text-sm text-pretty text-muted-foreground">
          {hasLeftOut && <p>{words.is.leftOut(leftOut)}</p>}
          {leftOut.more && <p>{words.is.tooMany[leftOut.more]}</p>}
        </div>
      )}
      {originals.count > 0 && only !== "skipped" && (
        <Suspense>
          <OriginalsSheet
            key={originals.count}
            spaceId={spaceId}
            only={only}
            hasRaw={leftOut.raw > 0}
            hasNames={shelf.listsFolders}
            open={originals.open}
            onOpenChange={(open) => setOriginals((now) => ({ ...now, open }))}
          />
        </Suspense>
      )}
    </section>
  )
}
