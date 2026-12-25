import type { RehearsalDto } from "@/contracts/api"
import type { Formatter } from "@/lib/format"
import type { Texts } from "@/texts"

const NEWS_MS = 72 * 3_600_000

type Place = Pick<RehearsalDto, "startsAt" | "endsAt" | "location">

/** The time and place before the latest move, while people may still have the old one in mind. */
export function recentMove(
  r: Pick<RehearsalDto, "previous" | "changedAt">,
  now: number
): RehearsalDto["previous"] {
  return r.previous && r.changedAt && now - Date.parse(r.changedAt) < NEWS_MS
    ? r.previous
    : null
}

/** Names only what is different: the time, the place, or both. */
export function moveText(
  t: Texts,
  r: Place,
  previous: Place,
  format: Formatter
): string {
  const { location: place } = previous
  if (previous.startsAt === r.startsAt && previous.endsAt === r.endsAt)
    return t.shared.rehearsal.newPlace({ place })
  const when = format.when(previous.startsAt, previous.endsAt)
  return place === r.location
    ? t.shared.rehearsal.moved({ when })
    : t.shared.rehearsal.movedAway({ when, place })
}
