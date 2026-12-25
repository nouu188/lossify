import { useGetAiStatusQuery } from "@/app/api/endpoints/ai"
import { useGetClubOverviewQuery } from "@/app/api/endpoints/club"
import { useGetHomeQuery } from "@/app/api/endpoints/home"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useShortWait } from "@/hooks/use-short-wait"

/**
 * After signing in: whether Home has something to show, so that the next picture is Home and not an empty column. The
 * page before it stays until then, for a second at most. With `isWanted` false nothing is asked for.
 */
export function useHomeReady(isWanted: boolean): boolean {
  const { workspaceId, managesShows } = useSession()
  const wid = workspaceId ?? ""
  const skip = !isWanted || !workspaceId
  const home = useGetHomeQuery(wid, { skip })
  const spaces = useListSpacesQuery(wid, { skip })
  const ai = useGetAiStatusQuery(wid, { skip })
  const overview = useGetClubOverviewQuery(wid, { skip: skip || !managesShows })
  const { waits } = useShortWait(
    [home, spaces, ai, overview].some((query) => query.isLoading)
  )
  return !waits
}
