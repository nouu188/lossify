import { zonedParts } from "@/contracts/logic"

export interface DayGroup<T> {
  /** "YYYY-MM-DD" in the club zone. */
  ymd: string
  items: T[]
}

/** Groups by start day in the club zone, soonest first. */
export function groupByDay<T extends { startsAt: string }>(
  items: T[],
  timeZone: string
): DayGroup<T>[] {
  const sorted = [...items].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)
  )
  const groups: DayGroup<T>[] = []
  for (const item of sorted) {
    const ymd = zonedParts(Date.parse(item.startsAt), timeZone).ymd
    const last = groups[groups.length - 1]
    if (last && last.ymd === ymd) last.items.push(item)
    else groups.push({ ymd, items: [item] })
  }
  return groups
}

/** Splits into rehearsals still to come (endsAt > now) and finished ones, each ascending. */
export function splitUpcoming<T extends { endsAt: string; startsAt: string }>(
  items: T[],
  now: number
): { upcoming: T[]; past: T[] } {
  const sorted = [...items].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)
  )
  return {
    upcoming: sorted.filter((item) => Date.parse(item.endsAt) > now),
    past: sorted.filter((item) => Date.parse(item.endsAt) <= now),
  }
}
