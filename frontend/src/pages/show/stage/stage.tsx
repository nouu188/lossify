import { useEffect, useEffectEvent, useRef, useState } from "react"

import { useFormat } from "@/hooks/use-format"
import type { OrderSong } from "@/pages/show/setlist/running-order"
import { useStoredOptions } from "@/hooks/use-stored-options"
import type { Direction } from "@/lib/swipe"
import { directionOfKey } from "@/pages/show/stage/input"
import { NextBar } from "@/pages/show/stage/next-bar"
import { StageBar } from "@/pages/show/stage/stage-bar"
import { StageFrame } from "@/pages/show/stage/stage-frame"
import { StageList } from "@/pages/show/stage/stage-list"
import {
  savedProgress,
  saveProgress,
  type Progress,
  type SavedLineup,
} from "@/lib/stage-memory"
import {
  StageSettings,
  type StageOptions,
} from "@/pages/show/stage/stage-settings"
import { StageSheet } from "@/pages/show/stage/stage-sheet"
import { useWakeLock } from "@/hooks/use-wake-lock"
import { cn } from "@/lib/utils"
import {
  aheadOf,
  newSection,
  partsOf,
  songAt,
  step,
} from "@/pages/show/stage/walk"
import { useTexts } from "@/texts"
import "@/pages/show/stage/stage.css"

const DEFAULTS: StageOptions = { surface: "dim", onlyMine: false }

/** The show, one song at a time. */
export function Stage({
  spaceId,
  lineup: { order, memberId, showName },
  savedAt,
}: {
  spaceId: string
  lineup: SavedLineup
  /** When the lineup on screen was loaded, if it may be out of date. */
  savedAt: number | null
}) {
  const { stage: t } = useTexts("show")
  const format = useFormat()
  const root = useRef<HTMLDivElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const [options, setOptions] = useStoredOptions("Lossify.stage.v1", DEFAULTS)
  const [progress, setProgress] = useState(() => savedProgress(spaceId))
  const [turn, setTurn] = useState<{
    from: OrderSong
    direction: Direction
  } | null>(null)
  const [listOpen, setListOpen] = useState(false)
  useWakeLock(true)

  const songs = order.flatMap((section) => section.songs)
  const mine = (song: OrderSong) => partsOf(song, memberId).length > 0
  const myCount = songs.filter(mine).length
  const onlyMine = options.onlyMine && myCount > 0
  const wanted = onlyMine ? mine : undefined
  const current = songAt(songs, progress.place) ?? songs[0]
  const next = step(songs, current, 1, wanted)
  const sectionOf = (song: OrderSong) =>
    order.find((section) => section.songs.some((s) => s.id === song.id))
      ?.name ?? ""

  const remember = (change: Partial<Progress>) => {
    const changed = { ...progress, ...change }
    setProgress(changed)
    saveProgress(spaceId, changed)
  }
  const goTo = (song: OrderSong, direction: Direction) => {
    if (song.id === current.id) return
    setTurn({ from: current, direction })
    remember({ place: { songId: song.id, number: song.number } })
  }
  const turnPage = (direction: Direction) => {
    const target = step(songs, current, direction, wanted)
    if (target) goTo(target, direction)
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const direction = directionOfKey(event)
    if (!direction || listOpen) return
    // Space belongs to a focused button or link.
    if (event.key === " " && (event.target as Element).closest?.("a, button"))
      return
    event.preventDefault()
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const sheet = root.current?.querySelector(
        `[data-song="${current.id}"] [data-stage-scroll]`
      )
      // The link at the end of a sheet is for a finger: a pedal scrolls only for what there is to read.
      const link = sheet?.querySelector("a")?.offsetHeight ?? 0
      const left =
        sheet &&
        (direction === 1
          ? sheet.scrollHeight - sheet.clientHeight - sheet.scrollTop - link
          : sheet.scrollTop)
      if (left && left > 24)
        return sheet.scrollBy({ top: direction * sheet.clientHeight * 0.7 })
    }
    turnPage(direction)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])

  const nextLabel = () => {
    if (!next && !onlyMine) return t.lastOfShow
    if (!next) return mine(current) ? t.yourLast : t.noMore
    if (onlyMine) return t.yourNext(aheadOf(current, next))
    const opens = newSection(order, current, next)
    return opens ? t.nextSection(opens) : t.next
  }
  const myStatus = (song: OrderSong) => {
    if (myCount === 0 || mine(song)) return null
    const on = step(songs, song, 1, mine)
    return on ? t.youAreOn(aheadOf(song, on)) : t.noMore
  }
  const loaded = savedAt === null ? null : new Date(savedAt).toISOString()
  const savedNote =
    loaded &&
    t.savedCopy({
      day: format.daysUntil(loaded) === 0 ? null : format.dayOf(loaded),
      time: format.time(loaded),
    })

  const sheets =
    turn && turn.from.id !== current.id ? [turn.from, current] : [current]

  return (
    <StageFrame ref={root}>
      <title>{`${t.tab(showName)} · Lossify`}</title>
      <p role="status" className="sr-only">
        {t.turnedTo({
          number: current.number,
          songs: songs.length,
          title: current.title,
        })}
      </p>
      <main
        data-ink={current.cover.ink}
        className={cn(
          "relative min-h-0 flex-1 overflow-hidden",
          // With large text the note about the saved copy has a line of its own.
          savedNote &&
            "@max-3xs:[--stage-bar:calc(6rem+env(safe-area-inset-top))]"
        )}
      >
        {sheets.map((song) => (
          <StageSheet
            key={song.id}
            song={song}
            songCount={songs.length}
            sectionName={sectionOf(song)}
            memberId={memberId}
            status={myStatus(song)}
            surface={options.surface}
            leaving={song !== current}
            enter={song === current ? turn?.direction : undefined}
            onArrived={() => setTurn(null)}
            onTurn={turnPage}
          />
        ))}
        <StageBar
          exitTo={`/app/shows/${spaceId}`}
          savedNote={savedNote}
          clockStartedAt={progress.clockStartedAt}
          surface={options.surface}
          onStartClock={() => remember({ clockStartedAt: Date.now() })}
          onOpenList={() => setListOpen(true)}
        />
      </main>
      <NextBar
        label={nextLabel()}
        next={next}
        current={current}
        canGoBack={step(songs, current, -1, wanted) !== undefined}
        surface={options.surface}
        onTurn={turnPage}
        nextRef={nextButton}
      />
      <StageList
        open={listOpen}
        onOpenChange={setListOpen}
        settings={
          <StageSettings
            options={options}
            onChange={setOptions}
            myCount={myCount}
            clockStartedAt={progress.clockStartedAt}
            onStopClock={() => remember({ clockStartedAt: null })}
          />
        }
        order={order}
        current={current}
        memberId={memberId}
        onJump={(song) => {
          setListOpen(false)
          goTo(song, song.number > current.number ? 1 : -1)
        }}
        focusAfterJump={nextButton}
      />
    </StageFrame>
  )
}
