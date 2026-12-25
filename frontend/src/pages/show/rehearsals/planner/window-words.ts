import { overlaps, type RankedWindow } from "@/contracts/logic"
import type { FreeTimeSaid } from "@/lib/free-time"
import { compareNames } from "@/lib/names"
import type { TextsOf } from "@/texts/packs"

/**
 * The best times without those that offer nothing new: a better one overlaps them and already has everybody who is free
 * then. So an evening is there once, unless other people could come at another hour.
 */
export function distinctWindows(ranked: RankedWindow[]): RankedWindow[] {
  const kept: RankedWindow[] = []
  for (const window of ranked)
    if (
      !kept.some(
        (better) =>
          overlaps(better, window) &&
          window.availableIds.every((id) => better.availableIds.includes(id))
      )
    )
      kept.push(window)
  return kept
}

/**
 * Who is not free at a suggested time: "Hướng and Minh An marked other times. Hà Thu is at another rehearsal." Those who
 * have marked nothing are the same people at every time, so the line above the list says it once.
 */
export function windowWords(
  t: TextsOf<"show">,
  { start, missingIds, busyIds }: RankedWindow,
  {
    nameOf,
    saidAbout,
  }: {
    nameOf: (memberId: string) => string
    /** What their free time says about a time they are not free at. */
    saidAbout: (memberId: string, start: number) => FreeTimeSaid
  }
): string {
  const { times } = t.planner
  if (missingIds.length === 0) return times.everyone
  const names = (ids: string[]) => ids.map(nameOf).sort(compareNames)
  const whoSaid = (said: FreeTimeSaid) =>
    missingIds.filter(
      (id) => !busyIds.includes(id) && saidAbout(id, start) === said
    )
  const otherTimes = whoSaid("other-times")
  const notThatWeek = whoSaid("not-that-week")
  return [
    otherTimes.length > 0 && times.otherTimes({ names: names(otherTimes) }),
    notThatWeek.length > 0 && times.notThatWeek({ names: names(notThatWeek) }),
    busyIds.length > 0 && times.elsewhere({ names: names(busyIds) }),
  ]
    .filter(Boolean)
    .join(" ")
}

/** For a time with more room than the rehearsal takes. It only "works" when nobody is missing. */
export const roomWords = (
  t: TextsOf<"show">,
  { availableIds, missingIds }: RankedWindow,
  /** From "19:30" to "22:00". */
  room: { from: string; to: string }
): string =>
  missingIds.length === 0
    ? t.planner.times.anyTime(room)
    : t.planner.times.sameFree({ people: availableIds.length, ...room })
