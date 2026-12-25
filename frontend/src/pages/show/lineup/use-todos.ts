import { useMemo, useState } from "react"

import { useGetSpaceAvailabilityQuery } from "@/app/api/endpoints/availability"
import { useGetGearQuery } from "@/app/api/endpoints/gear"
import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import type { SongDto, SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { FREE_DAYS_AHEAD } from "@/contracts/constants"
import { DAY, showNeeds } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { memberName } from "@/lib/names"
import { buildTodos } from "@/pages/show/lineup/todos"
import { useTexts } from "@/texts"

const isoSeconds = (ms: number) =>
  new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z")

/** The to-do list needs rehearsals and free time, which only show admins may read, and what nobody brings yet. */
export function useTodos(
  space: SpaceDto,
  songs: SongDto[],
  members: SpaceMemberDto[]
) {
  const now = useNow()
  // Once the show has begun nothing is left to do, and a day later its admins may not read free time any more.
  const skip = !space.canManage || Date.parse(space.eventAt) <= now
  const t = useTexts()
  const format = useFormat()
  // One fixed window per visit: a moving one would refetch every minute.
  const [range] = useState(() => ({
    from: isoSeconds(Date.now()),
    to: isoSeconds(Date.now() + FREE_DAYS_AHEAD * DAY),
  }))
  const { data: rehearsals } = useListRehearsalsQuery(space.id, { skip })
  const { data: availability } = useGetSpaceAvailabilityQuery(
    { sid: space.id, ...range },
    { skip }
  )
  const gear = useGetGearQuery(space.id, { skip })
  return useMemo(() => {
    // All of it at once: a line that comes later would push the setlist down.
    if (skip || !rehearsals || (!gear.data && !gear.isError)) return []
    const needs = showNeeds({
      lineup: space.lineup,
      songs,
      members,
      rehearsals,
      withFreeTime: availability
        ? new Set(
            availability.members
              .filter((m) => m.slots.length > 0)
              .map((m) => m.memberId)
          )
        : null,
      now,
    })
    const things = gear.data?.things ?? []
    return buildTodos(t, {
      needs,
      gear: gear.data
        ? {
            things: things.length,
            here: things.filter((thing) => thing.isHere).length,
            nobody: things.filter((thing) => thing.isOpen).map((x) => x.name),
            daysLeft: format.daysUntil(gear.data.bringBy ?? space.eventAt, now),
          }
        : null,
      lineup: space.lineup,
      songs,
      daysLeft: format.daysUntil(space.eventAt, now),
      isBooked: rehearsals.some((r) => Date.parse(r.endsAt) > now),
      nameOf: (id) => memberName(t, members, id),
    })
  }, [
    t,
    skip,
    rehearsals,
    availability,
    gear.data,
    gear.isError,
    space,
    songs,
    members,
    now,
    format,
  ])
}
