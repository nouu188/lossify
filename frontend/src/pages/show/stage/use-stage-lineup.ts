import { useEffect, useMemo, useState, useSyncExternalStore } from "react"

import { useListSongsQuery } from "@/app/api/endpoints/songs"
import {
  useGetSpaceQuery,
  useListSpaceMembersQuery,
} from "@/app/api/endpoints/spaces"
import { useAppSelector } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { isNotFound } from "@/lib/problem"
import { runningOrder } from "@/pages/show/setlist/running-order"
import {
  forgetLineup,
  saveLineup,
  savedLineup,
  type SavedLineup,
} from "@/lib/stage-memory"

/** How long a slow connection may take before the reader is told they see a saved copy. */
const SLOW_MS = 1500

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange)
  window.addEventListener("offline", onChange)
  return () => {
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
  }
}

/** The running order as the server has it, or as this device last saw it when there is no connection. */
export function useStageLineup(spaceId: string) {
  const { memberId } = useSession()
  const hasNetwork = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine
  )
  // Wi-Fi can be there and lead nowhere: useRealtime finds out.
  const isAnswered = useAppSelector((state) => state.appState.online)
  const online = hasNetwork && isAnswered
  const [saved] = useState(() => savedLineup(spaceId))
  const space = useGetSpaceQuery(spaceId)
  const songs = useListSongsQuery(spaceId)
  const members = useListSpaceMembersQuery(spaceId)
  const queries = [space, songs, members]

  const loadedAt = Math.min(
    ...queries.map((query) => query.fulfilledTimeStamp ?? 0)
  )
  const live = useMemo<SavedLineup | null>(
    () =>
      space.data && songs.data && members.data
        ? {
            savedAt: loadedAt,
            workspaceId: space.data.workspaceId,
            showName: space.data.name,
            memberId,
            order: runningOrder(space.data.lineup, songs.data, members.data),
          }
        : null,
    [space.data, songs.data, members.data, loadedAt, memberId]
  )
  const gone = queries.some(
    (query) => query.error !== undefined && isNotFound(query.error)
  )
  const failed = queries.some((query) => query.isError)
  const slow = useDelayedPending(!live && !failed, SLOW_MS, 0)

  useEffect(() => {
    if (gone) forgetLineup(spaceId)
    else if (live) saveLineup(spaceId, live)
  }, [gone, live, spaceId])

  const lineup = gone ? null : (live ?? saved)
  return {
    lineup,
    gone,
    failed,
    /** Set when what is on screen may be out of date: the time it was loaded. */
    savedAt: lineup && (!online || failed || slow) ? lineup.savedAt : null,
    retry: () => queries.forEach((query) => void query.refetch()),
  }
}
