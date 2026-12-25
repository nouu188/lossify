import type { HomeShowDto, RehearsalDto } from "@/contracts/api"
import { findCrossShowOverlaps } from "@/pages/home/rehearsal-overlaps"

/** How many rehearsals after the next one Home has room for. */
export const LATER_ON_HOME = 4

/**
 * Does one of the later rehearsals wait for the reader's answer, or is it at the same time as another one? On a phone
 * they stand above the songs then: what others wait for comes before what there is to practise.
 */
export function asksSomething(
  shows: HomeShowDto[],
  later: RehearsalDto[],
  memberId: string | null
): boolean {
  const clashes = findCrossShowOverlaps(shows.flatMap((s) => s.nextRehearsals))
  return later
    .slice(0, LATER_ON_HOME)
    .some(
      (r) =>
        clashes.has(r.id) ||
        !r.replies.some((reply) => reply.memberId === memberId)
    )
}
