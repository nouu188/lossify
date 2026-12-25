import { type ReactNode, useId, useMemo } from "react"

import { stepOf } from "@/components/charts/axis"
import { STEP_CLASS } from "@/components/charts/tones"
import { HourCell, HourGrid } from "@/components/shared/hour-grid"
import { WeekSwitch } from "@/components/shared/week-switch"
import { FREE_HOURS } from "@/contracts/constants"
import {
  type Interval,
  MINUTE,
  overlaps,
  todayYmd,
  zonedParts,
} from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { endHm } from "@/lib/clock"
import {
  beginsPart,
  type HourRow,
  insetsIn,
  rangeOf,
  type Week,
  weeksAhead,
  weekToOpen,
} from "@/lib/hour-rows"
import { dayOfYmd } from "@/lib/month-grid"
import { cn } from "@/lib/utils"
import {
  bestInWeek,
  countHours,
  mostFree,
  planUntil,
  type Situation,
  startFor,
  unknownIn,
} from "@/pages/show/rehearsals/planner/hour-counts"
import { TimeChoice } from "@/pages/show/rehearsals/planner/time-choice"
import { useTexts } from "@/texts"

/**
 * How many of the people needed are free in every hour of a week. Pressing an hour begins the rehearsal there. Nothing is
 * chosen before somebody does, and another week changes nothing.
 */
export function EveryHour({
  week,
  onWeek,
  onOpen,
  ...props
}: Omit<WeekProps, "onHalves"> & {
  /** Monday of the week to show, "2027-01-04". null, or not one of the weeks ahead: the first that still has a whole day. */
  week: string | null
  onWeek: (monday: string) => void
  onOpen: (hours: number[]) => void
}) {
  const { situation, chosen, open } = props
  const t = useTexts("show")
  const { hours: words } = t.planner
  const { timeZone, now } = situation
  const weeks = useMemo(
    () => weeksAhead(FREE_HOURS, timeZone, now, planUntil(situation)),
    [situation, timeZone, now]
  )
  const unknown = useMemo(
    () => new Map(weeks.map(({ n, days }) => [n, unknownIn(situation, days)])),
    [situation, weeks]
  )
  const shown =
    weeks.find(({ days }) => days[0] === week) ??
    weekToOpen(weeks, FREE_HOURS, timeZone, now)
  // The last evening before the week of the show is over.
  if (!shown) return null
  const isChosen = ({ days }: Week) =>
    chosen.some(({ start }) => days.includes(zonedParts(start, timeZone).ymd))

  return (
    <>
      <WeekSwitch
        label={t.freeTime.which}
        weeks={weeks.map((w) => {
          const missing = unknown.get(w.n)?.length ?? 0
          return {
            ...w,
            tick: isChosen(w) ? words.chosenWeek : undefined,
            note: missing > 0 ? words.missing(missing) : undefined,
          }
        })}
        shown={shown.n}
        isWide
        onShow={(n) => {
          const next = weeks.find((w) => w.n === n)
          if (next) onWeek(next.days[0])
        }}
      />
      <OneWeek
        {...props}
        onHalves={(hour) =>
          onOpen(
            open.includes(hour)
              ? open.filter((other) => other !== hour)
              : [...open, hour]
          )
        }
        week={shown}
        unknownIds={unknown.get(shown.n) ?? []}
      />
    </>
  )
}

interface WeekProps {
  situation: Situation
  /** What is chosen, if anything. */
  chosen: Interval[]
  /** More than one can be chosen. */
  several?: boolean
  durationMinutes: number
  /** "19:00": where the best time begins when there is more room than the rehearsal takes. */
  usualStart: string
  /** `hour`: the one that was pressed, which a chosen time may cover already. */
  onPick: (start: number, hour?: Interval) => void
  /** The hours that stand there as two halves. */
  open: number[]
  onHalves: (hour: number) => void
  /** What helps when free time is missing. The sentence before it has the id `about`. */
  ask: (ids: string[], monday: string, about: string) => ReactNode
}

