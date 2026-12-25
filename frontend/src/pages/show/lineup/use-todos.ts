import { useMemo } from "react"

import { useGetSpaceAvailabilityQuery } from "@/app/api/endpoints/availability"
import { useGetGearQuery } from "@/app/api/endpoints/gear"
import { useListPollsQuery } from "@/app/api/endpoints/rehearsal-polls"
import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { useSession } from "@/app/session/use-session"
import type { SongDto, SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { FREE_DAYS_AHEAD } from "@/contracts/constants"
import { DAY, showNeeds } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { freeWeeks } from "@/lib/free-weeks"
import { memberName } from "@/lib/names"
import { plannedWith, spanOfTime } from "@/lib/polls"
import { buildTodos } from "@/pages/show/lineup/todos"
import { useTexts } from "@/texts"

/** Once the show has begun nothing is left to do, and a day later its admins may not read free time any more. */
const hasNoTodos = (space: SpaceDto, now: number) =>
  !space.canManage || Date.parse(space.eventAt) <= now

/** Whether something that the list is made of is still on its way. */
export function useTodosLoading(space: SpaceDto | undefined) {
  const now = useNow()
  const { timezone } = useSession()
  const sid = space?.id ?? ""
  const skip = !space || hasNoTodos(space, now)
  const rehearsals = useListRehearsalsQuery(sid, { skip })
  const polls = useListPollsQuery(sid, { skip })
  const gear = useGetGearQuery(sid, { skip })
  const freeTime = useGetSpaceAvailabilityQuery(
    { sid, ...freeWeeks(timezone, now) },
    { skip }
  )
  return [rehearsals, polls, gear, freeTime].some((query) => query.isLoading)
}

/** The to-do list needs rehearsals and free time, which only show admins may read, and what nobody brings yet. */
export function useTodos(
  space: SpaceDto,
  songs: SongDto[],
  members: SpaceMemberDto[]
) {
  const now = useNow()
  const skip = hasNoTodos(space, now)
  const t = useTexts()
  const format = useFormat()
  const { timezone } = useSession()
  const { data: rehearsals } = useListRehearsalsQuery(space.id, { skip })
  const polls = useListPollsQuery(space.id, { skip })
  const freeTime = useGetSpaceAvailabilityQuery(
    { sid: space.id, ...freeWeeks(timezone, now) },
    { skip }
  )
  const gear = useGetGearQuery(space.id, { skip })
  return useMemo(() => {
    // All of it at once: a line that comes later would push the setlist down.
    if (
      skip ||
      !rehearsals ||
      (!polls.data && !polls.isError) ||
      (!gear.data && !gear.isError) ||
      (!freeTime.data && !freeTime.isError)
    )
      return []
    const isSoon = (slot: { startsAt: string; endsAt: string }) => {
      const { start, end } = spanOfTime(slot)
      return end > now && start < now + FREE_DAYS_AHEAD * DAY
    }
    const planned = plannedWith(rehearsals, polls.data ?? [])
    const needs = showNeeds({
      lineup: space.lineup,
      songs,
      members,
      rehearsals: planned,
      withFreeTime: freeTime.data
        ? new Set(
            freeTime.data.members
              .filter((m) => m.slots.some(isSoon))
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
      isBooked: planned.some((r) => Date.parse(r.endsAt) > now),
      nameOf: (id) => memberName(t, members, id),
    })
  }, [
    t,
    skip,
    rehearsals,
    polls.data,
    polls.isError,
    freeTime.data,
    freeTime.isError,
    gear.data,
    gear.isError,
    space,
    songs,
    members,
    now,
    format,
  ])
}
