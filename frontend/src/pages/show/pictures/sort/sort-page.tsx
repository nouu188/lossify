import { ZoomIn } from "lucide-react"
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { Link, useParams } from "react-router-dom"

import { useAppDispatch } from "@/app/hooks"
import { PendingButton } from "@/components/shared/pending-button"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import type { SortNextDto } from "@/contracts/api"
import { onlineChanged } from "@/features/app-state/app-state-slice"
import { withoutQuestion } from "@/features/backstage/picked-files"
import { IconButton } from "@/features/pictures/icon-button"
import { usePageVoice } from "@/features/pictures/use-page-voice"
import { useZoom, type Zoom } from "@/features/pictures/use-zoom"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useOnline } from "@/hooks/use-online"
import { useWaysOut, type WayOut } from "@/hooks/use-way-back"
import { isApiError, isBecause, isNotFound } from "@/lib/problem"
import { cn } from "@/lib/utils"
import { SortBar } from "@/pages/show/pictures/sort/sort-bar"
import { SortEnd } from "@/pages/show/pictures/sort/sort-end"
import { SortFrame } from "@/pages/show/pictures/sort/sort-frame"
import { KEYS, useSortKeys } from "@/pages/show/pictures/sort/sort-keys"
import {
  again,
  arrive,
  back,
  before,
  countOf,
  decide,
  isStuck,
  lose,
  type Sorting,
} from "@/pages/show/pictures/sort/sorting"
import { usePicturesAhead } from "@/pages/show/pictures/sort/use-pictures-ahead"
import { useSorting, type Flow } from "@/pages/show/pictures/sort/use-sorting"
import { StartingNote } from "@/components/states/starting-note"
import { useTexts } from "@/texts"

/** How long it says that a picture did not load, before the next one comes. */
const LOST_MS = 1500
/** A picture that is on its way for so long: from here on the buttons look off too. */
const SLOW_MS = 3000

/** One picture after the other: choose or skip. Outside the app, for one hand, also for people who are not in the show. */
export default function SortPage() {
  const { spaceId = "" } = useParams()
  return <SortPictures key={spaceId} spaceId={spaceId} />
}

