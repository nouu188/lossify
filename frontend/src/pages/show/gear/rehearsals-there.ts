import type { RehearsalDto, SpaceDto } from "@/contracts/api"
import { DAY, normalizeText } from "@/contracts/logic"

const OFFERED = 3

/** Rehearsals at the venue in the week before the show, the latest first: that is when clubs carry their things there. */
export const rehearsalsThere = (
  rehearsals: RehearsalDto[],
  { eventAt, venue }: Pick<SpaceDto, "eventAt" | "venue">,
  now: number
): RehearsalDto[] =>
  rehearsals
    .filter((r) => {
      const start = Date.parse(r.startsAt)
      const show = Date.parse(eventAt)
      return (
        start > now &&
        start < show &&
        start >= show - 7 * DAY &&
        normalizeText(r.location) === normalizeText(venue)
      )
    })
    .toSorted((a, b) => b.startsAt.localeCompare(a.startsAt))
    .slice(0, OFFERED)
