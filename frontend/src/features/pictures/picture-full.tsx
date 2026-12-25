import { Dialog as Parts } from "@base-ui/react/dialog"
import { ChevronLeft, ChevronRight, Minimize2, ZoomIn } from "lucide-react"
import { useRef, type KeyboardEvent, type ReactNode } from "react"

import { LiveRegion } from "@/components/states/live-region"
import { Dialog } from "@/components/ui/dialog"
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
import type { Direction } from "@/lib/swipe"
import { useTexts } from "@/texts"

export interface FullPicture extends FramedPicture {
  /** Over the picture: its own name or note, and what it belongs to. */
  title: string
  detail: string | null
  /** Where it leads in Google Drive. Missing: it does not come from there. */
  link?: string
}

/** How far a key moves an enlarged picture. */
const KEY_PX = 120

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
  end,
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
  /** Over the row at the bottom. */
  end?: ReactNode
  finalFocus?: () => HTMLElement | null
}) {
  const { pictures: t } = useTexts("pictures")
  const popup = useRef<HTMLDivElement>(null)
  const item = items[at]
  const sharp = useSharp(item.id)
  const zoom = useZoom(sharp.round)
  const place = { at: at + 1, all: items.length }
  const said = usePageVoice(t.tile.place(place))
  const canZoom = item.mark !== "video" && !sharp.isLost

  const turn = (direction: Direction) => {
    if (items[at + direction]) onAt(at + direction)
    else if (tap === "next" && direction === 1) onClose()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (zoom.size) {
      const down = { ArrowUp: -1, ArrowDown: 1 }[event.key]
      if (!direction && !down) return
      zoom.box.current?.scrollBy({
        left: (direction ?? 0) * KEY_PX,
        top: (down ?? 0) * KEY_PX,
      })
    } else if (direction) turn(direction as Direction)
    else return
    event.preventDefault()
  }

  return (
    <Dialog
      open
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
          className="dark fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none"
        >
          <PictureFrame
            top={
              <>
                <div className="grid min-w-0 flex-1 leading-tight">
                  <Parts.Title className="truncate text-sm font-semibold">
                    {item.title}
                  </Parts.Title>
                  {item.detail && (
                    <p className="truncate text-xs text-muted-foreground">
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
            end={end}
            bottom={
              <>
                <div className="min-w-0 justify-self-start">{start}</div>
                <div className="flex items-center gap-1 text-sm font-semibold">
                  {items.length > 1 && (
                    <>
                      <IconButton
                        label={t.dock.previous}
                        isOff={at === 0}
                        onClick={() => turn(-1)}
                      >
                        <ChevronLeft />
                      </IconButton>
                      <p className="min-w-24 text-center whitespace-nowrap">
                        {t.dock.place(place)}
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