function SortPictures({ spaceId }: { spaceId: string }) {
  const t = useTexts("pictures")
  const words = t.sort.page
  const flow = useSorting(spaceId)
  /** Once in a visit it says that nothing happens to a skipped picture. */
  const [hasSkipped, setHasSkipped] = useState(false)
  /** Only those who have sorted in this visit are thanked. */
  const [hasHelped, setHasHelped] = useState(false)
  const hasNetwork = useConnection(flow.failure ? flow.ask : undefined)
  const { dto, failure, sorting, isAsking } = flow
  useEffect(withoutQuestion, [])

  const ways = useWaysOut(spaceId)
  const isInShow =
    isBecause(failure?.error, "sort/gone") ||
    (dto?.inShow === true && !isNotFound(failure?.error))
  /** The show itself is closed to them. Without an answer that nobody knows. */
  const isOutside = !isInShow && (dto !== null || isNotFound(failure?.error))
  const wayOn = isInShow ? ways.pictures : ways.home
  const way =
    ways.cameFrom && !(isOutside && ways.cameFrom === ways.pictures)
      ? ways.cameFrom
      : wayOn
  const title = dto ? words.title({ show: dto.showName }) : t.sort.go

  // Where the picture will be: an empty place at first, and a grey one only when it takes long.
  const showsPlace = useDelayedPending(!dto && !failure)
  const isPortion =
    sorting !== null && dto?.state === "portion" && !failure && !showsPlace
  // Everything they had in front of them is gone, also the button that had the focus.
  const heading = useRef<HTMLHeadingElement>(null)
  const hadPortion = useRef(false)
  useEffect(() => {
    if (hadPortion.current && document.activeElement === document.body)
      heading.current?.focus({ preventScroll: true })
    hadPortion.current = isPortion
  }, [isPortion])

  if (isPortion)
    return (
      <Portion
        // Another one starts at its first picture, and its buttons at their first moment.
        key={dto.id}
        flow={{ ...flow, sorting }}
        dto={dto}
        title={title}
        way={way}
        wayOn={wayOn}
        hasNetwork={hasNetwork}
        isFirstSkip={!hasSkipped}
        onAnswer={(choice) => {
          setHasHelped(true)
          if (choice === "skip") setHasSkipped(true)
        }}
      />
    )

  const goOn = (label: string) => (
    <Button
      nativeButton={false}
      variant="outline"
      render={<Link to={wayOn.to} onClick={wayOn.onClick} />}
    >
      {isInShow ? label : words.goHome}
    </Button>
  )
  const retry = (
    <PendingButton
      pending={isAsking}
      pendingLabel={t.common.loading}
      onClick={flow.ask}
    >
      {t.common.retry}
    </PendingButton>
  )
  const says = (): { text: string; actions?: ReactNode } | null => {
    if (failure) {
      const { error } = failure
      if (isBecause(error, "sort/gone"))
        return {
          text: t.problems["sort/gone"],
          actions: goOn(words.seePictures),
        }
      if (isNotFound(error))
        return { text: words.notHere, actions: goOn(words.goHome) }
      const isOffline = isApiError(error) && error.offline
      return {
        text: !isOffline
          ? words.failed
          : hasNetwork
            ? words.notReached
            : words.needsConnection,
        actions: retry,
      }
    }
    if (!dto) return null
    return messageOf(dto)
  }
  const messageOf = (dto: SortNextDto) => {
    const { is } = t.sort
    const seeWhatIsThere = goOn(
      dto.left < dto.pictures ? words.seeChosen : words.seePictures
    )
    const thanked = (text: string) =>
      hasHelped ? `${text} ${words.thanks}` : text
    switch (dto.state) {
      case "reading":
        return { text: is.reading({ found: 0 }) }
      case "google":
        return { text: is.google }
      case "empty":
        return { text: is.empty }
      case "busy":
        return {
          text: words.busy,
          actions: (
            <>
              {retry}
              {seeWhatIsThere}
            </>
          ),
        }
      case "closed":
        return {
          text: words.closed,
          actions: (
            <>
              {retry}
              {seeWhatIsThere}
            </>
          ),
        }
      case "done":
        return {
          text: thanked(is.done(dto.pictures)),
          actions: seeWhatIsThere,
        }
      case "stopped":
        return {
          // Somebody who is not in the show cannot see the chosen ones.
          text: thanked(dto.inShow ? t.sort.stopped : words.stopped),
          actions: seeWhatIsThere,
        }
      case "portion":
        return null
    }
  }

  const said = says()
  return (
    <SortFrame
      title={title}
      way={dto || failure || ways.cameFrom ? way : null}
      bar={
        !said && (
          <SortBar
            back={{ onPress: () => undefined, isOff: true }}
            first={{
              label: words.skip,
              onPress: () => undefined,
              isOff: true,
            }}
            second={{
              label: words.choose,
              onPress: () => undefined,
              isOff: true,
            }}
          />
        )
      }
    >
      {said ? (
        <div className="grid flex-1 content-center justify-items-center gap-5 overflow-y-auto px-6 py-4 text-center">
          <div className="grid gap-1">
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-sm text-pretty text-muted-foreground outline-none"
            >
              {title}
            </h1>
            <p role="status" className="max-w-prose text-pretty">
              {said.text}
            </p>
          </div>
          {said.actions && (
            <div className="flex flex-wrap justify-center gap-2">
              {said.actions}
            </div>
          )}
        </div>
      ) : (
        // Where the picture will be.
        <>
          <h1 className="sr-only">{title}</h1>
          <div className="min-h-[calc(2lh+0.5rem)] px-6 text-center text-sm">
            <StartingNote />
          </div>
          <div
            aria-busy="true"
            className="grid min-h-0 flex-1 place-items-center"
          >
            {showsPlace && (
              <div className="aspect-3/2 w-full max-w-4xl bg-muted" />
            )}
          </div>
        </>
      )}
    </SortFrame>
  )
}

