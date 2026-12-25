import { ChevronLeft, Plus } from "lucide-react"
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { Link, useNavigationType } from "react-router-dom"

import {
  sortedSince,
  useEditSortMutation,
  useGetSortQuery,
} from "@/app/api/endpoints/picture-sort"
import { useListPicturesQuery } from "@/app/api/endpoints/pictures"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { EmptyState } from "@/components/states/empty-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type {
  BackstageDto,
  EditSortInput,
  PictureAlbumDto,
  PictureSortDto,
  ShowPicturesDto,
  SpaceDto,
} from "@/contracts/api"
import { BackstageRow } from "@/features/backstage/backstage-row"
import { TakeButton } from "@/features/backstage/take-button"
import { useBackstage } from "@/features/backstage/use-backstage"
import { usePicturesToCamera } from "@/features/backstage/use-file-choice"
import { dockCode } from "@/features/pictures/dock-context"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useOnline } from "@/hooks/use-online"
import { useShortWait } from "@/hooks/use-short-wait"
import { useShowOver } from "@/hooks/use-show-over"
import { BY_TAB, useViewParams } from "@/hooks/use-view-params"
import { adminsBut } from "@/lib/names"
import { notify } from "@/lib/notify"
import { onceLoaded } from "@/lib/once-loaded"
import { cn } from "@/lib/utils"
import {
  addedOf,
  placeOf,
  stillThere,
  type Added,
} from "@/pages/show/pictures/added"
import { AddedBox } from "@/pages/show/pictures/added-box"
import { AlbumSection, FIRST } from "@/pages/show/pictures/album-section"
import { BackstageAlbum } from "@/pages/show/pictures/backstage-album"
import { BeforeRow } from "@/pages/show/pictures/before-row"
import { GreySquares } from "@/pages/show/pictures/picture-grid"
import { useFirstSorted } from "@/pages/show/pictures/sort/sort-lists"
import { SortSection } from "@/pages/show/pictures/sort/sort-section"
import { useNearness } from "@/pages/show/pictures/use-nearness"
import { useTurns } from "@/pages/show/pictures/use-turns"
import { useTexts } from "@/texts"

const loadSheet = () => import("@/pages/show/pictures/add-pictures-sheet")
const AddPicturesSheet = lazy(loadSheet)
const sheetCode = onceLoaded(loadSheet)
const loadSortSheet = () => import("@/pages/show/pictures/sort/sort-sheet")
const SortSheet = lazy(loadSortSheet)
const sortSheetCode = onceLoaded(loadSortSheet)

/** While Google does not answer, the server looks again when somebody who is here asks. */
const ASK_GOOGLE_MS = 60_000
const isStuckAtGoogle = (sort: PictureSortDto | null | undefined) =>
  sort?.state === "google" ||
  sort?.trouble?.kind === "google" ||
  sort?.trouble?.kind === "key"

/**
 * The pictures of a show: what its people took themselves, and the albums that stay in Google Drive, with posters,
 * costumes and the photos of the evening.
 */
