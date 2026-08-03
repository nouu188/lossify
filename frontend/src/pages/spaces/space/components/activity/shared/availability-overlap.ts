/**
 * Finds the windows on one date where every performer who submitted time is
 * free at the same moment, so a manager can pick a rehearsal slot instead of
 * intersecting several ranges by hand.
 *
 * Times are compared as wall-clock minutes taken from the stored offset string.
 * Every availability slot and session in this product is written in the product
 * timezone, so slicing the clock time avoids converting through a Date and
 * drifting across a day boundary.
 */

export type AvailabilitySlot = {
  memberId: string
  start: string
  end: string
}

export type OverlapWindow = {
  /** `HH:MM`, ready to place straight into a time input. */
  start: string
  end: string
  minutes: number
}

type Interval = { start: number; end: number }

const MINUTES_IN_DAY = 24 * 60

function clockToMinutes(value: string) {
  const hours = Number(value.slice(11, 13))
  const minutes = Number(value.slice(14, 16))
  return hours * 60 + minutes
}

function minutesToClock(value: number) {
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
}

/** Sorts, then joins any intervals that touch or overlap. */
function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort((left, right) => left.start - right.start)
  const merged: Interval[] = []

  for (const interval of sorted) {
    const previous = merged.at(-1)
    if (previous && interval.start <= previous.end) {
      previous.end = Math.max(previous.end, interval.end)
      continue
    }
    merged.push({ ...interval })
  }

  return merged
}

/** Both inputs must already be merged and sorted. */
function intersectIntervals(left: Interval[], right: Interval[]): Interval[] {
  const result: Interval[] = []
  let leftIndex = 0
  let rightIndex = 0

  while (leftIndex < left.length && rightIndex < right.length) {
    const start = Math.max(left[leftIndex].start, right[rightIndex].start)
    const end = Math.min(left[leftIndex].end, right[rightIndex].end)

    if (start < end) {
      result.push({ start, end })
    }

    if (left[leftIndex].end < right[rightIndex].end) {
      leftIndex += 1
    } else {
      rightIndex += 1
    }
  }

  return result
}

/**
 * Returns the windows where every member represented in `slots` is free.
 *
 * Members with no slot on the date are simply absent from `slots`; they are not
 * treated as free, and the caller reports them separately so the manager can
 * see who the suggestion does not account for.
 */
export function findAvailabilityOverlap(
  slots: AvailabilitySlot[],
  { minimumMinutes = 30 }: { minimumMinutes?: number } = {}
): OverlapWindow[] {
  if (slots.length === 0) return []

  const intervalsByMember = new Map<string, Interval[]>()

  for (const slot of slots) {
    const start = clockToMinutes(slot.start)
    const rawEnd = clockToMinutes(slot.end)
    // A slot ending at midnight reads as 00:00; treat it as the end of the day.
    const end = rawEnd === 0 && start > 0 ? MINUTES_IN_DAY : rawEnd
    if (end <= start) continue

    const existing = intervalsByMember.get(slot.memberId) ?? []
    existing.push({ start, end })
    intervalsByMember.set(slot.memberId, existing)
  }

  const perMember = [...intervalsByMember.values()].map(mergeIntervals)
  if (perMember.length === 0) return []

  const overlap = perMember.reduce(intersectIntervals)

  return overlap
    .filter((interval) => interval.end - interval.start >= minimumMinutes)
    .map((interval) => ({
      start: minutesToClock(interval.start),
      end: minutesToClock(interval.end),
      minutes: interval.end - interval.start,
    }))
}

/** `2h`, `90m`, or `1h 30m`, for a chip label. */
export function formatWindowLength(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (hours === 0) return `${remainder}m`
  if (remainder === 0) return `${hours}h`
  return `${hours}h ${remainder}m`
}