function Portion({
  flow,
  dto,
  title,
  way,
  wayOn,
  hasNetwork,
  isFirstSkip,
  onAnswer,
}: {
  flow: Flow
  dto: Extract<SortNextDto, { state: "portion" }>
  title: string
  way: WayOut
  wayOn: WayOut
  /** False: it is their connection. Otherwise what waits is up to the server. */
  hasNetwork: boolean
  isFirstSkip: boolean
  onAnswer: (choice: "skip" | "choose") => void
}) {
  const { sort, pictures } = useTexts("pictures")
  const t = sort.page
  const { sorting, go, held } = flow
  const { items, now } = sorting
  const isOnline = useOnline()
  const [said, setSaid] = useState("")
  const [hasJustSkipped, setJustSkipped] = useState(false)

  // Nothing more is loaded while it waits for "Try again".
  const isWaiting = isStuck(sorting)
  const item = now === null || isWaiting ? null : items[now]
  const last = before(sorting)
  const ahead = usePicturesAhead(
    item?.driveId ?? null,
    last === null ? null : items[last].driveId,
    items.flatMap(({ driveId, answer }, i) =>
      answer === null && i !== now ? [driveId] : []
    )
  )
  const zoom = useZoom(item?.driveId ?? "")
  const isLost = ahead.is === "lost"
  const isHeld = isWaiting || (isLost && !isOnline)
  /** Nothing is on the screen yet. Said only when it takes a moment. */
  const isComing = item !== null && !isLost && ahead.is !== "here"
  const saysComing = useDelayedPending(isComing, undefined, 0) && isComing
  const isSlow = useDelayedPending(isComing, SLOW_MS, 0) && isComing

  const count = countOf(sorting)
  const answer = (choice: "skip" | "choose") => {
    const step = (state: Sorting) => decide(arrive(state), choice)
    const { left } = countOf(step(sorting))
    setSaid(choice === "choose" ? t.saidChosen(left) : t.saidSkipped(left))
    setJustSkipped(choice === "skip" && isFirstSkip)
    onAnswer(choice)
    go(step)
  }

  const goOn = useEffectEvent(() => go(lose))
  useEffect(() => {
    if (!isLost || isHeld) return
    const timer = setTimeout(() => goOn(), LOST_MS)
    return () => clearTimeout(timer)
  }, [isLost, isHeld, item?.driveId])
  const retry = () => {
    ahead.tryAgain()
    go(again)
  }
  // What did not load without a connection says nothing about the pictures.
  const cameBack = useEffectEvent(retry)
  const wasOffline = useRef(false)
  useEffect(() => {
    if (isOnline && wasOffline.current) cameBack()
    wasOffline.current = !isOnline
  }, [isOnline])

  const given = item?.answer
  const canGoBack = last !== null && !isHeld
  const actions = {
    back: { isOff: !canGoBack, onPress: () => go(back) },
    first: { isOff: !ahead.isReady, onPress: () => answer("skip") },
    second: { isOff: !ahead.isReady, onPress: () => answer("choose") },
  }
  const large = {
    isOff: ahead.is !== "here",
    onPress: () => zoom.toggle(),
  }
  const voice = usePageVoice(said)

  const isEnd = now === null
  // The button that brought them here is gone. The end has a heading of its own.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body)
      heading.current?.focus({ preventScroll: true })
  }, [isEnd])
  useSortKeys(isEnd ? {} : { ...actions, large })
  const move = useEffectEvent(
    (event: KeyboardEvent) => zoom.move(event) && event.preventDefault()
  )
  useEffect(() => {
    const listener = (event: KeyboardEvent) => move(event)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])

  const slow = {
    says: isOnline ? t.slow : t.needsConnection,
    // It goes with the press.
    onPressed: () => heading.current?.focus({ preventScroll: true }),
  }
  const saysOf = hasNetwork ? t.notSavedYet : t.offline
  const offline = held > 0 ? saysOf(held) : null
  if (isEnd)
    return (
      <SortEnd
        flow={flow}
        pictures={dto.pictures}
        isInShow={dto.inShow}
        title={title}
        way={way}
        wayOn={wayOn}
        width={ahead.width}
        offline={offline}
      />
    )

  const message =
    isLost && !isHeld
      ? t.notLoaded
      : (offline ??
        (given === "skip"
          ? t.wasSkipped
          : given
            ? t.wasChosen
            : hasJustSkipped
              ? t.stillThere
              : null))
  return (
    <SortFrame
      title={title}
      way={way}
      onShrink={zoom.size ? () => zoom.toggle() : undefined}
      middle={t.left(count.left)}
      end={
        <IconButton
          label={pictures.dock.zoom}
          isOff={large.isOff}
          aria-pressed={zoom.size !== null}
          onClick={large.onPress}
          aria-keyshortcuts={KEYS.large}
        >
          <ZoomIn />
        </IconButton>
      }
      bar={
        <SortBar
          isStopped={isHeld || isSlow}
          back={actions.back}
          first={{
            ...actions.first,
            label: t.skip,
            isGiven: given ? given === "skip" : undefined,
          }}
          second={{
            ...actions.second,
            label: t.choose,
            isGiven: given ? given !== "skip" : undefined,
          }}
        />
      }
    >
      <h1 ref={heading} tabIndex={-1} className="sr-only">
        {title}
      </h1>
      <Line hint={dto.hint || sort.sheet.hint} message={message} />
      {isHeld ? (
        <Slow {...slow} onRetry={retry} className="min-h-0 flex-1" />
      ) : (
        <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)]">
          <Picture
            zoom={zoom}
            pictures={ahead.pictures}
            label={t.place({ at: (now ?? 0) + 1, all: items.length })}
            onArrived={() => go(arrive)}
          />
          {/* It may still come by itself. */}
          {isComing && ahead.isLate ? (
            <Slow
              {...slow}
              onRetry={ahead.startAnew}
              className="absolute inset-0"
            />
          ) : (
            saysComing && (
              <p
                role="status"
                className="pointer-events-none absolute inset-0 grid place-items-center text-sm"
              >
                {pictures.dock.loading}
              </p>
            )
          )}
        </div>
      )}
      <LiveRegion message={voice} />
    </SortFrame>
  )
}

