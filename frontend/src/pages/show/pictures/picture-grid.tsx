import { ImageOff } from "lucide-react"
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from "react"

import { drivePicture } from "@/contracts/links"
import { usePictureDock } from "@/features/pictures/dock-context"
import { StillMark } from "@/features/pictures/still-mark"
import { SMALL_PX, withoutEnding } from "@/features/pictures/picture-file"
import { cn } from "@/lib/utils"
import type { Picture } from "@/pages/show/pictures/use-album-pictures"
import { useNearness, type Watch } from "@/pages/show/pictures/use-nearness"
import { useTexts } from "@/texts"

/** Up to here they stand whole: nobody recognises a poster by the square in its middle. */
const FEW = 3
/** A square has to stay near this long before its picture is asked for: a jump to the end passes hundreds. */
const REST_MS = 150
/** One that failed is asked for once more, not all of them in the same moment. */
const againIn = () => 2000 + Math.random() * 4000

const MANY_SQUARES =
  "grid grid-cols-3 gap-1 @2xl:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] @2xl:gap-2"

/** One row, as high as a square of it would be. All of them get narrower by the same part, so they stay equally high. */
const FEW_WHOLE =
  "flex h-(--row) gap-2 [--row:min(15rem,calc((100cqw-0.5rem*(var(--few)-1))/var(--few)))]"

type Result = "asked" | "loaded" | "failed"
/** What is known of the pictures that were asked for so far. */
export interface Loaded {
  failed: number
  /** Not one of them can be seen. */
  isClosed: boolean
}

/** The squares of an album. One stop for Tab, the arrow keys go on from there. */
export function PictureGrid({
  spaceId,
  albumId,
  pictures,
  shown = pictures.length,
  round,
  onLoaded,
}: {
  spaceId: string
  albumId: string
  /** All of the album, also those that are not drawn: "Picture 3 of 300". */
  pictures: Picture[]
  /** How many are drawn. */
  shown?: number
  /** Another one asks again for those that failed. */
  round: number
  onLoaded: (loaded: Loaded) => void
}) {
  const { docked, open, isDrawn } = usePictureDock()
  const watch = useNearness()
  const box = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState<string | null>(null)

  const isOpenHere =
    docked?.spaceId === spaceId &&
    "albumId" in docked.from &&
    docked.from.albumId === albumId
  const openId = isOpenHere ? (docked.driveId ?? pictures[0].driveId) : null
  const squares = pictures.slice(0, shown)
  const stop =
    [openId, focused].find(
      (id) => id !== null && squares.some((one) => one.driveId === id)
    ) ?? squares[0].driveId

  const results = useRef(new Map<string, Result>())
  const report = useCallback(
    (driveId: string, result: Result | null) => {
      if (result) results.current.set(driveId, result)
      else results.current.delete(driveId)
      const all = [...results.current.values()]
      const failed = all.filter((one) => one === "failed").length
      onLoaded({ failed, isClosed: failed > 0 && failed === all.length })
    },
    [onLoaded]
  )

  // Heard here and not in the squares: a new handler would draw a thousand of them again with each turn in the dock.
  const squareOf = ({ target }: { target: EventTarget }) =>
    (target as Element).closest<HTMLElement>("[data-docks]")
  const press = (event: MouseEvent) => {
    const square = squareOf(event)
    if (square)
      open(
        { spaceId, from: { albumId }, driveId: square.dataset.docks ?? null },
        square,
        { backCloses: true }
      )
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const tiles = [
      ...(box.current?.querySelectorAll<HTMLElement>("[data-docks]") ?? []),
    ]
    const at = tiles.indexOf(document.activeElement as HTMLElement)
    const firstTop = tiles[0]?.offsetTop
    const inRow = tiles.filter((tile) => tile.offsetTop === firstTop).length
    const to = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at - inRow,
      ArrowDown: at + inRow,
      Home: 0,
      End: tiles.length - 1,
    }[event.key]
    if (at === -1 || to === undefined) return
    event.preventDefault()
    tiles[to]?.focus()
  }

  const isWhole = pictures.length <= FEW
  return (
    <div className="@container">
      <div
        ref={box}
        onClick={press}
        onFocus={(event) => setFocused(squareOf(event)?.dataset.docks ?? null)}
        onKeyDown={onKeyDown}
        style={{ "--few": pictures.length } as CSSProperties}
        className={cn("relative", isWhole ? FEW_WHOLE : MANY_SQUARES)}
      >
        {squares.map((picture, i) => (
          <Tile
            key={picture.driveId}
            picture={picture}
            at={i + 1}
            all={pictures.length}
            isWhole={isWhole}
            isOpen={isDrawn && picture.driveId === openId}
            isStop={picture.driveId === stop}
            round={round}
            watch={watch}
            onResult={report}
          />
        ))}
      </div>
    </div>
  )
}

