import { useEffect } from "react"
import { shallowEqual } from "react-redux"

import { spacesApi } from "@/app/api/endpoints/spaces"
import { useListMembersQuery } from "@/app/api/endpoints/workspace"
import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import type { SpaceMemberDto, SpaceSummaryDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { sortShows } from "@/pages/shows/sort-shows"

export interface PersonToFind {
  id: string
  name: string
  avatarUrl: string | null
  /** Those the reader can open and the person is in, the next one first. */
  shows: SpaceSummaryDto[]
}

const NOBODY: SpaceMemberDto[] = []
/** Each has a list of its own to load. */
const SHOWS_OF_A_MEMBER = 5

/**
 * Everybody the reader may see somewhere anyway: the whole club for whoever may read its list, else the people of their
 * own shows, those ahead first. Loaded from the moment something asks for them.
 */
export function usePeopleToFind(shows: SpaceSummaryDto[]) {
  const { workspaceId, seesMembers } = useSession()
  const now = useNow()
  const { timeZone } = useFormat()
  const { upcoming, past } = sortShows(shows, now, timeZone)
  const club = useListMembersQuery(workspaceId ?? "", {
    skip: !workspaceId || !seesMembers,
  })
  const own = usePeopleOf(
    seesMembers ? [] : [...upcoming, ...past].slice(0, SHOWS_OF_A_MEMBER)
  )
  if (!seesMembers) return own
  return {
    isLoading: club.isLoading,
    people: (club.data ?? []).map(
      ({ id, name, avatarUrl, showIds }): PersonToFind => ({
        id,
        name,
        avatarUrl,
        shows: upcoming.filter((show) => showIds.includes(show.id)),
      })
    ),
  }
}

/** Everybody in these shows, once. */
function usePeopleOf(shows: SpaceSummaryDto[]) {
  const dispatch = useAppDispatch()
  const ids = shows.map((show) => show.id).join()
  useEffect(() => {
    const lists = (ids ? ids.split(",") : []).map((id) =>
      dispatch(spacesApi.endpoints.listSpaceMembers.initiate(id))
    )
    return () => lists.forEach((list) => list.unsubscribe())
  }, [dispatch, ids])
  const lists = useAppSelector(
    (state) =>
      shows.map(({ id }) => {
        const list = spacesApi.endpoints.listSpaceMembers.select(id)(state)
        return list.data ?? (list.isError ? NOBODY : undefined)
      }),
    shallowEqual
  )
  const people = new Map<string, PersonToFind>()
  shows.forEach((show, i) => {
    for (const { memberId: id, name, avatarUrl } of lists[i] ?? NOBODY) {
      const known = people.get(id)
      if (known) known.shows.push(show)
      else people.set(id, { id, name, avatarUrl, shows: [show] })
    }
  })
  return { isLoading: lists.includes(undefined), people: [...people.values()] }
}
