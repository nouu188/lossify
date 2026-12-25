import { InkPoster } from "@/components/shared/ink-poster"
import { TempoMark } from "@/components/shared/tempo-mark"
import { ToneShift } from "@/components/shared/tone-shift"
import type { SpaceDto } from "@/contracts/api"
import { ASSUMED_SONG_SEC } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { formatLength } from "@/lib/duration"
import { cn } from "@/lib/utils"
import type {
  SetlistOptionValues,
  TextSize,
} from "@/pages/show/setlist/setlist-options"
import {
  orderNames,
  runningClock,
  type OrderSection,
  type OrderSong,
} from "@/pages/show/setlist/running-order"
import "@/pages/show/setlist/setlist.css"
import { useTexts } from "@/texts"
import type { Wrap } from "@/texts/say"

/** Everything inside is sized in em, so one class scales the whole list, on screen and on paper. */
const TEXT_SIZE: Record<TextSize, string> = {
  small: "text-sm print:text-[9.5pt]",
  medium: "text-base print:text-[11.5pt]",
  large: "text-[1.375rem] print:text-[15pt]",
}

/**
 * Number, song, then columns for key, tempo, length and start where there is room. The breakpoints are in em of the list
 * itself, so large text on paper gives up the length before it squeezes the titles. On a phone the facts stack, and with
 * very large text they go under the title.
 */
const COLUMNS =
  "grid grid-cols-[1.75em_minmax(0,1fr)] items-baseline gap-x-[0.75em] @min-[16em]:grid-cols-[1.75em_minmax(0,1fr)_auto] @min-[30em]:grid-cols-[1.75em_minmax(0,1fr)_5.65em_5.65em] @min-[36em]:grid-cols-[1.75em_minmax(0,1fr)_5.65em_4.6em_5.65em]"
/** Only when a song has a tempo to show. In between, it stands in front of the people instead. */
const TEMPO_COLUMN =
  "@min-[42em]:grid-cols-[1.75em_minmax(0,1fr)_5.65em_5em_4.6em_5.65em]"
const LENGTH =
  "text-right @max-[16em]:empty:hidden @min-[30em]:hidden @min-[36em]:block"

const spoken: Wrap = (words) => <span className="sr-only">{words}</span>
/** The column says what the number is, once there is one. */
const unit: Wrap = (words) => (
  <span className="@min-[30em]:hidden">{words}</span>
)

/** The page that gets taped to a monitor. In colour on screen, black on white on paper. */
export function SetlistSheet({
  space,
  order,
  options,
}: {
  space: SpaceDto
  order: OrderSection[]
  options: SetlistOptionValues
}) {
  const t = useTexts("show")
  const format = useFormat()
  const time = (at: number) => format.time(new Date(at).toISOString())
  const songs = order.flatMap((section) => section.songs)
  const showStart = Date.parse(space.eventAt)
  const clock = runningClock(songs, showStart)
  const starts = new Map(songs.map((song, i) => [song.id, clock.starts[i]]))
  const tempo =
    options.tempo &&
    songs.some((song) => song.tempo !== null || song.meter !== null)
  const columns = cn(COLUMNS, tempo && TEMPO_COLUMN)

  return (
    <div className="setlist-sheet">
      <InkPoster
        cover={space.cover}
        className="rounded-cover print:block print:rounded-none print:border-b-2 print:border-black print:bg-white print:pb-3 print:text-black print:[&>*:first-child]:p-0 [&>*:nth-child(2)]:min-h-32 md:[&>*:nth-child(2)]:min-h-0 print:[&>*:nth-child(2)]:hidden"
      >
        <h1>
          <span className="block font-semibold">{t.common.pages.setlist}</span>
          <span className="block font-poster text-title wrap-anywhere print:text-[24pt]">
            {space.name}
          </span>
        </h1>
        <p className="mt-2">
          <time dateTime={space.eventAt} className="font-semibold">
            {format.fullDate(space.eventAt)}, {format.time(space.eventAt)}
          </time>
          {space.venue && (
            <>
              , <span className="inline-block">{space.venue}</span>
            </>
          )}
        </p>
        {songs.length > 0 && (
          <p>
            {t.setlist.sum({
              songs: songs.length,
              length: Math.round((clock.end - showStart) / 60_000),
              end: time(clock.end),
              about: clock.missing > 0,
            })}
          </p>
        )}
      </InkPoster>

      <div className={cn("@container", TEXT_SIZE[options.textSize])}>
        {order.map((section, i) => (
          <section
            key={section.id}
            aria-labelledby={`section-${section.id}`}
            className="mt-[2em] print:mt-[1em]"
          >
            <div className={cn(columns, "break-after-avoid")}>
              <h2
                id={`section-${section.id}`}
                className="col-span-full font-poster text-[1.5em] leading-[1.15] wrap-anywhere @min-[30em]:col-span-2"
              >
                {section.name}
              </h2>
              {i === 0 && (
                <div
                  aria-hidden="true"
                  className="hidden text-[0.875em] text-muted-foreground @min-[30em]:contents"
                >
                  <span className={cn(!options.keys && "invisible")}>
                    {t.music.key}
                  </span>
                  {tempo && (
                    <span className="hidden @min-[42em]:block">
                      {t.music.tempo}
                    </span>
                  )}
                  <span className={LENGTH}>{t.music.length}</span>
                  <span className="text-right">{t.setlist.starts}</span>
                </div>
              )}
            </div>
            <ol className="mt-[0.25em] divide-y">
              {section.songs.map((song) => {
                const start = starts.get(song.id)
                return (
                  <SetlistRow
                    key={song.id}
                    song={song}
                    options={options}
                    columns={columns}
                    tempo={tempo}
                    start={
                      start && { time: time(start.at), about: start.about }
                    }
                  />
                )
              })}
            </ol>
          </section>
        ))}
        {clock.missing > 0 && (
          <p className="mt-[1.5em] text-[0.875em] text-muted-foreground print:hidden">
            {t.setlist.noLength({
              songs: clock.missing,
              each: ASSUMED_SONG_SEC / 60,
            })}
          </p>
        )}
      </div>
    </div>
  )
}

