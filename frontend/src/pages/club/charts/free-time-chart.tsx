import { Fragment, useEffect, useId, useRef } from "react"

import { stepOf } from "@/components/charts/axis"
import { ChartFigure } from "@/components/charts/chart-figure"
import { STEP_CLASS } from "@/components/charts/tones"
import { CopyButton } from "@/components/shared/copy-button"
import type { ClubStatsDto, StatsFreeTimeDto } from "@/contracts/api"
import { FREE_DAYS_AHEAD, FREE_HOURS } from "@/contracts/constants"
import { useFormat } from "@/hooks/use-format"
import { chatLinks } from "@/lib/chat-links"
import { buildFreeTimeReminder } from "@/lib/chat-messages"
import { cn } from "@/lib/utils"
import { PlanThen } from "@/pages/club/charts/plan-then"
import {
  clock,
  freeTimeAnswer,
  timeToPlan,
} from "@/pages/club/charts/sentences"
import { useTexts } from "@/texts"

/** Monday to Sunday, as in the numbers. */
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7]

export function FreeTimeChart({
  stats,
}: {
  stats: Pick<ClubStatsDto, "freeTime" | "scope">
}) {
  const t = useTexts("club")
  const format = useFormat()
  const { best, marked, people } = stats.freeTime
  return (
    <ChartFigure
      question={t.charts.free.question}
      answer={freeTimeAnswer(t.charts, stats, format.dayOf)}
      action={
        <>
          {best && <PlanThen startsAt={timeToPlan(best.next)} />}
          {marked < people && (
            <CopyButton
              variant={best ? "ghost" : "outline"}
              what={t.shared.send.reminder}
              text={buildFreeTimeReminder(t, chatLinks.freeTime())}
            />
          )}
        </>
      }
    >
      <WeekTable freeTime={stats.freeTime} />
    </ChartFigure>
  )
}

/**
 * The picture is a table with every number in it: days across and hours down, as in any calendar. The hours before
 * anybody is free, and after, are one row each. So are those between the day and somebody's hours at night.
 */
function WeekTable({
  freeTime: { cells, best },
}: {
  freeTime: StatsFreeTimeDto
}) {
  const t = useTexts("club")
  const title = useId()
  const region = useRef<HTMLDivElement>(null)
  const people = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c.people]))
  const most = Math.max(...cells.map((c) => c.people))
  const hours = hoursToShow(cells)

  // In very large type the table is wider than its place. It starts at the day the answer is about.
  useEffect(() => {
    const area = region.current
    const cell = area?.querySelector<HTMLElement>("[data-best]")
    if (area && cell)
      area.scrollLeft =
        cell.offsetLeft - (area.clientWidth - cell.offsetWidth) / 2
  }, [best?.weekday])

  return (
    <>
      {/* Outside the part that scrolls, so it is never cut off. */}
      <p id={title} className="pb-3 text-sm font-semibold text-pretty">
        {t.charts.free.tableTitle(FREE_DAYS_AHEAD)}
      </p>
      <div
        ref={region}
        tabIndex={0}
        role="region"
        aria-labelledby={title}
        className="relative -m-1 overflow-x-auto p-1 scroll-cue"
      >
        <table
          aria-labelledby={title}
          className="w-full min-w-[18rem] table-fixed border-separate border-spacing-0.5 text-sm"
        >
          <thead>
            <tr>
              <th scope="col" className={cn("w-11", STAYS)}>
                <span className="sr-only">{t.charts.free.hour}</span>
              </th>
              {WEEKDAYS.map((day) => (
                <th
                  key={day}
                  scope="col"
                  abbr={t.dates.weekdayFull(day % 7)}
                  className="pb-1 font-semibold"
                >
                  {t.charts.free.weekday(day % 7)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hours.map((hour, i) => (
              <Fragment key={hour}>
                <NobodyRow from={endOf(hours[i - 1])} to={hour} />
                <tr>
                  <th
                    scope="row"
                    className={cn(
                      "pr-2 text-right text-xs font-normal text-muted-foreground",
                      STAYS
                    )}
                  >
                    {clock(hour)}
                  </th>
                  {WEEKDAYS.map((day) => {
                    const count = people.get(`${day}-${hour}`) ?? 0
                    const isBest =
                      best?.weekday === day &&
                      hour >= best.fromHour &&
                      hour < best.toHour
                    return (
                      <td
                        key={day}
                        data-best={isBest || undefined}
                        className={cn(
                          "relative h-7 rounded-[2px] text-center text-xs",
                          STEP_CLASS[
                            stepOf(count, most, STEP_CLASS.length - 1)
                          ],
                          // Without a fill of its own a cell takes the colours of high contrast mode.
                          count > 0 && "chart-mark",
                          isBest && "font-bold"
                        )}
                      >
                        {count > 0 ? (
                          t.units.number(count)
                        ) : (
                          <>
                            <span className="sr-only">0</span>
                            <span
                              aria-hidden="true"
                              className="mx-auto block size-1 rounded-full bg-input"
                            />
                          </>
                        )}
                        {isBest && (
                          <span className="sr-only">
                            {t.charts.free.bestTime}
                          </span>
                        )}
                        {isBest && hour === best.fromHour && (
                          // One frame around both hours and the gap between them.
                          <span
                            aria-hidden="true"
                            style={{
                              height: `calc(${best.toHour - best.fromHour}00% + 0.375rem)`,
                            }}
                            className="absolute -inset-x-[3px] -top-[3px] z-10 rounded-[5px] border-[2.5px] border-foreground forced-color-adjust-auto forced-colors:border-[Highlight]"
                          />
                        )}
                      </td>
                    )
                  })}
                </tr>
              </Fragment>
            ))}
            <NobodyRow from={endOf(hours.at(-1))} to={FREE_HOURS.to} />
          </tbody>
        </table>
      </div>
    </>
  )
}

/**
 * The hours stay in view while the days scroll past them. The shadow fills the gap to the next row. The clear border
 * leaves room for the frame around a best time on Monday.
 */
const STAYS =
  "sticky -left-1 z-20 border-r-2 border-transparent bg-background bg-clip-padding shadow-[-2px_2px_var(--background)]"

/** Every hour with somebody, also at night, and those between the first and the last one of the usual hours. */
function hoursToShow(cells: StatsFreeTimeDto["cells"]): number[] {
  const busy = cells.filter((c) => c.people > 0).map((c) => c.hour)
  const usual = busy.filter((h) => h >= FREE_HOURS.from && h < FREE_HOURS.to)
  const [first, last] = [Math.min(...usual), Math.max(...usual)]
  return [...new Set(cells.map((c) => c.hour))]
    .filter((h) => busy.includes(h) || (h > first && h < last))
    .sort((a, b) => a - b)
}
/** Where the hours without anybody begin. */
const endOf = (hour: number | undefined) =>
  hour === undefined ? FREE_HOURS.from : hour + 1

function NobodyRow({ from, to }: { from: number; to: number }) {
  const { charts: t } = useTexts("club")
  if (from >= to) return null
  return (
    <tr>
      <th
        scope="row"
        colSpan={WEEKDAYS.length + 1}
        className="py-1 text-left text-xs font-normal text-muted-foreground"
      >
        <span className="sticky left-0 inline-block">
          {t.free.nobodyFree({ from: clock(from), to: clock(to) })}
        </span>
      </th>
    </tr>
  )
}
