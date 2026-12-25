import { pictureDay } from "@/contracts/logic"

export interface PictureDayGroup<T> {
  /** "2026-12-26" */
  key: string
  /** A moment on that day by the calendar, for its name. Pictures after midnight belong to the evening before. */
  at: string
  is: "rehearsal" | "show" | "day"
  pictures: T[]
}

/** A picture day begins at six in the morning. */
const SHIFT = 6 * 3_600_000

/**
 * The album by days: the newest first, inside a day as it went. The day is called after what the show had then, a
 * rehearsal or the evening itself, and has only its date otherwise.
 */
export function backstageDays<T extends { id: string; takenAt: string }>(
  pictures: readonly T[],
  {
    rehearsals,
    eventAt,
    timeZone,
  }: {
    rehearsals: readonly { startsAt: string }[]
    eventAt: string
    timeZone: string
  }
): PictureDayGroup<T>[] {
  const dayOf = (iso: string) => pictureDay(Date.parse(iso), timeZone)
  const show = dayOf(eventAt)
  const rehearsed = new Set(rehearsals.map(({ startsAt }) => dayOf(startsAt)))
  const days = new Map<string, T[]>()
  for (const picture of pictures) {
    const key = dayOf(picture.takenAt)
    days.set(key, [...(days.get(key) ?? []), picture])
  }
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, ofDay]) => {
      const inOrder = ofDay.sort(
        (a, b) => a.takenAt.localeCompare(b.takenAt) || a.id.localeCompare(b.id)
      )
      return {
        key,
        at: new Date(Date.parse(inOrder[0].takenAt) - SHIFT).toISOString(),
        is: key === show ? "show" : rehearsed.has(key) ? "rehearsal" : "day",
        pictures: inOrder,
      }
    })
}
