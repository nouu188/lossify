import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Flag,
  Maximize2,
  Trash2,
  X,
} from "lucide-react"
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import {
  useLocation,
  useMatches,
  useNavigationType,
  type UIMatch,
} from "react-router-dom"

import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { InkScope } from "@/components/shared/ink-scope"
import { LiveRegion } from "@/components/states/live-region"
import type { BackstageDto } from "@/contracts/api"
import { drivePicture } from "@/contracts/links"
import {
  BackstageChoice,
  RemoveBackstage,
  TakeBackstage,
} from "@/features/backstage/picture-actions"
import { sayGone } from "@/features/backstage/use-remove"
import { canKeepIn, useWordsOf } from "@/features/backstage/use-backstage"
import { useSharpAddress } from "@/features/backstage/use-sharp-address"
import {
  focusOpener,
  openerOfDock,
  usePictureDock,
  type Docked,
} from "@/features/pictures/dock-context"
import { openInDrive, pageOf } from "@/features/pictures/drive-page"
import { IconButton } from "@/features/pictures/icon-button"
import { LostPicture } from "@/features/pictures/lost-picture"
import { useOverEntry } from "@/features/pictures/over-entry"
import {
  pictureName,
  SHARP_PX,
  SMALL_PX,
  withoutEnding,
} from "@/features/pictures/picture-file"
import { Layers, type FramedPicture } from "@/features/pictures/picture-frame"
import { PictureFull } from "@/features/pictures/picture-full"
import { TakeAlong } from "@/features/pictures/take-along"
import { useDockedPictures } from "@/features/pictures/use-docked-pictures"
import { usePageVoice } from "@/features/pictures/use-page-voice"
import { useSharp } from "@/features/pictures/use-sharp"
import { useSwipe } from "@/features/pictures/use-swipe"
import { useMediaQuery } from "@/hooks/use-media-query"
import { chatLinks } from "@/lib/chat-links"
import { buildRemovalRequest } from "@/lib/chat-messages"
import { downloadOriginals } from "@/lib/originals"
import { sendMessage } from "@/lib/send-message"
import type { Direction } from "@/lib/swipe"
import { cn } from "@/lib/utils"
import { loadLists } from "@/pages/show/pictures/shown-pictures"
import { MovePicture } from "@/pages/show/pictures/sort/move-picture"
import type { Picture } from "@/pages/show/pictures/use-album-pictures"
import { useTakeOff } from "@/pages/show/pictures/use-take-off"
import { useTexts } from "@/texts"

/** `?album=` for the pictures that were sorted together. */
const SORTED = "chosen"

/** `--duration-base`: how long it takes to go. */
const LEAVE_MS = 180

interface Place {
  /** The page takes the whole phone screen: no bar at the bottom of it. */
  isFocus: boolean
  /** The page has no room for it, or something else stands at its place. */
  isHidden: boolean
}

/**
 * One picture that stays while the reader goes on using the page: across the bottom of a phone, a window in the corner
 * from md, a column beside the page from lg. DESIGN.md says where it folds and how it lives with its neighbours.
 */
