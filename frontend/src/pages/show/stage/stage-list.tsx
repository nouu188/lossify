import { useEffect, useRef, type ReactNode, type RefObject } from "react"
import { X } from "lucide-react"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { ToneShift } from "@/components/shared/tone-shift"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from "@/components/ui/drawer"
import { useIsMobile } from "@/hooks/use-mobile"
import type {
  OrderSection,
  OrderSong,
} from "@/pages/show/setlist/running-order"
import { partsOf } from "@/pages/show/stage/walk"
import { useTexts } from "@/texts"

/** Every song in order, to jump to. `settings` sit above the list. */
export function StageList({
  open,
  onOpenChange,
  settings,
  order,
  current,
  memberId,
  onJump,
  focusAfterJump,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: ReactNode
  order: OrderSection[]
  current: OrderSong
  memberId: string | null
  onJump: (song: OrderSong) => void
  /** The Next button: after a jump, a pedal that sends a space must turn the page, not open this list again. */
  focusAfterJump: RefObject<HTMLElement | null>
}) {
  const { common, stage: t } = useTexts("show")
  const isMobile = useIsMobile()
  const currentRow = useRef<HTMLButtonElement>(null)
  const jumped = useRef(false)
  useEffect(() => {
    if (open) jumped.current = false
  }, [open])

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      swipeDirection={isMobile ? "down" : "right"}
    >
      <DrawerContent
        initialFocus={currentRow}
        finalFocus={() => (jumped.current ? focusAfterJump.current : true)}
        className="dark text-base text-foreground"
      >
        <div className="flex shrink-0 items-center justify-between py-3 pr-3 pl-5">
          <DrawerTitle>{t.songs}</DrawerTitle>
          <DrawerClose
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={common.close}
                className="size-11"
              />
            }
          >
            <X aria-hidden="true" />
          </DrawerClose>
        </div>
        {/* On a phone on its side, and with large text, the settings scroll away with the list, or it would have no room. */}
        <div className="flex min-h-0 flex-1 flex-col overscroll-contain [@container_screen_(height<37.5rem)]:block [@container_screen_(height<37.5rem)]:overflow-y-auto">
          {settings}
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {order.map((section) => (
              <section
                key={section.id}
                aria-labelledby={`stage-${section.id}`}
                className="pt-5"
              >
                <h3
                  id={`stage-${section.id}`}
                  className="px-2 pb-1 font-poster text-xl leading-[1.15]"
                >
                  {section.name}
                </h3>
                <ol>
                  {section.songs.map((song) => {
                    const myParts = partsOf(song, memberId)
                    return (
                      <li key={song.id} className="@container/song">
                        <button
                          ref={song.id === current.id ? currentRow : undefined}
                          type="button"
                          aria-current={
                            song.id === current.id ? "true" : undefined
                          }
                          onClick={() => {
                            jumped.current = true
                            onJump(song)
                          }}
                          // Very large text: as in every list of songs, see SongRow.
                          className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-foreground/6 aria-current:bg-foreground/12 @max-[18rem]/song:flex-wrap @max-[18rem]/song:items-start @max-[18rem]/song:gap-y-0"
                        >
                          <span className="w-6 shrink-0 text-right text-muted-foreground @max-[18rem]/song:w-auto">
                            {song.number}
                          </span>
                          <CoverThumb
                            cover={song.cover}
                            size="sm"
                            className="@max-[12rem]/song:hidden"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 font-semibold wrap-break-word @max-[18rem]/song:line-clamp-none">
                              {song.title}
                            </span>
                            {myParts.length > 0 && (
                              <span className="block truncate text-sm text-muted-foreground @max-[18rem]/song:whitespace-normal">
                                {t.yourParts({
                                  parts: myParts.map((part) => part.name),
                                })}
                              </span>
                            )}
                          </span>
                          {(song.tone || song.toneChange) && (
                            <ToneShift
                              from={song.tone}
                              to={song.toneChange}
                              className="shrink-0 @max-[18rem]/song:basis-full @max-[18rem]/song:justify-end"
                            />
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
