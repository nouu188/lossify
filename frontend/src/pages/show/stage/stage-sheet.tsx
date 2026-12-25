import type { CSSProperties, MouseEvent, PointerEvent } from "react"
import { useRef } from "react"
import { FileText } from "lucide-react"

import { CoverArt } from "@/components/shared/cover-art"
import { ToneShift } from "@/components/shared/tone-shift"
import { cn } from "@/lib/utils"
import { orderNames, type OrderSong } from "@/pages/show/setlist/running-order"
import { fitKey, fitType } from "@/pages/show/stage/fit-type"
import type { Direction } from "@/lib/swipe"
import { directionOfTouch } from "@/pages/show/stage/input"
import { StageTempo } from "@/pages/show/stage/stage-tempo"
import { partsOf } from "@/pages/show/stage/walk"
import { OutsideLink } from "@/pages/song/outside-link"
import { useTexts } from "@/texts"

export type Surface = "dim" | "colour"

/** One song, readable from a music stand: title and key fill the screen, then who plays, my own part first. */
export function StageSheet({
  song,
  songCount,
  sectionName,
  memberId,
  status,
  surface,
  leaving,
  enter,
  onArrived,
  onTurn,
}: {
  song: OrderSong
  songCount: number
  sectionName: string
  memberId: string | null
  /** When the reader is on, for a song that is not theirs. */
  status: string | null
  surface: Surface
  /** The next sheet is landing on top of this one. */
  leaving: boolean
  /** Slides in from this side. Undefined: it is already there. */
  enter?: Direction
  onArrived?: () => void
  onTurn?: (direction: Direction) => void
}) {
  const t = useTexts("show")
  const start = useRef<{ x: number; y: number; onControl: boolean } | null>(
    null
  )
  const swiped = useRef(false)
  const colour = surface === "colour"
  const mine = partsOf(song, memberId)
  const others = song.parts.filter((part) => !mine.includes(part))
  const quiet = colour ? "opacity-80" : "text-muted-foreground"
  const hasDetails =
    song.parts.length > 0 ||
    status !== null ||
    song.notes !== "" ||
    song.chartUrl !== null

  const onPointerDown = (event: PointerEvent) => {
    swiped.current = false
    start.current =
      event.button !== 0
        ? null
        : {
            x: event.clientX,
            y: event.clientY,
            onControl: (event.target as Element).closest("a, button") !== null,
          }
  }
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (!start.current) return
    const box = event.currentTarget.getBoundingClientRect()
    const direction = directionOfTouch({
      dx: event.clientX - start.current.x,
      dy: event.clientY - start.current.y,
      x: event.clientX - box.left,
      width: box.width,
      onControl: start.current.onControl,
    })
    start.current = null
    if (!direction) return
    swiped.current = true
    onTurn?.(direction)
  }
  /** A mouse that swipes across a button also clicks it. A key press on a button is no part of a swipe. */
  const onClickCapture = (event: MouseEvent) => {
    if (!swiped.current || event.detail === 0) return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <article
      data-ink={song.cover.ink}
      data-song={song.id}
      onAnimationEnd={onArrived}
      style={
        { "--stage-from": enter === -1 ? "-100%" : "100%" } as CSSProperties
      }
      className={cn(
        "absolute inset-0 pt-(--stage-bar)",
        colour ? "ink-field" : "bg-(--stage-dim)",
        enter && "stage-turn"
      )}
    >
      <div
        data-stage-scroll
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (start.current = null)}
        onClickCapture={onClickCapture}
        className="[container-type:size] h-full touch-pan-y overflow-y-auto select-none"
      >
        <div
          className={cn(
            "grid min-h-full grid-cols-[minmax(0,1fr)] content-start gap-x-[4cqw] gap-y-[calc(3.5cqh*var(--air))] pr-[max(1.25rem,env(safe-area-inset-right))] pb-4 pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-8 sm:pl-8",
            "[--h:calc(27cqh*var(--room))] [--k:calc(19cqh*var(--room))] [--w:calc(100cqw-2.5rem)] sm:[--w:calc(100cqw-4rem)]",
            // A short phone saves on the space in between, not on the type: a sheet that has to scroll costs a pedal a page turn.
            "[--air:1] portrait:[@media(max-height:760px)]:[--air:0.55]",
            // Title and key give the tempo some of their height, enough for a line of its own next to a wide key.
            song.tempo === null
              ? "[--room:0.96]"
              : "[--room:0.86] landscape:[--room:0.79] landscape:[@media(max-height:599px)]:[--room:0.74] portrait:[@media(max-height:760px)]:[--room:0.78]",
            hasDetails &&
              "landscape:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] landscape:[--h:calc(35cqh*var(--room))] landscape:[--k:calc(28cqh*var(--room))] landscape:[--w:calc(56cqw-2.5rem)] landscape:[@media(min-height:600px)]:[--h:calc(44cqh*var(--room))] landscape:[@media(min-height:600px)]:[--k:calc(33cqh*var(--room))]"
          )}
        >
          <div className="min-w-0">
            <p className="flex items-baseline gap-3 text-[clamp(1.125rem,3cqmin,1.75rem)] font-semibold">
              <span className="shrink-0 whitespace-nowrap">
                {t.stage.place({
                  number: song.number,
                  songs: songCount,
                  big: (number) => (
                    <span className="mr-[0.05em] font-poster text-[2em] leading-none">
                      {number}
                    </span>
                  ),
                })}
              </span>
              <span className="min-w-0 truncate">{sectionName}</span>
            </p>
            <div className="mt-[calc(1.5cqh*var(--air))] flex min-h-(--h) flex-col justify-end">
              <h1
                style={{
                  fontSize: fitType(song.title, {
                    maxLines: 6,
                    lineHeight: 1.12,
                  }),
                }}
                className={cn(
                  "font-poster leading-[1.12] wrap-anywhere",
                  !colour && "text-ink-text"
                )}
              >
                {song.title}
              </h1>
            </div>
            {song.artist && (
              <p
                className={cn(
                  "mt-1 text-[clamp(1rem,2.6cqmin,1.5rem)] wrap-anywhere",
                  quiet
                )}
              >
                {song.artist}
              </p>
            )}
            <div className="mt-[calc(2.5cqh*var(--air))] flex flex-wrap items-center gap-x-[5cqmin] gap-y-[calc(1.5cqh*var(--air))]">
              <p
                style={{
                  fontSize: song.tone
                    ? fitKey(song.tone, song.toneChange)
                    : undefined,
                }}
                className={cn(
                  "shrink-0 leading-[1.1]",
                  !song.tone && "text-[clamp(1.25rem,4cqmin,2rem)]"
                )}
              >
                {t.stage.key({
                  spoken: (words) => <span className="sr-only">{words}</span>,
                  key: (
                    <ToneShift
                      from={song.tone}
                      to={song.toneChange}
                      className={
                        song.tone ? undefined : cn("text-current", quiet)
                      }
                    />
                  ),
                })}
              </p>
              {/* A new one for the sheet that leaves: turning the page stops the beat. */}
              <StageTempo
                key={leaving ? "leaving" : "here"}
                tempo={song.tempo}
                meter={song.meter}
                surface={surface}
              />
            </div>
          </div>

          {hasDetails && (
            <div className="flex min-w-0 flex-col gap-y-[calc(3cqh*var(--air))] text-[clamp(1.125rem,0.5rem+2.4cqmin,1.875rem)] leading-snug landscape:justify-end">
              {colour && (
                <CoverArt
                  cover={song.cover}
                  className="mb-auto ml-auto hidden size-[38cqh] landscape:[@media(min-height:600px)]:block"
                />
              )}
              {mine.map((part) => (
                <div key={part.name}>
                  <p className="text-[1.6em] leading-tight font-semibold wrap-anywhere">
                    {part.name}
                  </p>
                  <p className="wrap-anywhere">
                    {t.stage.you({
                      others: orderNames(
                        t,
                        part.people.filter(({ id }) => id !== memberId)
                      ),
                    })}
                  </p>
                </div>
              ))}
              {status && (
                <p className="text-[1.2em] font-semibold text-pretty">
                  {status}
                </p>
              )}
              {others.length > 0 && (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-[1em] gap-y-[0.35em] @max-3xs:block">
                  {others.map((part) => (
                    <div key={part.name} className="contents">
                      <dt className={quiet}>{part.name}</dt>
                      <dd className="wrap-anywhere @max-3xs:mb-2">
                        {orderNames(t, part.people).join(", ")}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {song.notes && (
                <p className="wrap-anywhere whitespace-pre-line">
                  {song.notes}
                </p>
              )}
              {song.chartUrl && (
                <OutsideLink
                  href={song.chartUrl}
                  icon={FileText}
                  variant={colour ? "ink-outline" : "outline"}
                  size="lg"
                  className="self-start py-3"
                >
                  {t.music.openSheet}
                </OutsideLink>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
