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

/** Its first time was chosen together a short while ago, and people may not know yet which one it is. */
export const isJustSet = (
  r: Pick<RehearsalDto, "previous" | "changedAt">,
  now: number
): boolean =>
  !r.previous && r.changedAt !== null && now - Date.parse(r.changedAt) < NEWS_MS

/** What is new about its time or place. null: nothing. */
export function newsText(
  t: Texts,
  r: Place & Pick<RehearsalDto, "previous" | "changedAt">,
  now: number,
  format: Formatter
): string | null {
  const previous = recentMove(r, now)
  if (previous) return moveText(t, r, previous, format)
  return isJustSet(r, now) ? t.shared.rehearsal.timeSet : null
}

/** A move is something to watch out for. That a time is set is only good to know. */
export const newsTone = (
  r: Pick<RehearsalDto, "previous" | "changedAt">,
  now: number
): string | undefined => (recentMove(r, now) ? "text-warning-text" : undefined)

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
