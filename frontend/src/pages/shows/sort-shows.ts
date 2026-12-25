import { showPhase } from "@/contracts/logic"

export interface SortedShows<T> {
  /** Not yet over (this week included), soonest first. */
  upcoming: T[]
  /** Event day is over, most recent first. */
  past: T[]
}

/** Computed on the client so the split follows the club's date, not the device's. */
export function sortShows<T extends { id: string; eventAt: string }>(
  shows: readonly T[],
  now: number,
  timeZone: string
): SortedShows<T> {
  const upcoming: T[] = []
  const past: T[] = []
  for (const show of shows) {
    if (showPhase(Date.parse(show.eventAt), now, timeZone) === "past")
      past.push(show)
    else upcoming.push(show)
  }
  upcoming.sort((a, b) => Date.parse(a.eventAt) - Date.parse(b.eventAt))
  past.sort((a, b) => Date.parse(b.eventAt) - Date.parse(a.eventAt))
  return { upcoming, past }
}
