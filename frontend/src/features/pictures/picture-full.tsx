import { Dialog as Parts } from "@base-ui/react/dialog"
import { ChevronLeft, ChevronRight, Minimize2, ZoomIn } from "lucide-react"
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react"

import { LiveRegion } from "@/components/states/live-region"
import { Dialog } from "@/components/ui/dialog"
import { withoutQuestion } from "@/features/backstage/picked-files"
import { IconButton } from "@/features/pictures/icon-button"
import { LostPicture } from "@/features/pictures/lost-picture"
import {
  PictureFrame,
  WholePicture,
  type FramedPicture,
} from "@/features/pictures/picture-frame"
import { usePageVoice } from "@/features/pictures/use-page-voice"
import { useSharp } from "@/features/pictures/use-sharp"
import { useZoom } from "@/features/pictures/use-zoom"
import { ignoreTaps } from "@/lib/ignore-taps"
import type { Direction } from "@/lib/swipe"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useTexts } from "@/texts"

export interface FullPicture extends FramedPicture {
  /** Over the picture: its own name or note, and what it belongs to. */
  title: string
  detail: string | null
  /** Where it leads in Google Drive. Missing: it does not come from there. */
  link?: string
  /** What a voice says of it behind its number. */
  spoken?: string
}

/**
 * One picture on the whole screen, over whatever page or dock is there. It knows only its list: who opens it says what
 * a tap does and what can be done with a picture. Its entry in the history comes from over-entry.ts.
 */
export function PictureFull({
  items,
  at,
  onAt,
  onClose,
  tap,
  actions,
  start,
  choice,
  end,
  placeOf,
  finalFocus,
}: {
  items: readonly FullPicture[]
  at: number
  onAt: (at: number) => void
  onClose: () => void
  /** One tap for the next picture (the last one closes), or two to enlarge this one. */
  tap: "next" | "zoom"
  /** Before the button that leaves. */
  actions?: ReactNode
  /** At the lower left. */
  start?: ReactNode
  /** A switch for this picture: over the row at the bottom, and in it on a low screen. */
  choice?: ReactNode
  /** Over the row at the bottom. */
  end?: ReactNode
  /** Between the arrows. Missing: "Picture 2 of 5". */
  placeOf?: (place: { at: number; all: number }) => ReactNode
  finalFocus?: () => HTMLElement | null
}) {
  const { pictures: t } = useTexts("pictures")
  const popup = useRef<HTMLDivElement>(null)
  const item = items[at]
  const sharp = useSharp(item.id, item.sharp)
  const zoom = useZoom(sharp.round)
  const place = { at: at + 1, all: items.length }
  const said = usePageVoice(
    [t.tile.place(place), item.spoken].filter(Boolean).join(". ")
  )
  const isLow = useMediaQuery("(height < 30rem)")
  const canZoom = item.mark !== "video" && !sharp.isLost
  useEffect(withoutQuestion, [])

  const turn = (direction: Direction) => {
    if (items[at + direction]) onAt(at + direction)
    else if (tap === "next" && direction === 1) {
      // Somebody who taps from one to the next taps once too often.
      ignoreTaps()
      onClose()
    }
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (zoom.size) {
      if (!zoom.move(event)) return
    } else if (direction) turn(direction as Direction)
    else return
    event.preventDefault()
  }

  return (
    <Dialog
      open
      hasEntry
      onOpenChange={(open) => !open && onClose()}
      disablePointerDismissal
    >
      <Parts.Portal>
        <Parts.Popup
          ref={popup}
          data-slot="picture-full"
          // On the first button Enter would take the picture out of the show.
          initialFocus={popup}
          finalFocus={() => finalFocus?.() ?? true}
          onKeyDown={onKeyDown}
          className="dark @container fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none"
        >
          <PictureFrame
            top={
              <>
                <div className="grid min-w-0 flex-1 py-1.5 leading-tight">
                  <Parts.Title className="line-clamp-3 text-sm font-semibold wrap-anywhere">
                    {item.title}
                  </Parts.Title>
                  {item.detail && (
                    <p className="line-clamp-3 text-xs wrap-anywhere text-muted-foreground">
                      {item.detail}
                    </p>
                  )}
                </div>
                {actions}
                <IconButton label={t.dock.exitFull} onClick={onClose}>
                  <Minimize2 />
                </IconButton>
              </>
            }
            end={
              ((choice && !isLow) || end) && (
                <>
                  {end}
                  {!isLow && choice}
                </>
              )
            }
            bottom={
              <>
                {/* With large letters the arrows have a line of their own, under everything else. */}
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 justify-self-start">
                  {start}
                  {isLow && choice}
                </div>
                <div className="col-start-2 flex items-center gap-1 text-sm font-semibold @max-xs:order-last @max-xs:col-span-full @max-xs:col-start-1 @max-xs:justify-self-center">
                  {items.length > 1 && (
                    <>
                      <IconButton
                        label={t.dock.previous}
                        isOff={at === 0}
                        onClick={() => turn(-1)}
                      >
                        <ChevronLeft />
                      </IconButton>
                      <p className="min-w-24 text-center whitespace-nowrap @max-xs:min-w-16">
                        {(placeOf ?? t.dock.place)(place)}
                      </p>
                      <IconButton
                        label={t.dock.next}
                        isOff={at === items.length - 1}
                        onClick={() => onAt(at + 1)}
                      >
                        <ChevronRight />
                      </IconButton>
                    </>
                  )}
                </div>
                <div className="justify-self-end">
                  {canZoom && (
                    <IconButton
                      label={t.dock.zoom}
                      aria-pressed={zoom.size !== null}
                      onClick={() => zoom.toggle()}
                    >
                      <ZoomIn />
                    </IconButton>
                  )}
                </div>
              </>
            }
          >
            {sharp.isLost ? (
              <LostPicture
                link={item.link}
                onRetry={sharp.retry}
                className="flex-1 content-center justify-self-center"
              />
            ) : (
              <WholePicture
                picture={item}
                round={sharp.round}
                zoom={zoom}
                tap={tap}
                onTurn={turn}
                onDown={onClose}
                onArrived={sharp.arrived}
                onLost={sharp.lost}
              />
            )}
          </PictureFrame>
          <LiveRegion message={said} />
        </Parts.Popup>
      </Parts.Portal>
    </Dialog>
  )
}
