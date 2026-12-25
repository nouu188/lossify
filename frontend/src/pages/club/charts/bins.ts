import type { Column } from "@/components/charts/column-chart"
import type { StatsRange } from "@/contracts/api"
import { addDaysYmd } from "@/contracts/logic"
import { createFormatter } from "@/lib/format"
import type { TextsOf } from "@/texts/packs"

/**
 * Names for bars over time. Under a bar stands only its day or month; the month or year follows where a new one starts,
 * on a second line or in the tick itself, so labels have room on a phone. The last bar is not over yet, and says so.
 */
export function nameBins(
  t: TextsOf<"club">,
  bins: { from: string }[],
  range: StatsRange
): Omit<Column, "values">[] {
  const { time } = t.charts
  // The first day of a bin is a day on the calendar, already in club time: no zone may move it.
  const { dayOf } = createFormatter(t.dates, "UTC")
  const at = (ymd: string) => dayOf(`${ymd}T00:00:00Z`)
  const groupAt = (i: number) => {
    const { month, year } = at(bins[i].from)
    return range === "weeks" ? month : year
  }
  return bins.map(({ from }, i) => {
    const first = at(from)
    const isLast = i === bins.length - 1
    const opens = i === 0 || groupAt(i) !== groupAt(i - 1)
    // The first one gives way when the next bar already starts a new month or year.
    const crowded = i === 0 && bins.length > 1 && groupAt(1) !== groupAt(0)
    const [name, tick, group] =
      range === "weeks"
        ? [
            time.week({ first, last: at(addDaysYmd(from, 6)) }),
            time.weekTick({ first, opens }),
            time.weekGroup({ first }),
          ]
        : [
            t.dates.monthAndYear(first),
            time.monthTick({ first }),
            String(first.year),
          ]
    return {
      key: from,
      name: isLast ? time.running[range] : name,
      tick: isLast ? time.now : tick,
      open: isLast,
      group: opens && !crowded ? group : "",
    }
  })
}
