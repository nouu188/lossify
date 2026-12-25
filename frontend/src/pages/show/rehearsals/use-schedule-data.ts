import { useEffect, useMemo } from "react"
import { shallowEqual } from "react-redux"

import { useGetSpaceAvailabilityQuery } from "@/app/api/endpoints/availability"
import { useListPollsQuery } from "@/app/api/endpoints/rehearsal-polls"
import {
  rehearsalsApi,
  useListRehearsalsQuery,
} from "@/app/api/endpoints/rehearsals"
import { useListSongsQuery } from "@/app/api/endpoints/songs"
import {
  useListSpaceMembersQuery,
  useListSpacesQuery,
} from "@/app/api/endpoints/spaces"
import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import type {
  RehearsalDto,
  RehearsalPollDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import {
  DAY,
  isOverForAdmins,
  todayYmd,
  zonedToInstant,
  type Interval,
} from "@/contracts/logic"
import { mondayOf } from "@/lib/month-grid"
import { toInterval } from "@/pages/availability/free-hours"
import { otherShowsBookings } from "@/pages/show/rehearsals/bookings"

/** Of 24 hours each: the endpoint takes no more, and 62 days on the calendar can be an hour longer. */
const FREE_TIME = LIMITS.rangeMaxDays * DAY
const NO_ROWS: RehearsalDto[] = []
const NO_POLLS: RehearsalPollDto[] = []

/** Rehearsals, songs and people of one show, indexed for the rehearsal screens. */
export function useScheduleData(spaceId: string) {
  const skip = spaceId === ""
  const rehearsals = useListRehearsalsQuery(spaceId, { skip })
  const polls = useListPollsQuery(spaceId, { skip })
  const songs = useListSongsQuery(spaceId, { skip })
  const members = useListSpaceMembersQuery(spaceId, { skip })

  const songById = useMemo(
    () => new Map<string, SongDto>((songs.data ?? []).map((s) => [s.id, s])),
    [songs.data]
  )
  const memberById = useMemo(
    () =>
      new Map<string, SpaceMemberDto>(
        (members.data ?? []).map((m) => [m.memberId, m])
      ),
    [members.data]
  )

  return {
    rehearsals: rehearsals.data ?? NO_ROWS,
    /** Those without a time yet. */
    polls: polls.data ?? NO_POLLS,
    songById,
    memberById,
    isLoading:
      rehearsals.isLoading ||
      polls.isLoading ||
      songs.isLoading ||
      members.isLoading,
    /** The rehearsals here may be about to change. */
    isFetching: rehearsals.isFetching || polls.isFetching,
    isError:
      rehearsals.isError || polls.isError || songs.isError || members.isError,
    hasData:
      rehearsals.data !== undefined &&
      polls.data !== undefined &&
      songs.data !== undefined &&
      members.data !== undefined,
    refetch: () => {
      void rehearsals.refetch()
      void polls.refetch()
      void songs.refetch()
      void members.refetch()
    },
  }
}

/**
 * What the club's other shows have booked, so a coordinator sees that somebody is needed in two places before it is
 * booked. `busyByMember` covers every show; the ones the caller can open add their name and room.
 */
export function useOtherShows(
  spaceId: string,
  busyByMember: Map<string, Interval[]> | null,
  enabled: boolean
) {
  const dispatch = useAppDispatch()
  const { workspaceId } = useSession()
  const spaces = useListSpacesQuery(workspaceId ?? "", {
    skip: !workspaceId || !enabled,
  })
  const showNames = useMemo(
    () => new Map((spaces.data ?? []).map((s) => [s.id, s.name])),
    [spaces.data]
  )
  const key = [...showNames.keys()].filter((id) => id !== spaceId).join(",")

  useEffect(() => {
    const ids = key ? key.split(",") : []
    const subscriptions = ids.map((id) =>
      dispatch(rehearsalsApi.endpoints.listRehearsals.initiate(id))
    )
    return () => subscriptions.forEach((s) => s.unsubscribe())
  }, [dispatch, key])

  const readable = useAppSelector((state) => {
    const ids = key ? key.split(",") : []
    const rows = ids.flatMap(
      (id) =>
        rehearsalsApi.endpoints.listRehearsals.select(id)(state).data ?? []
    )
    return rows.length === 0 ? NO_ROWS : rows
  }, shallowEqual)
  const bookings = useMemo(
    () => otherShowsBookings(readable, busyByMember),
    [readable, busyByMember]
  )

  return { showNames, bookings }
}

/**
 * When the show's people are free, and when another show needs them, from Monday of this week on: what somebody marked
 * for a day that is over says that they have thought about the week. For club admins, and for the admins of the show as
 * long as it is not over for them. `isClosed`: the reader runs the show, but may not read this any more.
 */
export function useFreeTime(
  space: SpaceDto | undefined,
  now: number,
  enabled = true
) {
  const { timezone, isClubAdmin } = useSession()
  const canManage = space?.canManage === true
  const isClosed =
    canManage && !isClubAdmin && isOverForAdmins(Date.parse(space.eventAt), now)
  const monday = zonedToInstant(
    mondayOf(todayYmd(timezone, now)),
    "00:00",
    timezone
  )
  const range = {
    from: monday.toISOString(),
    to: new Date(monday.getTime() + FREE_TIME).toISOString(),
  }
  const query = useGetSpaceAvailabilityQuery(
    { sid: space?.id ?? "", ...range },
    // Nobody tells this page when a show the caller is not in books a rehearsal, so every visit asks again.
    {
      skip: !canManage || isClosed || !enabled,
      refetchOnMountOrArgChange: true,
    }
  )
  const byMember = useMemo(() => {
    const members = query.data?.members
    if (!members)
      return { slotsByMember: null, busyByMember: null, helpByMember: null }
    return {
      slotsByMember: new Map(
        members.map((m) => [m.memberId, m.slots.map(toInterval)])
      ),
      busyByMember: new Map(
        members.map((m) => [m.memberId, m.busy.map(toInterval)])
      ),
      helpByMember: new Map(members.map((m) => [m.memberId, m.help])),
    }
  }, [query.data])
  /** None of them says anything about times after `knownUntil`. */
  return {
    ...byMember,
    isClosed,
    knownUntil: Date.parse(range.to),
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: () => void query.refetch(),
  }
}
