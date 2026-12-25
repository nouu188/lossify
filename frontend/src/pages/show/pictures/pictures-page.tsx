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

import { useListPicturesQuery } from "@/app/api/endpoints/pictures"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { EmptyState } from "@/components/states/empty-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type {
  PictureAlbumDto,
  ShowPicturesDto,
  SpaceDto,
} from "@/contracts/api"
import { dockCode } from "@/features/pictures/dock-context"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useOnline } from "@/hooks/use-online"
import { useShortWait } from "@/hooks/use-short-wait"
import { useShowOver } from "@/hooks/use-show-over"
import { BY_TAB, useViewParams } from "@/hooks/use-view-params"
import { adminsBut } from "@/lib/names"
import { onceLoaded } from "@/lib/once-loaded"
import {
  addedOf,
  placeOf,
  stillThere,
  type Added,
} from "@/pages/show/pictures/added"
import { AddedBox } from "@/pages/show/pictures/added-box"
import { AlbumSection, FIRST } from "@/pages/show/pictures/album-section"
import { GreySquares } from "@/pages/show/pictures/picture-grid"
import { useNearness } from "@/pages/show/pictures/use-nearness"
import { useTurns } from "@/pages/show/pictures/use-turns"
import { useTexts } from "@/texts"

const loadSheet = () => import("@/pages/show/pictures/add-pictures-sheet")
const AddPicturesSheet = lazy(loadSheet)
const sheetCode = onceLoaded(loadSheet)

/** The pictures of a show: posters, costumes, the photos of the evening. They stay in Google Drive. */
export default function PicturesPage() {
  const t = useTexts("pictures")
  const words = t.pictures
  const { spaceId, space, canManage, error, refetch } = useSpaceRoute()
  const { memberId } = useSession()
  const shelf = useListPicturesQuery(spaceId, { skip: !spaceId })
  const people = useListSpaceMembersQuery(spaceId, {
    skip: !space || canManage,
  })
  // Whom to ask stands over the albums and would push them down.
  const { waits } = useShortWait(people.isLoading)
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
  }>({ open: false, count: 0, into: null })
  const openSheet = (into: PictureAlbumDto | null) =>
    sheetCode.open(() => {
      isAddedHere.current = false
      setSheet(({ count }) => ({ open: true, count: count + 1, into }))
    })
  const into = albums.find(({ id }) => id === sheet.into?.id)

  const hasAlbums = albums.length > 0
  useEffect(() => {
    if (hasAlbums) dockCode.loadAhead()
  }, [hasAlbums])
  useEffect(() => {
    if (canManage) sheetCode.loadAhead()
  }, [canManage])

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
      isLoading={(!space && !error) || shelf.isLoading || waits}
      isError={error !== undefined || shelf.isError}
      hasData={space !== undefined && shelf.data !== undefined && !waits}
      what={words.what}
      onRetry={() => {
        void refetch()
        void shelf.refetch()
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
              variant={isOver ? "outline" : "default"}
              onClick={() => openSheet(null)}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {words.add}
            </Button>
          )}
        </div>
        {!boxIn && addedBox}
        {albums.length === 0 ? (
          <EmptyState
            kind={canManage ? "first-run" : "waiting"}
            title={words.empty}
            description={canManage ? words.emptyHowTo : words.emptyWhy}
          />
        ) : (
          space &&
          shelf.data && (
            <Albums
              space={space}
              shelf={shelf.data}
              admins={admins}
              heading={heading}
              boxIn={boxIn}
              box={addedBox}
              turns={turns}
              round={round}
              onAddHere={openSheet}
            />
          )
        )}
      </section>
      {canManage && shelf.data && sheet.count > 0 && (
        <Suspense>
          <AddPicturesSheet
            key={sheet.count}
            spaceId={spaceId}
            shelf={shelf.data}
            into={into ?? sheet.into}
            isIntoGone={sheet.into !== null && !into}
            isOver={isOver}
            open={sheet.open}
            onOpenChange={(open) => setSheet((now) => ({ ...now, open }))}
            finalFocus={() => {
              if (!isAddedHere.current || !box.current) return null
              // Given to the dialog, it would go to the first button in there, which can go again.
              box.current.focus()
              return false
            }}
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
    </QueryState>
  )
}

function Albums({
  space,
  shelf,
  admins,
  heading,
  boxIn,
  box,
  turns: { mayAsk, onNear, onAnswered },
  round,
  onAddHere,
}: {
  space: SpaceDto
  shelf: ShowPicturesDto
  admins: string[]
  heading: RefObject<HTMLElement | null>
  /** The album in which the box stands. null: over all of them. */
  boxIn: string | null
  box: ReactNode
  turns: ReturnType<typeof useTurns>
  round: number
  onAddHere: (album: PictureAlbumDto) => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures
  const { canManage } = space
  const { albums } = shelf
  const { view, setView } = useViewParams()
  const watch = useNearness()

  const one = albums.find(({ id }) => id === view.album)
  const isGone = view.album !== undefined && !one
  const shown = one ? [one] : albums

  // "See all" and "All albums" go with what they were pressed on. The keyboard goes on with the first picture that is
  // new, or from the heading.
  const list = useRef<HTMLDivElement>(null)
  const isBack = useNavigationType() === "POP"
  const lastOne = useRef(one?.id)
  const goOn = useEffectEvent(() => {
    if (isBack || document.activeElement !== document.body) return
    const [isNew] = one
      ? [...list.current!.querySelectorAll<HTMLElement>("[data-docks]")].slice(
          FIRST
        )
      : []
    ;(isNew ?? heading.current)?.focus({ preventScroll: true })
  })
  useEffect(() => {
    if (lastOne.current === one?.id) return
    lastOne.current = one?.id
    goOn()
  }, [one?.id])

  return (
    <>
      {!canManage && (
        <p className="mt-2 max-w-prose text-sm text-pretty text-muted-foreground">
          {words.hint({ names: admins })}
        </p>
      )}
      {isGone && (
        <p role="status" className="mt-4 rounded-lg bg-muted p-4 text-sm">
          {t.problems["album/gone"]}
        </p>
      )}
      {one && albums.length > 1 && (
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
      <div ref={list} className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-10">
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
            // Its address would lead nowhere.
            onRemoved={() => one && setView({ album: null })}
          />
        ))}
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
