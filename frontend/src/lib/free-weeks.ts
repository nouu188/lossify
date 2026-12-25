import { LIMITS } from "@/contracts/constants"
import { DAY, todayYmd, zonedToInstant } from "@/contracts/logic"
import { mondayOf } from "@/lib/month-grid"

/** Of 24 hours each: the endpoint takes no more, and 62 days on the calendar can be an hour longer. */
const LENGTH = LIMITS.rangeMaxDays * DAY

/**
 * The time every page of a show asks for when it needs to know who is free: from Monday of this week on. The same on
 * each, so that one answer does for all of them, and what is known does not have to be asked for again.
 */
export function freeWeeks(timezone: string, now: number) {
  const monday = zonedToInstant(
    mondayOf(todayYmd(timezone, now)),
    "00:00",
    timezone
  )
  return {
    from: monday.toISOString(),
    to: new Date(monday.getTime() + LENGTH).toISOString(),
  }
}