function OneWeek({
  situation,
  chosen,
  several,
  durationMinutes,
  usualStart,
  onPick,
  open,
  onHalves,
  ask,
  week: { n, days },
  unknownIds,
}: WeekProps & { week: Week; unknownIds: string[] }) {
  const t = useTexts("show")
  const { hours: words } = t.planner
  const id = useId()
  const { ids } = situation
  const week = { n, first: dayOfYmd(days[0]), last: dayOfYmd(days[6]) }

  if (unknownIds.length === ids.length)
    return (
      <div className="mt-3 grid justify-items-start gap-3">
        <p id={`${id}-ask`} className="text-pretty text-muted-foreground">
          {words.nobody({ week })}
        </p>
        {ask(unknownIds, days[0], `${id}-ask`)}
      </div>
    )
  return (
    <>
      <Numbers
        aria-label={`${t.freeTime.week(n)}, ${t.dates.span(week)}`}
        {...{
          situation,
          chosen,
          several,
          durationMinutes,
          usualStart,
          onPick,
          open,
          onHalves,
          days,
        }}
      />
      {unknownIds.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p
            id={`${id}-ask`}
            className="flex-1 basis-64 text-pretty text-muted-foreground"
          >
            {words.someUnknown({
              unknown: unknownIds.length,
              called: ids.length,
              week,
            })}
          </p>
          {ask(unknownIds, days[0], `${id}-ask`)}
        </div>
      )}
    </>
  )
}

/** The best time of the week, and under it all of them. */
function Numbers({
  situation,
  chosen,
  several,
  durationMinutes,
  usualStart,
  onPick,
  open,
  onHalves,
  days,
  ...props
}: Omit<WeekProps, "ask"> & { days: string[]; "aria-label": string }) {
  const t = useTexts("show")
  const { hours: words, times } = t.planner
  const format = useFormat()
  const id = useId()
  const { ids, timeZone, now } = situation
  const iso = (ms: number) => new Date(ms).toISOString()

  const { rows, cells } = useMemo(
    () => countHours(situation, days, FREE_HOURS, open),
    [situation, days, open]
  )
  const most = useMemo(() => mostFree(situation), [situation])
  const best = useMemo(
    () => bestInWeek(situation, days, durationMinutes, usualStart),
    [situation, days, durationMinutes, usualStart]
  )
  const bestStart = best && best !== "nobody" ? best.start : undefined
  const inWeek = chosen.find(({ start }) =>
    days.includes(zonedParts(start, timeZone).ymd)
  )
  const begin = zonedParts(inWeek?.start ?? bestStart ?? now, timeZone)
  const isPlanned = cells
    .flat()
    .some((cell) => typeof cell === "object" && cell.planned.length > 0)

  return (
    <>
      {best === "nobody" && (
        <p className="my-3 text-sm text-pretty text-muted-foreground">
          {words.none}
        </p>
      )}
      {best && best !== "nobody" && (
        <TimeChoice
          selected={chosen.some(({ start }) => start === best.start)}
          isOneOfMany={several}
          onPick={() => onPick(best.start)}
          className="my-1 min-h-13 items-center py-1"
        >
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-xs text-muted-foreground">
            <span>{words.best}</span>
            <span className="text-sm font-semibold text-foreground">
              {times.free({ free: best.free, called: ids.length })}
            </span>
          </span>
          <span className="block font-semibold">
            {format.dayTimeRange(
              iso(best.start),
              iso(best.start + durationMinutes * MINUTE)
            )}
          </span>
        </TimeChoice>
      )}
      <HourGrid
        {...props}
        aria-describedby={id}
        rows={rows}
        days={days}
        today={todayYmd(timeZone, now)}
        hourLabel={t.freeTime.hour}
        begin={{ ymd: begin.ymd, hour: begin.minutes / 60 }}
        isOpen={({ row, col }) => typeof cells[row - 1][col] === "object"}
        onHalves={onHalves}
        className={cn("touch-manipulation", !best && "mt-3")}
      >
        {(place) => {
          const i = place.spot.row - 1
          const cell = cells[i][place.spot.col]
          const hour = rangeOf(place.ymd, place.row, timeZone)
          const frames = chosen
            .filter((time) => overlaps(time, hour))
            .map((time) => (
              <Frame key={time.start} {...pieceOf(time, hour, rows, i)} />
            ))
          if (typeof cell === "string")
            return (
              <HourCell cell={place}>
                <span className="sr-only">
                  {cell === "over" ? words.over : words.afterShow}
                </span>
                {frames}
              </HourCell>
            )
          const { start, free, planned } = cell
          return (
            <HourCell
              cell={place}
              aria-label={words.cell({
                day: dayOfYmd(place.ymd),
                from: format.time(iso(start)),
                to: endHm(format.time(iso(hour.end))),
                free,
                isPlanned: planned.length > 0,
              })}
              aria-pressed={frames.length > 0}
              // The frame says it. In high contrast mode a fill would cover the numbers.
              data-framed=""
              onClick={() =>
                onPick(startFor(situation, cell, rows, durationMinutes), hour)
              }
              className="group/hour hover:bg-muted"
            >
              <span
                className={cn(
                  "absolute inset-0 grid place-items-center rounded-[3px] text-[0.8125rem] font-semibold inset-ring-foreground/45 group-hover/hour:inset-ring-2 @max-[14rem]:text-[length:min(0.8125rem,6cqi)]",
                  STEP_CLASS[stepOf(free, most, STEP_CLASS.length - 1)],
                  // Without a fill of its own a cell takes the colours of high contrast mode.
                  free > 0 && "chart-mark"
                )}
              >
                {free > 0 ? (
                  // Over the frame, which begins in the middle of an hour when the rehearsal does.
                  <span className="z-5 bg-inherit px-0.5 leading-tight">
                    {t.units.number(free)}
                  </span>
                ) : (
                  <span className="size-1 rounded-full bg-input" />
                )}
              </span>
              {planned.map((time) => (
                <span
                  key={time.start}
                  style={pieceOf(time, hour, rows, i).style}
                  className="absolute left-px w-1 bg-foreground shadow-[1px_0_var(--background)] forced-color-adjust-none forced-colors:bg-[Highlight]"
                />
              ))}
              {frames}
            </HourCell>
          )
        }}
      </HourGrid>
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted-foreground">
        <p id={id}>
          {words.how}
          <span className="sr-only"> {words.howByKeyboard}</span>
        </p>
        {isPlanned && (
          <p aria-hidden="true" className="flex items-center gap-2">
            <span className="h-4 w-1 bg-foreground forced-color-adjust-none forced-colors:bg-[Highlight]" />
            {words.planned}
          </p>
        )}
      </div>
    </>
  )
}

