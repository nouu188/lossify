import { useEffect } from "react"
import { useParams } from "react-router-dom"

import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { useAppDispatch } from "@/app/hooks"
import { workspaceSelected } from "@/features/app-state/app-state-slice"

/**
 * The show named by `:spaceId` in the URL. Used by every show-level page.
 * `isMember` is false for club admins who are not in the show.
 */
export function useSpaceRoute() {
  const { spaceId = "" } = useParams()
  const query = useGetSpaceQuery(spaceId, { skip: spaceId === "" })
  const space = query.data
  const workspaceId = space?.workspaceId
  const dispatch = useAppDispatch()
  // A link in a chat can lead to a show of another club of theirs. The rest of the app follows.
  useEffect(() => {
    if (workspaceId) dispatch(workspaceSelected(workspaceId))
  }, [workspaceId, dispatch])

  return {
    spaceId,
    space,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    canManage: space?.canManage === true,
    isMember: space?.myRole != null,
  }
}