function SetlistRow({
  song,
  start,
  options,
  columns,
  tempo,
}: {
  song: OrderSong
  start: { time: string; about: boolean } | undefined
  options: SetlistOptionValues
  columns: string
  /** Whether this list shows tempos. */
  tempo: boolean
}) {
  const t = useTexts("show")
  return (
    <li
      className={cn(
        columns,
        "break-inside-avoid py-[0.625em] @min-[16em]:grid-rows-[auto_1fr] print:py-[0.45em]"
      )}
    >
      <span className="font-poster text-[1.375em] leading-none">
        {song.number}
      </span>
      <p className="min-w-0 leading-snug wrap-anywhere">
        <span className="text-[1.125em] font-semibold">{song.title}</span>
        {song.artist && (
          <>
            {" "}
            <span className="text-muted-foreground">{song.artist}</span>
          </>
        )}
      </p>
      <div className="col-start-2 flex flex-wrap items-baseline gap-x-[1em] @min-[16em]:col-start-auto @min-[16em]:row-span-2 @min-[16em]:grid @min-[16em]:justify-items-end @min-[30em]:contents">
        <span
          className={cn(
            !options.keys && "hidden @min-[30em]:invisible @min-[30em]:block"
          )}
        >
          <ToneShift
            from={song.tone}
            to={song.toneChange}
            className={
              song.tone || song.toneChange ? "text-[1.125em]" : "text-[0.875em]"
            }
          />
        </span>
        {tempo && (
          <span className="text-[0.875em] @max-[16em]:empty:hidden @min-[30em]:hidden @min-[42em]:block">
            <TempoMark tempo={song.tempo} meter={song.meter} />
          </span>
        )}
        <span className={cn(LENGTH, "text-[0.875em] text-muted-foreground")}>
          {song.durationSec !== null &&
            t.setlist.lengthOf({
              length: formatLength(song.durationSec),
              spoken,
              unit,
            })}
        </span>
        <span className="text-[0.875em] whitespace-nowrap @min-[30em]:text-right">
          {start && t.setlist.startsAt({ ...start, spoken })}
        </span>
      </div>
      <div className="col-start-2 grid gap-[0.25em] text-[0.875em] leading-snug @min-[30em]:-col-end-1">
        <div className="flex gap-x-[1.25em]">
          {tempo && (
            <TempoMark
              tempo={song.tempo}
              meter={song.meter}
              className="hidden shrink-0 self-start @min-[30em]:inline-flex @min-[42em]:hidden"
            />
          )}
          {options.people && song.parts.length > 0 && (
            <ul className="flex min-w-0 flex-wrap gap-x-[1.25em]">
              {song.parts.map((part, i) => (
                <li key={i} className="min-w-0 wrap-anywhere">
                  <span className="text-muted-foreground">{part.name}</span>{" "}
                  {orderNames(t, part.people).join(", ")}
                </li>
              ))}
            </ul>
          )}
        </div>
        {options.notes && song.notes && (
          <p className="wrap-anywhere whitespace-pre-line">{song.notes}</p>
        )}
      </div>
    </li>
  )
}
