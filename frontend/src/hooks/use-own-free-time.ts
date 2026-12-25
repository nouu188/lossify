import { useMemo } from "react"

import { useListSlotsQuery } from "@/app/api/endpoints/availability"
import { useSession } from "@/app/session/use-session"
import { LIMITS } from "@/contracts/constants"
import { DAY, todayYmd, zonedToInstant } from "@/contracts/logic"
import { useNow } from "@/hooks/use-now"
import { spanOfTime } from "@/lib/polls"

/** What the reader has filled in from today on, as far ahead as it can be asked for. `slots` null: not known. */
export function useOwnFreeTime(enabled = true) {
  const { workspaceId, memberId, timezone } = useSession()
  const today = zonedToInstant(
    todayYmd(timezone, useNow()),
    "00:00",
    timezone
  ).getTime()
  const { data, isLoading } = useListSlotsQuery(
    {
      wid: workspaceId ?? "",
      memberId: memberId ?? "",
      from: new Date(today).toISOString(),
      // Of 24 hours each: the endpoint takes no more.
      to: new Date(today + LIMITS.rangeMaxDays * DAY).toISOString(),
    },
    { skip: !enabled || !workspaceId || !memberId }
  )
  const slots = useMemo(() => data?.slots.map(spanOfTime) ?? null, [data])
  return { slots, isLoading }
}
