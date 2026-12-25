import type { RehearsalDto } from "@/contracts/api"
import { MINUTE } from "@/contracts/logic"
import type { Texts } from "@/texts"

/** People arrive a little earlier, and from then on this rehearsal is what matters. */
const ARRIVING = 15 * MINUTE

/** From 15 minutes before the start until the end. */
export const isOn = (
  r: Pick<RehearsalDto, "startsAt" | "endsAt">,
  now: number
): boolean =>
  Date.parse(r.startsAt) - ARRIVING <= now && now < Date.parse(r.endsAt)

/** "Now", "Starts in 10 min", or null while it is further away. For a rehearsal that is not over. */
export function nowWords(
  t: Texts,
  startsAt: string,
  now: number
): string | null {
  const left = Date.parse(startsAt) - now
  if (left <= 0) return t.shared.rehearsal.now
  return left <= ARRIVING
    ? t.shared.rehearsal.startsIn(Math.ceil(left / MINUTE))
    : null
}
