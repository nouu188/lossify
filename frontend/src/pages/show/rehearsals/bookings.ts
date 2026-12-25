import type { RehearsalDto } from "@/contracts/api"
import { coversRange, type Interval } from "@/contracts/logic"

/** A rehearsal somewhere in the club: when it is, and whom and which room it takes. */
export interface Booking extends Interval {
  id: string
  /** Empty when the caller cannot open that show. */
  spaceId: string
  location: string
  calledMemberIds: string[]
}

export const toBooking = (r: RehearsalDto): Booking => ({
  id: r.id,
  spaceId: r.spaceId,
  start: Date.parse(r.startsAt),
  end: Date.parse(r.endsAt),
  location: r.location,
  calledMemberIds: r.calledMemberIds,
})

/**
 * What the other shows have booked. `readable` are the rehearsals the caller can open. For the rest the server only
 * says when somebody is busy, so they become bookings without a show or a place.
 */
export function otherShowsBookings(
  readable: RehearsalDto[],
  busyByMember: Map<string, Interval[]> | null
): Booking[] {
  const known = readable.map(toBooking)
  const hidden = new Map<string, Booking>()
  for (const [memberId, times] of busyByMember ?? []) {
    const explained = known.filter((b) => b.calledMemberIds.includes(memberId))
    for (const { start, end } of times) {
      // The server joins rehearsals that touch, so one busy time can be two of the known ones.
      if (coversRange(explained, start, end)) continue
      const id = `${start}-${end}`
      const booking = hidden.get(id) ?? {
        id,
        spaceId: "",
        start,
        end,
        location: "",
        calledMemberIds: [],
      }
      hidden.set(id, {
        ...booking,
        calledMemberIds: [...booking.calledMemberIds, memberId],
      })
    }
  }
  return [...known, ...hidden.values()]
}