/** What a time covers of one hour. Where it goes on in the next row, the piece reaches over the gap between them. */
function pieceOf(time: Interval, hour: Interval, rows: HourRow[], i: number) {
  const { top, bottom } = insetsIn(hour, time)
  const isFirst = time.start >= hour.start || rows[i - 1]?.to !== rows[i].from
  const isLast = time.end <= hour.end || rows[i + 1]?.from !== rows[i].to
  return {
    isFirst,
    isLast,
    style: {
      top: isFirst ? `${top * 100}%` : "-1px",
      bottom: isLast
        ? `${bottom * 100}%`
        : beginsPart(rows, i + 1)
          ? "calc(-1px - 0.25rem)"
          : "-1px",
    },
  }
}

/** Around the chosen time, as around the best one in the charts. */
function Frame({ isFirst, isLast, style }: ReturnType<typeof pieceOf>) {
  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn(
        "pointer-events-none absolute -inset-x-0.5 z-4 border-x-[2.5px] border-foreground forced-color-adjust-none group-focus-visible/hour:border-ring forced-colors:border-[Highlight] forced-colors:shadow-[inset_0_0_0_2px_Canvas]",
        isFirst && "-mt-0.5 rounded-t-[5px] border-t-[2.5px]",
        isLast && "-mb-0.5 rounded-b-[5px] border-b-[2.5px]",
        // With very large text every hour has its name above it.
        "@max-[14rem]:rounded-[5px] @max-[14rem]:border-y-[2.5px]"
      )}
    />
  )
}