export default function PicturesPage() {
  const t = useTexts("pictures")
  const words = t.pictures
  const { spaceId, space, canManage, error, refetch } = useSpaceRoute()
  const { memberId } = useSession()
  const shelf = useListPicturesQuery(spaceId, { skip: !spaceId })
  const backstage = useBackstage(spaceId)
  const people = useListSpaceMembersQuery(spaceId, {
    skip: !space || canManage,
  })
  const [asksGoogle, setAsksGoogle] = useState(false)
  const sorting = useGetSortQuery(
    { sid: spaceId, look: "visit" },
    {
      skip: !spaceId,
      pollingInterval: asksGoogle ? ASK_GOOGLE_MS : 0,
      skipPollingIfUnfocused: true,
    }
  )
  const sort = sorting.data?.sort ?? null
  if (asksGoogle !== isStuckAtGoogle(sort)) setAsksGoogle(!asksGoogle)
  // Whom to ask and the sorting stand over the albums and would push them down.
  const [mustBeSince] = useState(() => sortedSince(spaceId))
  const isFromBefore = (sorting.fulfilledTimeStamp ?? 0) < mustBeSince
  const { waits } = useShortWait(
    people.isLoading || sorting.isLoading || isFromBefore
  )
  const isOver = useShowOver(space)
  const albums = shelf.data?.albums ?? []
  const { view, setView } = useViewParams()
  const [added, setAdded] = useState<Added | null>(null)
  const parts = canManage ? stillThere(added, albums) : []
  const boxIn = added && placeOf(added, parts)
  const turns = useTurns(parts.map(({ albumId }) => albumId))
  const { round, lookAgain } = useLookAgain()
  const box = useRef<HTMLDivElement>(null)
  /** Something was added from the menu of an album: the reader goes on with what became of it. */
  const isAddedHere = useRef(false)

  /** `count`: each opening starts anew, and it stays to close with its animation. */
  const [sheet, setSheet] = useState<{
    open: boolean
    count: number
    into: PictureAlbumDto | null
    isToSort: boolean
  }>({ open: false, count: 0, into: null, isToSort: false })
  const openSheet = (into: PictureAlbumDto | null, isToSort = false) =>
    sheetCode.open(() => {
      isAddedHere.current = false
      setSheet(({ count }) => ({
        open: true,
        count: count + 1,
        into,
        isToSort,
      }))
    })
  const into = albums.find(({ id }) => id === sheet.into?.id)

  /** `album`: what it starts with. null: it is there already and gets changed. */
  const [sortSheet, setSortSheet] = useState<{
    open: boolean
    count: number
    album: PictureAlbumDto | null
  }>({ open: false, count: 0, album: null })
  const openSortSheet = (album: PictureAlbumDto | null) =>
    sortSheetCode.open(() => {
      isStarted.current = false
      setSortSheet(({ count }) => ({ open: true, count: count + 1, album }))
    })
  const sortHeading = useRef<HTMLHeadingElement>(null)
  const isStarted = useRef(false)

  const hasAlbums = albums.length > 0
  const hasPictures = hasAlbums || backstage.pictures.length > 0
  useEffect(() => {
    if (hasPictures) dockCode.loadAhead()
  }, [hasPictures])
  useEffect(() => {
    if (!canManage) return
    sheetCode.loadAhead()
    sortSheetCode.loadAhead()
  }, [canManage])

  // Not in the sheet: it goes while the person still chooses, and the field with it.
  const { choose, fields } = usePicturesToCamera(spaceId)
  const heading = useRef<HTMLHeadingElement>(null)
  useFocusAfterRemoval(albums.length, heading)
  const admins = adminsBut(memberId, people.data ?? [])

  const addedBox = space && shelf.data && added && parts.length > 0 && (
    <AddedBox
      key={added.undoId}
      box={box}
      spaceId={spaceId}
      showName={space.name}
      added={added}
      parts={parts}
      shelf={shelf.data}
      isSorted={parts.some(
        ({ albumId, driveIds }) =>
          sort?.albumIds.includes(albumId) &&
          // Taken out of an album that was there before, single pictures come back with their answers.
          (!driveIds ||
            driveIds.length ===
              albums.find(({ id }) => id === albumId)?.files.length)
      )}
      turns={turns}
      round={round}
      onLookAgain={lookAgain}
      onUndone={() => {
        setAdded(null)
        heading.current?.focus({ preventScroll: true })
      }}
    />
  )
  return (
    <QueryState
      isLoading={
        (!space && !error) || shelf.isLoading || backstage.isLoading || waits
      }
      isError={
        error !== undefined || shelf.isError || backstage.error !== undefined
      }
      hasData={
        space !== undefined &&
        shelf.data !== undefined &&
        backstage.dto !== undefined &&
        !waits
      }
      what={words.what}
      onRetry={() => {
        void refetch()
        void shelf.refetch()
        void backstage.refetch()
      }}
      skeleton={
        <div className="grid gap-6" aria-busy="true">
          <Skeleton className="h-10 w-32" />
          <GreySquares count={12} />
        </div>
      }
    >
      <section>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h2
            ref={heading}
            tabIndex={-1}
            className="font-poster text-section outline-none"
          >
            {t.common.pages.pictures}
          </h2>
          {/* Also over an empty tab: always at the same place. */}
          {canManage && (
            <Button
              variant={isOver || sort?.state === "open" ? "outline" : "default"}
              onClick={() => openSheet(null)}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {words.add}
            </Button>
          )}
        </div>
        {!boxIn && addedBox}
        {space && shelf.data && backstage.dto && (
          <Albums
            space={space}
            backstage={{ ...backstage, dto: backstage.dto }}
            shelf={shelf.data}
            sort={sort}
            sortHeading={sortHeading}
            admins={admins}
            heading={heading}
            boxIn={boxIn}
            box={addedBox}
            turns={turns}
            round={round}
            onAddHere={openSheet}
            onSort={openSortSheet}
          />
        )}
      </section>
      {fields}
      {canManage && shelf.data && sheet.count > 0 && (
        <Suspense>
          <AddPicturesSheet
            key={sheet.count}
            spaceId={spaceId}
            shelf={shelf.data}
            into={into ?? sheet.into}
            isIntoGone={sheet.into !== null && !into}
            isOver={isOver}
            isToSort={sheet.isToSort}
            open={sheet.open}
            onOpenChange={(open) => setSheet((now) => ({ ...now, open }))}
            finalFocus={() => {
              if (!isAddedHere.current || !box.current) return null
              // Given to the dialog, it would go to the first button in there, which can go again.
              box.current.focus()
              return false
            }}
            onChoosePhone={
              backstage.dto?.mayAdd ? () => choose("files") : undefined
            }
            onAdded={(changed) => {
              isAddedHere.current = sheet.into !== null
              const now = addedOf(changed, albums, sheet.into?.id ?? null)
              setAdded(now)
              // A new album would not be on the page while it shows one of the others.
              if (view.album && !placeOf(now, now.albums))
                setView({ album: null })
            }}
          />
        </Suspense>
      )}
      {canManage && shelf.data && sortSheet.count > 0 && (
        <Suspense>
          <SortSheet
            key={sortSheet.count}
            spaceId={spaceId}
            albumId={sortSheet.album?.id ?? null}
            sort={sortSheet.album ? null : sort}
            canRead={!sortSheet.album?.folder || shelf.data.listsFolders}
            open={sortSheet.open}
            onOpenChange={(open) => setSortSheet((now) => ({ ...now, open }))}
            onStarted={() => {
              isStarted.current = true
              // On the page of one album it would not be there.
              if (view.album) setView({ album: null })
            }}
            onAddPictures={() => openSheet(null, true)}
            // What comes next stands there: the message to the others.
            finalFocus={() => (isStarted.current ? sortHeading.current : null)}
          />
        </Suspense>
      )}
    </QueryState>
  )
}

