import { FREE_DAYS_AHEAD } from '../../contracts/api';
import type { StatsFreeTimeDto } from '../../contracts/api';
import {
  DAY,
  HOUR,
  addDaysYmd,
  overlaps,
  zonedParts,
  zonedToInstant,
} from '../../contracts/logic';

/** Every weekday comes twice in the days ahead. */
const TIMES = 2;
const BEST_HOURS = 2;
/** All of them, or free time that somebody has marked would be missing. The chart leaves out the empty ones at night. */
const HOURS = 24;

/** One block of free time. Blocks of one person never overlap or touch, so one block covers an hour or none does. */
export interface FreeBlock {
  memberId: string;
  startsAt: Date;
  endsAt: Date;
}

interface HourOfWeek {
  weekday: number;
  hour: number;
  /** When it comes next, twice. */
  starts: number[];
}
interface HourCount extends HourOfWeek {
  /** On average. */
  people: number;
  /** At each of `starts`. */
  counts: number[];
}

/** When people are free, hour by hour, and the two hours in a row when most of them are. */
export function freeTime(
  blocks: FreeBlock[],
  rehearsals: { startsAt: Date; endsAt: Date }[],
  now: number,
  tz: string,
): Omit<StatsFreeTimeDto, 'people'> {
  const until = now + FREE_DAYS_AHEAD * DAY;
  const marked = new Set(
    blocks
      .filter((b) => b.endsAt.getTime() > now && b.startsAt.getTime() < until)
      .map((b) => b.memberId),
  );
  const hours = hoursAhead(now, tz);
  const best = peopleFree(blocks, hours, BEST_HOURS).reduce((a, b) =>
    b.people > a.people ? b : a,
  );
  const bookedAt = (start: number) =>
    rehearsals.filter((r) =>
      overlaps(
        { start, end: start + BEST_HOURS * HOUR },
        { start: r.startsAt.getTime(), end: r.endsAt.getTime() },
      ),
    ).length;
  return {
    marked: marked.size,
    cells: peopleFree(blocks, hours, 1).map(({ weekday, hour, people }) => ({
      weekday,
      hour,
      people,
    })),
    best:
      best.people > 0
        ? {
            weekday: best.weekday,
            fromHour: best.hour,
            toHour: best.hour + BEST_HOURS,
            people: best.people,
            next: best.starts.map((start, i) => ({
              startsAt: new Date(start).toISOString(),
              people: best.counts[i],
              booked: bookedAt(start),
            })),
          }
        : null,
  };
}

/** How many people are free from each hour on for `length` hours, on the next two such weekdays. */
function peopleFree(
  blocks: FreeBlock[],
  hours: HourOfWeek[],
  length: number,
): HourCount[] {
  const cells = hours
    .filter(({ hour }) => hour + length <= HOURS)
    .map((hour) => ({ ...hour, counts: hour.starts.map(() => 0) }));
  const windows = cells
    .flatMap(({ starts, counts }) =>
      starts.map((start, i) => ({ start, counts, i })),
    )
    .sort((a, b) => a.start - b.start);

  for (const { startsAt, endsAt } of blocks) {
    const last = endsAt.getTime() - length * HOUR;
    for (
      let i = firstFrom(windows, startsAt.getTime());
      i < windows.length && windows[i].start <= last;
      i++
    )
      windows[i].counts[windows[i].i]++;
  }
  // Two counts, so the average is a whole number or a half.
  return cells.map((cell) => ({
    ...cell,
    people: cell.counts.reduce((sum, n) => sum + n, 0) / TIMES,
  }));
}

/** Every hour of the week from Monday. One that has begun is too late to plan, so today's may be missing. */
function hoursAhead(now: number, tz: string): HourOfWeek[] {
  const today = zonedParts(now, tz);
  const hours: HourOfWeek[] = [];
  for (let weekday = 1; weekday <= 7; weekday++) {
    const first = (weekday - today.weekday + 7) % 7;
    for (let hour = 0; hour < HOURS; hour++) {
      const hm = `${String(hour).padStart(2, '0')}:00`;
      const starts = Array.from({ length: TIMES + 1 }, (_, week) =>
        zonedToInstant(
          addDaysYmd(today.ymd, first + 7 * week),
          hm,
          tz,
        ).getTime(),
      );
      hours.push({
        weekday,
        hour,
        starts: starts.filter((start) => start >= now).slice(0, TIMES),
      });
    }
  }
  return hours;
}

/** Index of the first window that starts at or after `time`. */
function firstFrom(windows: { start: number }[], time: number): number {
  let low = 0;
  let high = windows.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (windows[middle].start < time) low = middle + 1;
    else high = middle;
  }
  return low;
}
