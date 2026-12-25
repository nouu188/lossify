import { STATS_BINS } from '../../contracts/api';
import type { StatsRange } from '../../contracts/api';
import { addDaysYmd, zonedParts, zonedToInstant } from '../../contracts/logic';

/** A week from Monday, or a month, in club time. */
export interface Bin {
  /** Its first day, "2026-11-30". */
  from: string;
  start: number;
  /** Where the next one starts. */
  end: number;
}

/** The last STATS_BINS of the range, oldest first. The last one is still running. */
export function timeBins(range: StatsRange, now: number, tz: string): Bin[] {
  const count = STATS_BINS[range];
  const firstDays = Array.from({ length: count + 1 }, (_, i) =>
    range === 'weeks'
      ? monday(now, tz, i - count + 1)
      : firstOfMonth(now, tz, i - count + 1),
  );
  const starts = firstDays.map((ymd) =>
    zonedToInstant(ymd, '00:00', tz).getTime(),
  );
  return firstDays.slice(0, count).map((from, i) => ({
    from,
    start: starts[i],
    end: starts[i + 1],
  }));
}

function monday(now: number, tz: string, weeksAhead: number): string {
  const { ymd, weekday } = zonedParts(now, tz);
  return addDaysYmd(ymd, 7 * weeksAhead - ((weekday + 6) % 7));
}

function firstOfMonth(now: number, tz: string, monthsAhead: number): string {
  const [year, month] = zonedParts(now, tz).ymd.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + monthsAhead, 1))
    .toISOString()
    .slice(0, 10);
}

/** The rows of each bin, in the order of the bins. Rows outside all of them are left out. */
export function sortIntoBins<T>(
  bins: Bin[],
  rows: T[],
  timeOf: (row: T) => Date,
): T[][] {
  const sorted = bins.map((): T[] => []);
  for (const row of rows) {
    const at = timeOf(row).getTime();
    const i = bins.findIndex((bin) => at >= bin.start && at < bin.end);
    if (i !== -1) sorted[i].push(row);
  }
  return sorted;
}