export function PictureDock(place: Place) {
  const { docked } = usePictureDock()
  // Stays a moment longer, to go down again the way it came.
  const [shown, setShown] = useState(docked)
  if (docked && docked !== shown) setShown(docked)
  useEffect(() => {
    if (docked || !shown) return
    const timer = setTimeout(() => setShown(null), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [docked, shown])
  if (!shown) return null
  return <Dock docked={shown} isLeaving={docked === null} {...place} />
}

const framedInDrive = ({ driveId, type }: Picture): FramedPicture => ({
  id: driveId,
  small: drivePicture(driveId, SMALL_PX),
  sharp: drivePicture(driveId, SHARP_PX),
  mark: type === "video" || type === "pdf" ? type : undefined,
})

function Dock({
  docked,
  isLeaving,
  isFocus,
  isHidden,
}: { docked: Docked; isLeaving: boolean } & Place) {
  const { change, close, end, setDrawn, isColumn } = usePictureDock()
  const { over, put, leave } = useOverEntry()
  const {
    space,
    album,
    sort,
    only,
    backstage,
    pictures,
    isSheet,
    name,
    title,
    isGone,
  } = useDockedPictures(docked)
  const t = useTexts("pictures")
  const { workspaceId } = useSession()
  const { spaceId } = docked
  const { takeOffPicture, hidePicture } = useTakeOff(spaceId)
  /** On a phone on its side there is room for the bar only. */
  const isLow = useMediaQuery("(width < 64rem) and (height < 30rem)")

  // Somebody may take away the picture that is open: the next one comes to its place, or else the last one.
  const found = pictures.findIndex(
    ({ driveId }) => driveId === (docked.driveId ?? pictures[0].driveId)
  )
  const [lastAt, setLastAt] = useState(0)
  if (found !== -1 && found !== lastAt) setLastAt(found)
  const at = found !== -1 ? found : Math.min(lastAt, pictures.length - 1)
  const picture: Picture | undefined = pictures[at]

  const matches = useMatches() as UIMatch<unknown>[]
  const here = matches.at(-1)
  const isOver =
    isGone ||
    here?.params.spaceId !== docked.spaceId ||
    (space !== undefined && space.workspaceId !== workspaceId)
  const isFull = over === "full" && !isLeaving

  const stop = useEffectEvent(() => {
    end()
    if (isFull) leave()
  })
  useEffect(() => {
    if (isOver) stop()
  }, [isOver])

  // From song to song: the sheet music goes along.
  const songHere = isSheet ? here?.params.songId : undefined
  const isOtherSong =
    songHere !== undefined &&
    "songId" in docked.from &&
    docked.from.songId !== songHere
  const goAlong = useEffectEvent(() => {
    if (songHere) change({ from: { songId: songHere }, driveId: null })
  })
  useEffect(() => {
    if (isOtherSong) goAlong()
  }, [isOtherSong])

  const isStray = found === -1 && picture !== undefined
  const settle = useEffectEvent(() => {
    const { from, driveId } = docked
    // Out of the kept ones it is not gone.
    if (isFull && driveId && "backstage" in from && !from.only) sayGone(driveId)
    change({ driveId: picture?.driveId ?? null })
  })
  useEffect(() => {
    if (isStray) settle()
  }, [isStray])

  const { key, pathname } = useLocation()
  const arrival = useNavigationType()
  const last = useRef({ key, page: here?.id, over })
  const arrive = useEffectEvent(() => {
    const before = last.current
    last.current = { key, page: here?.id, over }
    if (before.key === key) return
    // Below lg people press Back to get the picture out of the way.
    if (arrival === "POP" && before.over === "dock" && !over) {
      if (isColumn) return
      focusOpener()
      end()
    } else if (over) change({ folded: false })
    // Open it would lie on what another page is for. From one song to the next nothing changes.
    else if (!isColumn && before.page !== here?.id) change({ folded: true })
  })
  useEffect(() => arrive(), [key])

  // A picture that was moved to another list stays where it is until they go back to the page.
  const dispatch = useAppDispatch()
  const hasMoved = useRef(false)
  const follow = useEffectEvent(() => {
    if (hasMoved.current) dispatch(loadLists(spaceId))
    hasMoved.current = false
  })
  useEffect(() => {
    if (!isFull) follow()
  }, [isFull])

  const isDrawn = !isHidden && !isLeaving && !isOver && picture !== undefined
  useLayoutEffect(() => {
    setDrawn(isDrawn)
    return () => setDrawn(false)
  }, [isDrawn, setDrawn])

  if (!picture || (!isDrawn && !isLeaving)) return null

  const { driveId, answer } = picture
  /** Pictures that lie in Google Drive. Backstage pictures have their own bin. */
  const isInShow = !isSheet && !picture.backstage
  const source = album?.id ?? SORTED
  const remove = () => {
    // Out of its album only where nothing else shows it.
    if (album && !album.folder && sort !== undefined)
      if (!sort?.albumIds.includes(album.id))
        return takeOffPicture(album, driveId, { title })
    return hidePicture(driveId, { from: source, title })
  }
  const askToRemove = () =>
    sendMessage(
      buildRemovalRequest(t, {
        showName: space?.name ?? "",
        link: chatLinks.picture(spaceId, source, driveId),
      })
    )
  return (
    <InkScope ink={space?.cover.ink} className="contents">
      <Shown
        docked={docked}
        pictures={pictures}
        at={at}
        name={name}
        title={title}
        showName={space?.name ?? ""}
        backstage={backstage}
        canManage={space?.canManage ?? false}
        isSheet={isSheet}
        isLeaving={isLeaving}
        isFocus={isFocus}
        isLow={isLow}
        isFull={isFull}
        isWhole={!isColumn && pathname.endsWith("/pictures")}
        onAt={(next) => change({ driveId: pictures[next].driveId })}
        onFull={() => void put("full")}
        onLeaveFull={leave}
        onClose={close}
        onRemove={
          isInShow && space?.canManage ? () => void remove() : undefined
        }
        onAskToRemove={
          isInShow && space && !space.canManage
            ? () => void askToRemove()
            : undefined
        }
        isSorted={only !== null}
        move={
          space?.canManage &&
          answer && (
            <MovePicture
              spaceId={spaceId}
              driveId={driveId}
              answer={answer}
              onMoved={() => (hasMoved.current = true)}
            />
          )
        }
      />
    </InkScope>
  )
}

function Shown({
  docked,
  pictures,
  at,
  name,
  title,
  showName,
  backstage,
  canManage,
  isSheet,
  isLeaving,
  isFocus,
  isLow,
  isFull,
  isWhole,
  onAt,
  onFull,
  onLeaveFull,
  onClose,
  onRemove,
  onAskToRemove,
  isSorted,
  move,
}: {
  docked: Docked
  pictures: Picture[]
  at: number
  name: string | null
  title: string
  showName: string
  /** The pictures are backstage pictures. */
  backstage: BackstageDto | undefined
  canManage: boolean
  isSheet: boolean
  isLeaving: boolean
  isFocus: boolean
  isLow: boolean
  isFull: boolean
  /** Somebody looks for a picture: it stands whole. Elsewhere they read it: as wide as the dock. */
  isWhole: boolean
  onAt: (at: number) => void
  onFull: () => void
  onLeaveFull: () => void
  onClose: () => void
  onRemove?: () => void
  /** For those who cannot do it themselves. */
  onAskToRemove?: () => void
  /** From one of the lists of pictures that were sorted together. */
  isSorted: boolean
  /** To another one of them. */
  move?: ReactNode
}) {
  const { pictures: t, music, sort, common } = useTexts("pictures")
  const isWide = useMediaQuery("(width >= 48rem)")
  const { change, isColumn } = usePictureDock()
  const { folded, opened } = docked
  const picture = pictures[at]
  const { driveId, backstage: own } = picture
  const sharpOf = useSharpAddress(own)
  const wordsOf = useWordsOf()
  const framed = (one: Picture): FramedPicture =>
    one.backstage
      ? {
          id: one.driveId,
          small: one.backstage.small,
          sharp: sharpOf(one.backstage),
        }
      : framedInDrive(one)
  const frame = framed(picture)
  const sharp = useSharp(driveId, frame.sharp)
  const button = useRef<HTMLButtonElement>(null)
  const words = useRef<HTMLButtonElement>(null)
  const dock = useRef<HTMLElement>(null)
  const place = useRef<HTMLDivElement>(null)
  /** Only the bar: folded, or nothing else fits. */
  const isBar = (folded && !isColumn) || isLow

  const isMany = pictures.length > 1
  const counted = { at: at + 1, all: pictures.length }
  const file = own
    ? wordsOf(own).spoken
    : picture.name && withoutEnding(picture.name)
  /** Of one there is nothing to count. */
  const single = isSheet ? music.sheet : t.dock.single
  const spoken = [isMany ? t.tile.place(counted) : single, file, name].filter(
    Boolean
  )
  const said = usePageVoice(spoken.slice(0, -1).join(", "))
  const canOpenFull = !frame.mark
  const label = `${spoken.join(", ")}. ${canOpenFull ? t.dock.full : frame.mark === "video" ? t.dock.openVideo : t.dock.openPdf}`

  const focusPicture = useEffectEvent(() =>
    (isBar ? words : button).current?.focus({ preventScroll: true })
  )
  useEffect(() => focusPicture(), [opened])

  // What is open stays in view between the strip of tabs and the dock. Turning to another song starts at its top.
  const isBehind = isFull || isLeaving
  const lastKept = useRef<{
    driveId: string
    isBar: boolean
    opened: number
  }>(undefined)
  const keepInView = useEffectEvent(() => {
    const before = lastKept.current
    lastKept.current = { driveId, isBar, opened }
    const isOpened = before?.opened !== opened
    // The same picture, back from the whole screen: the page stays where the reader has scrolled it to.
    if (!isOpened && before.driveId === driveId && before.isBar === isBar)
      return
    if (!isSheet || isOpened)
      openerOfDock()?.scrollIntoView({ block: "nearest" })
  })
  useEffect(() => {
    if (isBehind) return
    const frame = requestAnimationFrame(() => keepInView())
    return () => cancelAnimationFrame(frame)
  }, [driveId, isBar, isBehind, opened])

  // Read from its top. The next one is on its way before somebody asks.
  const next = pictures[at + 1] && framed(pictures[at + 1]).sharp
  useEffect(() => {
    place.current?.scrollTo(0, 0)
  }, [driveId])
  useEffect(() => {
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean }
    }
    if (!next || !sharp.isHere || connection?.saveData) return
    const ahead = new Image()
    ahead.crossOrigin = "anonymous"
    ahead.referrerPolicy = "no-referrer"
    ahead.src = next
  }, [next, sharp.isHere])

  const turn = (direction: Direction) => {
    if (pictures[at + direction]) onAt(at + direction)
  }
  const tap = () => (canOpenFull ? onFull() : openInDrive(picture))
  const leave = () => {
    focusOpener()
    // Below lg this waits for Back.
    onClose()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") turn(-1)
    else if (event.key === "ArrowRight") turn(1)
    else if (event.key === "Escape") leave()
    else return
    event.preventDefault()
    // The recording of a song listens to the same keys.
    event.stopPropagation()
  }
  const swipe = useSwipe(turn)

  const takeAlong = (isHere: boolean) =>
    own ? (
      <TakeBackstage picture={own} />
    ) : (
      <TakeAlong
        picture={picture}
        name={pictureName(isSorted ? title : showName, at + 1)}
        isHere={isHere}
        isSheet={isSheet}
        onOriginal={
          isSorted && isWide
            ? () => void downloadOriginals(docked.spaceId, [picture])
            : undefined
        }
      />
    )
  const firstPage = isSheet
    ? t.dock.onlyFirstOfSheet
    : frame.mark === "pdf"
      ? t.dock.onlyFirstOfPdf
      : null
  const note = firstPage && (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <p>{firstPage}</p>
      <a
        href={pageOf(picture)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-8 items-center gap-1.5 font-semibold text-foreground underline underline-offset-4 pointer-coarse:min-h-11"
      >
        <ExternalLink className="size-3.5" aria-hidden="true" />
        {isSheet ? music.openWholeSheet : t.dock.openPdf}
      </a>
    </div>
  )

  return (
    <>
      <aside
        ref={dock}
        aria-label={t.dock.region}
        // What makes room for it (index.css) lets go at once.
        data-slot={isLeaving ? undefined : "picture-dock"}
        data-folded={isBar || undefined}
        inert={isLeaving}
        onKeyDown={onKeyDown}
        className={cn(
          "fixed inset-x-0 z-30 flex flex-col border-t bg-popover text-popover-foreground print:hidden",
          isFocus
            ? "bottom-0 pb-[env(safe-area-inset-bottom)]"
            : "bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))]",
          "md:right-6 md:bottom-6 md:left-auto md:w-90 md:overflow-hidden md:rounded-2xl md:border md:pb-0 md:shadow-lg",
          "lg:sticky lg:top-0 lg:right-auto lg:bottom-auto lg:z-auto lg:h-svh lg:w-(--dock-beside) lg:shrink-0 lg:flex-col-reverse lg:justify-end lg:rounded-none lg:border-0 lg:border-l lg:bg-sidebar lg:shadow-none",
          isLeaving
            ? "animate-[dock-down_var(--duration-base)_var(--ease-standard)_forwards] lg:hidden"
            : "max-lg:animate-[dock-up_var(--duration-sheet)_var(--ease-sheet)]"
        )}
      >
        <div
          ref={place}
          inert={isBar}
          {...swipe}
          className={cn(
            // Without pan-y a swipe to the picture before makes the browser go back a page.
            "relative touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain bg-muted transition-[height] duration-(--duration-spring) ease-(--ease-spring) lg:h-auto lg:min-h-0",
            isBar ? "h-0" : "h-(--dock-picture)"
          )}
        >
          <div
            className={cn("grid", isWhole ? "h-full" : "min-h-full lg:min-h-0")}
          >
            {/* One button for all pictures, also for one that is lost: another one would drop the focus, and the arrow
                keys with it. */}
            <button
              ref={button}
              type="button"
              aria-label={
                sharp.isLost
                  ? `${t.tile.failed({ at: at + 1 })}. ${common.retry}`
                  : label
              }
              onClick={sharp.isLost ? sharp.retry : tap}
              className="relative col-start-1 row-start-1 block w-full focus-visible:-outline-offset-4"
            >
              {!sharp.isLost && (
                <Layers
                  key={sharp.round}
                  picture={frame}
                  fit={isWhole ? "whole" : "wide"}
                  onArrived={sharp.arrived}
                  onLost={sharp.lost}
                />
              )}
            </button>
            {sharp.isLost && (
              <LostPicture
                link={own ? undefined : pageOf(picture)}
                onRetry={sharp.retry}
                className="relative col-start-1 row-start-1 place-content-center justify-self-center lg:min-h-60"
              />
            )}
          </div>
          {canOpenFull && !sharp.isLost && (
            <span
              aria-hidden="true"
              className="pointer-events-none sticky bottom-0 block h-0"
            >
              <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-popover text-popover-foreground shadow-sm">
                <Maximize2 className="size-4" />
              </span>
            </span>
          )}
          {note && !sharp.isLost && <div className="px-4 py-3">{note}</div>}
        </div>
        <div className="@container/bar flex h-(--dock-bar) shrink-0 items-center pr-0.5 pl-4 lg:h-[calc(3.25rem+1px)] lg:border-b lg:pr-1.5">
          <Words
            ref={words}
            // The other button for the same is a few steps away, so this one is for the finger.
            onPress={
              isLow ? tap : isBar ? () => change({ folded: false }) : undefined
            }
            label={isLow ? label : undefined}
          >
            {isBar && (
              <img
                alt=""
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
                src={frame.small}
                className="mr-2.5 size-9 shrink-0 rounded-cover bg-muted object-cover"
              />
            )}
            <span className="grid min-w-0 flex-1 leading-tight">
              {/* With large text the number is worth more than the name. */}
              <span className="truncate text-sm font-semibold @max-[16rem]/bar:whitespace-normal">
                {isMany ? t.dock.place(counted) : single}
              </span>
              {(file || name) && (
                <span className="truncate text-xs text-muted-foreground @max-[16rem]/bar:hidden">
                  {own ? file : [file, name].filter(Boolean).join(", ")}
                </span>
              )}
            </span>
          </Words>
          {!isBar && takeAlong(sharp.isHere)}
          {isMany && !(folded && isBar) && (
            <>
              <IconButton
                label={t.dock.previous}
                isOff={at === 0}
                onClick={() => turn(-1)}
              >
                <ChevronLeft />
              </IconButton>
              <IconButton
                label={t.dock.next}
                isOff={at === pictures.length - 1}
                onClick={() => turn(1)}
              >
                <ChevronRight />
              </IconButton>
            </>
          )}
          {!isColumn && !isLow && (
            <IconButton
              label={folded ? t.dock.unfold : t.dock.fold}
              aria-expanded={!folded}
              onClick={() => change({ folded: !folded })}
              className="aria-expanded:bg-transparent"
            >
              {folded ? <ChevronUp /> : <ChevronDown />}
            </IconButton>
          )}
          <IconButton label={t.dock.close} onClick={leave}>
            <X />
          </IconButton>
        </div>
        <LiveRegion message={isFull ? "" : said} />
      </aside>
      {isFull && (
        <PictureFull
          items={pictures.map((one) => ({
            ...framed(one),
            ...(one.backstage
              ? wordsOf(one.backstage)
              : {
                  title: one.name ? withoutEnding(one.name) : title,
                  detail: one.name ? title : null,
                  link: pageOf(one),
                }),
          }))}
          at={at}
          onAt={onAt}
          onClose={onLeaveFull}
          tap={own ? "next" : "zoom"}
          finalFocus={() => (isBar ? words : button).current}
          actions={
            <>
              {own && <RemoveBackstage picture={own} canManage={canManage} />}
              {onRemove && (
                <IconButton label={t.dock.remove} onClick={onRemove}>
                  <Trash2 />
                </IconButton>
              )}
              {onAskToRemove && (
                <IconButton
                  label={sort.full.askToRemove}
                  onClick={onAskToRemove}
                >
                  <Flag />
                </IconButton>
              )}
              {takeAlong(true)}
              {!isSheet && !own && !frame.mark && (
                <IconButton
                  label={t.album.open}
                  nativeButton={false}
                  render={
                    <a
                      href={pageOf(picture)}
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                >
                  <ExternalLink />
                </IconButton>
              )}
            </>
          }
          choice={
            own &&
            (own.is === "refused" ||
              (canManage && backstage && canKeepIn(backstage))) && (
              <BackstageChoice picture={own} />
            )
          }
          end={move || note}
        />
      )}
    </>
  )
}

/** What is open. A part of it takes a press only while the picture itself is folded away. */
function Words({
  ref,
  onPress,
  label,
  children,
}: {
  ref: React.Ref<HTMLButtonElement>
  onPress?: () => void
  /** With it the keyboard can use it too. */
  label?: string
  children: React.ReactNode
}) {
  const className = "flex min-w-0 flex-1 items-center self-stretch text-left"
  if (!onPress) return <div className={className}>{children}</div>
  return (
    <button
      ref={ref}
      type="button"
      tabIndex={label ? undefined : -1}
      aria-label={label}
      onClick={onPress}
      className={className}
    >
      {children}
    </button>
  )
}
