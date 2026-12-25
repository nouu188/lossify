import type { TimeRangeDto } from "@/contracts/api"
import { FREE_HOURS } from "@/contracts/constants"
import { addDaysYmd, zonedParts } from "@/contracts/logic"
import type { Formatter } from "@/lib/format"
import { byDay } from "@/lib/free-time"
import { type DayPart, partsOf } from "@/lib/hour-rows"
import { dayOfYmd, mondayOf } from "@/lib/month-grid"
import { toInterval } from "@/pages/availability/free-hours"
import type { HelpedDays, TimesOfDay } from "@/texts/en/core/free-time"

const onClock = (hour: number) => `${String(hour).padStart(2, "0")}:00`
/** What has a name on the board, by its hours. */
const NAMES = new Map<string, DayPart | "all">(
  [{ part: "all" as const, ...FREE_HOURS }, ...partsOf(FREE_HOURS)].map(
    ({ part, from, to }) => [`${onClock(from)}–${onClock(to)}`, part]
  )
)

/**
 * Times in the words of the board. A weekday with the same times in several weeks, one after the other, is said once for
 * all of them. Days that stand alone come last.
 */
export function helpedDays(
  /** Ascending. */
  times: TimeRangeDto[],
  format: Pick<Formatter, "timeZone" | "timeRange">
): HelpedDays[] {
  const days = new Map<string, TimesOfDay["times"]>()
  for (const { start, end } of byDay(times.map(toInterval), format.timeZone)) {
    const { ymd } = zonedParts(start, format.timeZone)
    const time = format.timeRange(
      new Date(start).toISOString(),
      new Date(end).toISOString()
    )
    days.set(ymd, [...(days.get(ymd) ?? []), NAMES.get(time) ?? { time }])
  }

  const runs: { ymd: string; weeks: number; times: TimesOfDay["times"] }[] = []
  for (const [ymd, times] of days) {
    const run = runs.find(
      (run) =>
        addDaysYmd(run.ymd, run.weeks * 7) === ymd &&
        JSON.stringify(run.times) === JSON.stringify(times)
    )
    if (run) run.weeks++
    else runs.push({ ymd, weeks: 1, times })
  }

  const lines = new Map<string, HelpedDays>()
  // Single days have one line, whatever their week. The sort leaves the days in their order.
  for (const { ymd, weeks, times } of runs.toSorted(
    (a, b) => Number(a.weeks === 1) - Number(b.weeks === 1)
  )) {
    const from = mondayOf(ymd)
    const key = weeks === 1 ? "" : `${from} ${weeks}`
    const line = lines.get(key) ?? {
      weeks: weeks === 1 ? null : { count: weeks, from: dayOfYmd(from) },
      days: [],
    }
    line.days.push({ day: dayOfYmd(ymd), times })
    lines.set(key, line)
  }
  return [...lines.values()]
}