/** As much room as the pictures that are on their way will take. */
export function GreySquares({ count }: { count: number }) {
  return (
    <div className="@container" aria-hidden="true">
      <div className={MANY_SQUARES}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="aspect-square rounded-cover bg-muted" />
        ))}
      </div>
    </div>
  )
}

const Tile = memo(function Tile({
  picture: { driveId, name, type },
  at,
  all,
  isWhole,
  isOpen,
  isStop,
  round,
  watch,
  onResult,
}: {
  picture: Picture
  at: number
  all: number
  isWhole: boolean
  isOpen: boolean
  isStop: boolean
  round: number
  watch: Watch
  onResult: (driveId: string, result: Result | null) => void
}) {
  const { pictures: t } = useTexts("pictures")
  const tile = useRef<HTMLButtonElement>(null)
  const [isNear, setNear] = useState(false)
  const [is, setIs] = useState<
    "new" | "loaded" | "pausing" | "again" | "failed"
  >("new")
  const [seenRound, setSeenRound] = useState(round)
  if (seenRound !== round) {
    setSeenRound(round)
    if (is === "failed") setIs("new")
  }

  useEffect(() => {
    if (!tile.current) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const unwatch = watch(tile.current, (near) => {
      clearTimeout(timer)
      if (near) timer = setTimeout(() => setNear(true), REST_MS)
      else setNear(false)
    })
    return () => {
      clearTimeout(timer)
      unwatch()
    }
  }, [watch])

  useEffect(() => {
    if (is !== "pausing" || !isNear) return
    const timer = setTimeout(() => setIs("again"), againIn())
    return () => clearTimeout(timer)
  }, [is, isNear])

  const isAsked =
    is === "loaded" || (isNear && (is === "new" || is === "again"))
  const isSettled = is === "loaded" || is === "failed"
  useEffect(() => {
    if (!isSettled) onResult(driveId, isNear ? "asked" : null)
  }, [isSettled, isNear, driveId, onResult])
  // One that leaves the album takes along what is known of it.
  useEffect(() => () => onResult(driveId, null), [driveId, onResult])

  const label =
    is === "failed"
      ? t.tile.failed({ at })
      : [
          t.tile.place({ at, all }),
          name && withoutEnding(name),
          type === "video" && t.tile.video,
          type === "pdf" && t.tile.pdf,
        ]
          .filter(Boolean)
          .join(", ")
  return (
    <button
      ref={tile}
      type="button"
      data-docks={driveId}
      tabIndex={isStop ? 0 : -1}
      aria-label={label}
      aria-current={isOpen ? "true" : undefined}
      className={cn(
        "relative block min-w-0 scroll-my-2 rounded-cover aria-[current]:outline-3 aria-[current]:outline-offset-2 aria-[current]:outline-ink-text",
        isWhole && is === "loaded" ? "h-fit" : "aspect-square bg-muted"
      )}
    >
      {isAsked && (
        <img
          alt=""
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          src={drivePicture(driveId, SMALL_PX)}
          onLoad={() => {
            setIs("loaded")
            onResult(driveId, "loaded")
          }}
          onError={() => {
            if (is === "new") return setIs("pausing")
            setIs("failed")
            onResult(driveId, "failed")
          }}
          className={cn(
            "rounded-cover transition-opacity duration-(--duration-fast)",
            isWhole && is === "loaded"
              ? "block max-h-(--row) max-w-full"
              : "size-full object-cover",
            is !== "loaded" && "opacity-0"
          )}
        />
      )}
      {is === "failed" && (
        <span className="absolute inset-0 grid place-items-center text-muted-foreground">
          <ImageOff className="size-6" aria-hidden="true" />
        </span>
      )}
      {(type === "video" || type === "pdf") && (
        <span className="@container/mark absolute inset-x-1.5 bottom-1.5 flex">
          <StillMark mark={type} small />
        </span>
      )}
    </button>
  )
})