/** `?album=`: the pictures that were sorted, or those of the people themselves, instead of an album. */
const SORTED = "chosen"
const BACKSTAGE = "backstage"

function Albums({
  space,
  backstage: { dto, pictures, before },
  shelf,
  sort,
  sortHeading,
  admins,
  heading,
  boxIn,
  box,
  turns: { mayAsk, onNear, onAnswered },
  round,
  onAddHere,
  onSort,
}: {
  space: SpaceDto
  backstage: Omit<ReturnType<typeof useBackstage>, "dto"> & {
    dto: BackstageDto
  }
  shelf: ShowPicturesDto
  sort: PictureSortDto | null
  sortHeading: RefObject<HTMLHeadingElement | null>
  admins: string[]
  heading: RefObject<HTMLElement | null>
  /** The album in which the box stands. null: over all of them. */
  boxIn: string | null
  box: ReactNode
  turns: ReturnType<typeof useTurns>
  round: number
  onAddHere: (album: PictureAlbumDto) => void
  onSort: (album: PictureAlbumDto | null) => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures
  const { memberId } = useSession()
  const { canManage } = space
  const { albums } = shelf
  const { view, setView } = useViewParams()
  const watch = useNearness()

  const isSorted = view.album === SORTED
  const one = albums.find(({ id }) => id === view.album)
  const isBackstage = view.album === BACKSTAGE
  /** Alone it stands open under its row. Beside anything else it has a page of its own. */
  const isOnlyBackstage = isBackstage && (albums.length > 0 || sort !== null)
  const isGone =
    view.album !== undefined && !isBackstage && !(isSorted ? sort : one)
  const isOnlySorted = isSorted && !isGone
  const onlyId = isOnlySorted ? SORTED : isOnlyBackstage ? BACKSTAGE : one?.id
  const shown = isOnlySorted || isOnlyBackstage ? [] : one ? [one] : albums
  const hasBackstage =
    dto.mayAdd || pictures.length > 0 || dto.pictures.length > 0

  const [editSort] = useEditSortMutation()
  const addToSort = async (album: PictureAlbumDto) => {
    const edit = (body: EditSortInput) =>
      editSort({ sid: space.id, body }).unwrap()
    // Pictures that wait to be sorted, and nobody may: that is not what somebody presses this for.
    const wasStopped = sort?.state === "stopped"
    try {
      await edit({
        addAlbumId: album.id,
        ...(wasStopped && { isStopped: false }),
      })
      notify.undo(t.sort.added, () =>
        edit({
          dropAlbumId: album.id,
          ...(wasStopped && { isStopped: true }),
        }).catch((error) => notify.failed(error, t.sort.notMore))
      )
    } catch (error) {
      notify.failed(error, t.sort.notMore, {
        retry: () => void addToSort(album),
      })
    }
  }

  // "See all" and "All albums" go with what they were pressed on. The keyboard goes on with the first picture that is
  // new, or from the heading.
  const list = useRef<HTMLDivElement>(null)
  const isBack = useNavigationType() === "POP"
  const lastOne = useRef(onlyId)
  const firstSorted = useFirstSorted()
  const goOn = useEffectEvent(() => {
    if (isBack || document.activeElement !== document.body) return
    const [isNew] = onlyId
      ? [...list.current!.querySelectorAll<HTMLElement>("[data-docks]")].slice(
          isOnlySorted ? firstSorted : FIRST
        )
      : []
    ;(isNew ?? heading.current)?.focus({ preventScroll: true })
  })
  useEffect(() => {
    if (lastOne.current === onlyId) return
    lastOne.current = onlyId
    goOn()
  }, [onlyId])

  return (
    <>
      {isGone && (
        <p role="status" className="mt-4 rounded-lg bg-muted p-4 text-sm">
          {t.problems[isSorted ? "sort/gone" : "album/gone"]}
        </p>
      )}
      {(isOnlySorted ||
        isOnlyBackstage ||
        (one && (albums.length > 1 || sort || hasBackstage))) && (
        <Link
          to={{ search: "" }}
          state={BY_TAB}
          preventScrollReset
          className="mt-4 -ml-1 inline-flex min-h-8 items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          {words.album.all}
        </Link>
      )}
      {isOnlyBackstage && (
        <div className="mt-2">
          {/* As the row, so that the button stays where it was. */}
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h3 className="text-lg leading-snug font-semibold">
              {t.backstage.name}
            </h3>
            {dto.mayAdd && <TakeButton spaceId={space.id} />}
          </div>
          <BackstageAlbum space={space} dto={dto} isOnly={false} />
        </div>
      )}
      <div ref={list}>
        {sort && (isOnlySorted || !onlyId) && (
          <div className="mt-6">
            <SortSection
              ref={sortHeading}
              space={space}
              sort={sort}
              shelf={shelf}
              admins={admins}
              isWhole={isOnlySorted}
              round={round}
              onEdit={() => onSort(null)}
              onRemoved={() => {
                if (isSorted) setView({ album: null, only: null })
                return heading.current
              }}
            />
          </div>
        )}
        {!onlyId && (hasBackstage || before.length > 0) && (
          <div className={cn("mb-6 grid gap-2", sort ? "mt-8" : "mt-4")}>
            <BackstageRow
              about={{
                spaceId: space.id,
                count: dto.pictures.length,
                pictures: dto.pictures.map((one) => ({
                  ...one,
                  isOwn: one.by !== null && one.by === memberId,
                })),
                paused: dto.paused,
                mayAdd: dto.mayAdd,
                wantsStage: dto.wantsStage,
              }}
              ink={space.cover.ink}
            />
            {dto.before && before.length > 0 && (
              <BeforeRow
                spaceId={space.id}
                before={dto.before}
                pictures={before}
              />
            )}
          </div>
        )}
        {albums.length === 0 &&
          !sort &&
          (hasBackstage ? (
            <BackstageAlbum space={space} dto={dto} isOnly />
          ) : (
            <EmptyState
              kind={canManage ? "first-run" : "waiting"}
              title={words.empty}
              description={canManage ? words.emptyHowTo : words.emptyWhy}
            />
          ))}
        {/* Whom to ask about the albums. */}
        {!canManage && shown.length > 0 && (
          <p className="mt-4 max-w-prose text-sm text-pretty text-muted-foreground">
            {words.hint({ names: admins })}
          </p>
        )}
        {shown.length > 0 && (
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-10">
            {shown.map((album) => (
              <AlbumSection
                key={album.id}
                spaceId={space.id}
                showName={space.name}
                album={album}
                shelf={shelf}
                canManage={canManage}
                admins={admins}
                isWhole={albums.length === 1 || one !== undefined}
                box={album.id === boxIn && box}
                mayAsk={mayAsk.includes(album.id)}
                watch={watch}
                round={round}
                onNear={onNear}
                onAnswered={onAnswered}
                onAddHere={onAddHere}
                sort={sort}
                onSort={() => (sort ? void addToSort(album) : onSort(album))}
                // Its address would lead nowhere.
                onRemoved={() => one && setView({ album: null })}
              />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

/** Counts up when it is worth looking again: somebody comes back, from Google Drive perhaps, or the network does. */
function useLookAgain() {
  const [round, setRound] = useState(0)
  const lookAgain = () => setRound((now) => now + 1)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") setRound((now) => now + 1)
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [])
  const isOnline = useOnline()
  const wasOnline = useRef(isOnline)
  const cameBack = useEffectEvent(lookAgain)
  useEffect(() => {
    if (isOnline && !wasOnline.current) cameBack()
    wasOnline.current = isOnline
  }, [isOnline])
  return { round, lookAgain }
}