/** What to look for, or something about this picture in its place. Both keep their room, so the picture never moves. */
function Line({ hint, message }: { hint: string; message: string | null }) {
  return (
    <div className="grid min-h-[calc(2lh+0.5rem)] shrink-0 px-4 pb-2 text-sm text-pretty text-muted-foreground lg:text-center">
      <p
        aria-hidden={message !== null}
        className={cn(
          "col-start-1 row-start-1",
          message !== null && "invisible"
        )}
      >
        {hint}
      </p>
      <p role="status" className="col-start-1 row-start-1">
        {message}
      </p>
    </div>
  )
}

/** Where the picture would be, when nobody can wait any longer for it. */
function Slow({
  says,
  onRetry,
  onPressed,
  className,
}: {
  says: string
  onRetry: () => void
  onPressed: () => void
  className: string
}) {
  const { retry } = useTexts().common
  return (
    <div
      role="alert"
      className={cn(
        "grid content-center justify-items-center gap-4 overflow-y-auto px-6 text-center",
        className
      )}
    >
      <p className="max-w-prose text-pretty">{says}</p>
      <Button
        variant="outline"
        onClick={() => {
          onRetry()
          onPressed()
        }}
      >
        {retry}
      </Button>
    </div>
  )
}

/** The request of a picture that goes before it has loaded ends with it. Otherwise the next try would only join it. */
const endWithIt = (img: HTMLImageElement) => () =>
  queueMicrotask(() => {
    if (!img.isConnected && !img.complete) img.removeAttribute("src")
  })

/** The picture whole, and unseen behind it the next ones: when somebody answers there is nothing to wait for. */
function Picture({
  zoom: { box, size },
  pictures,
  label,
  onArrived,
}: {
  zoom: Zoom
  pictures: ReturnType<typeof usePicturesAhead>["pictures"]
  label: string
  onArrived: () => void
}) {
  return (
    <div
      ref={box}
      className={cn(
        "relative min-h-0 min-w-0 flex-1 overscroll-contain select-none",
        size ? "overflow-auto" : "touch-pinch-zoom overflow-hidden"
      )}
    >
      {/* use-zoom.ts looks at the first picture in here: the one on the screen. */}
      <div
        className="relative size-full"
        style={size ? { width: size.width, height: size.height } : undefined}
      >
        {pictures.map((picture) => (
          <img
            key={picture.key}
            ref={endWithIt}
            src={picture.src}
            alt={picture.isNow ? label : ""}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            fetchPriority={picture.isNow ? "high" : "low"}
            draggable={false}
            onLoad={async ({ currentTarget }) => {
              await currentTarget.decode?.().catch(() => undefined)
              picture.onArrived()
              onArrived()
            }}
            onError={picture.onLost}
            className={cn(
              "absolute inset-0 size-full object-contain",
              !picture.isNow && "invisible"
            )}
          />
        ))}
      </div>
    </div>
  )
}

/** The app itself follows the connection in its layout, which is not here. Answers whether this device has one. */
function useConnection(onBack?: () => void): boolean {
  const dispatch = useAppDispatch()
  const [hasNetwork, setHasNetwork] = useState(window.navigator.onLine)
  const cameBack = useEffectEvent(() => onBack?.())
  useEffect(() => {
    const follow = () => {
      setHasNetwork(navigator.onLine)
      dispatch(onlineChanged(navigator.onLine))
      if (navigator.onLine) cameBack()
    }
    window.addEventListener("online", follow)
    window.addEventListener("offline", follow)
    return () => {
      window.removeEventListener("online", follow)
      window.removeEventListener("offline", follow)
    }
  }, [dispatch])
  return hasNetwork
}
