import { useEffect, useRef, useState, type ReactNode } from "react"

import { StillMark } from "@/features/pictures/still-mark"
import { useSwipe } from "@/features/pictures/use-swipe"
import type { Zoom } from "@/features/pictures/use-zoom"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import type { Direction } from "@/lib/swipe"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** A picture as the frame draws it, wherever it comes from. */
export interface FramedPicture {
  id: string
  /** Small, and there already as a rule: the page behind has shown it. */
  small: string
  sharp: string
  /** What is a still picture here only. */
  mark?: "video" | "pdf"
}

const RETRY_MS = 1500
/** Two taps this close together are one double tap. */
const DOUBLE_MS = 300
const DOUBLE_PX = 30

/**
 * A page for one picture, always dark: a row above, the picture, a row below. Full screen stands on it, and whatever
 * else shows one picture at a time. `end` lies between the picture and the row below.
 */
export function PictureFrame({
  top,
  children,
  end,
  bottom,
}: {
  top: ReactNode
  children: ReactNode
  end?: ReactNode
  bottom: ReactNode
}) {
  return (
    <>
      <div className="flex min-h-14 shrink-0 items-center gap-1 pt-[env(safe-area-inset-top)] pr-1.5 pl-4">
        {top}
      </div>
      {children}
      {end && <div className="shrink-0 px-4 py-2">{end}</div>}
      <div className="grid min-h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-1.5 pb-[env(safe-area-inset-bottom)] @max-xs:grid-cols-[minmax(0,1fr)_auto]">
        {bottom}
      </div>
    </>
  )
}

/** The picture whole, as large as fits. Enlarged it is moved with the finger or the wheel. */
export function WholePicture({
  picture,
  round,
  zoom: { box, size, toggle },
  tap,
  onTurn,
  onDown,
  onArrived,
  onLost,
}: {
  picture: FramedPicture
  /** Another one loads it again. */
  round: string
  zoom: Zoom
  /** One tap for the next picture, or two to enlarge this one. */
  tap: "next" | "zoom"
  onTurn: (direction: Direction) => void
  onDown?: () => void
  onArrived: () => void
  onLost: () => void
}) {
  const lastTap = useRef({ at: 0, x: 0, y: 0 })
  const swipe = useSwipe(onTurn, { onDown, isOff: size !== null })

  const tapped = (x: number, y: number) => {
    if (tap === "next" && !size) return onTurn(1)
    const last = lastTap.current
    const now = performance.now()
    const isDouble =
      now - last.at < DOUBLE_MS &&
      Math.hypot(x - last.x, y - last.y) < DOUBLE_PX
    lastTap.current = { at: isDouble ? 0 : now, x, y }
    if (isDouble) toggle({ x, y })
  }

  return (
    <div
      ref={box}
      onClick={(event) => tapped(event.clientX, event.clientY)}
      {...swipe}
      className={cn(
        "relative min-h-0 flex-1 overscroll-contain select-none",
        size
          ? "cursor-zoom-out overflow-auto"
          : // Without it a swipe to the picture before makes the browser go back a page.
            cn(
              "touch-pinch-zoom overflow-hidden",
              tap === "zoom" && "cursor-zoom-in"
            )
      )}
    >
      <div
        className="relative size-full"
        style={size ? { width: size.width, height: size.height } : undefined}
      >
        <Layers
          key={round}
          picture={picture}
          fit="whole"
          onArrived={onArrived}
          onLost={onLost}
        />
      </div>
    </div>
  )
}

/**
 * The small picture at once, the sharp one over it when it has arrived. One that does not load is asked for once more.
 * `crossOrigin`: without the reader's Google account, so an admin sees what everybody sees; and only a picture asked
 * for like this can be taken along as a file (picture-file.ts). The price: Google learns the address of this app.
 */
export function Layers({
  picture: { small, sharp, mark },
  fit,
  onArrived,
  onLost,
}: {
  picture: FramedPicture
  /** `wide`: as wide as its place, however high that makes it. */
  fit: "whole" | "wide"
  onArrived: () => void
  onLost: () => void
}) {
  const { pictures: t } = useTexts("pictures")
  const [seen, setSeen] = useState({ small: false, sharp: false })
  const [again, setAgain] = useState<"no" | "waits" | "yes">("no")
  useEffect(() => {
    if (again !== "waits") return
    const timer = setTimeout(() => setAgain("yes"), RETRY_MS)
    return () => clearTimeout(timer)
  }, [again])

  const image = {
    alt: "",
    crossOrigin: "anonymous",
    referrerPolicy: "no-referrer",
    decoding: "async",
    draggable: false,
  } as const
  const isSeen = seen.small || seen.sharp
  const isSlow = useDelayedPending(!isSeen)
  // Its place can be higher than a wide one. The sharp one lies exactly over the small one there too.
  const over = cn(
    "absolute inset-0 size-full object-contain",
    fit === "wide" && "object-top"
  )
  return (
    <>
      {/* Until its shape is known, the place of a photo. */}
      {fit === "wide" && !isSeen && <span className="block aspect-3/2" />}
      <img
        {...image}
        // From the browser's memory it is there before anything is drawn: turning the pages does not flicker.
        ref={(img) => {
          if (!seen.small && img?.complete && img.naturalWidth > 0)
            setSeen((now) => ({ ...now, small: true }))
        }}
        src={small}
        onLoad={() => setSeen((now) => ({ ...now, small: true }))}
        className={cn(
          fit === "whole" || !seen.small ? over : "block h-auto w-full",
          // No sign of a broken picture while the sharp one is on its way.
          !seen.small && "opacity-0"
        )}
      />
      {again !== "waits" && (
        <img
          {...image}
          key={again}
          src={sharp}
          onLoad={() => {
            setSeen((now) => ({ ...now, sharp: true }))
            onArrived()
          }}
          onError={() => (again === "no" ? setAgain("waits") : onLost())}
          className={cn(
            // The one that is there gives a picture without a small one its height.
            fit === "wide" && !seen.small && seen.sharp
              ? "block h-auto w-full"
              : over,
            "transition-opacity duration-(--duration-fast)",
            !seen.sharp && "opacity-0"
          )}
        />
      )}
      {isSlow && (
        <span className="absolute inset-0 grid place-items-center text-sm">
          {t.dock.loading}
        </span>
      )}
      {mark && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center">
          <StillMark mark={mark} />
        </span>
      )}
    </>
  )
}
