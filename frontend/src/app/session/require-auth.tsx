import { useEffect, type ReactNode } from "react"
import { matchPath, Navigate, Outlet, useLocation } from "react-router-dom"

import { api } from "@/app/api/base-api"
import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useSamePerson } from "@/app/session/use-same-person"
import { useStartWait } from "@/app/start-mark"
import { useOwnLanguageWait } from "@/features/language/use-own-language"
import { FirstWait } from "@/components/states/first-wait"
import { PageState } from "@/components/states/page-state"
import { notTheirConnection } from "@/lib/problem"
import { savedLineup } from "@/lib/stage-memory"

function ToLogin() {
  const { pathname, search } = useLocation()
  return (
    <Navigate
      to={`/login?returnTo=${encodeURIComponent(pathname + search)}`}
      replace
    />
  )
}

/** The page goes at once, with everything loaded for it: whoever looks next may be somebody else. Drafts stay. */
export function SessionEnded() {
  const dispatch = useAppDispatch()
  useEffect(() => {
    dispatch(api.util.resetApiState())
  }, [dispatch])
  return <ToLogin />
}

/**
 * Guards `/app/*` (club members) and `/no-club` (signed in, no club yet).
 */
export function RequireAuth({
  allowNoClub = false,
  children = <Outlet />,
}: {
  allowNoClub?: boolean
  children?: ReactNode
}) {
  const location = useLocation()
  const { data: me, error, isLoading, refetch } = useGetMeQuery()
  const ended = useAppSelector((state) => state.appState.session === "ended")
  const waits = useStartWait(useOwnLanguageWait(me ?? undefined) || isLoading)
  useSamePerson(me?.user.id)

  if (ended) return <SessionEnded />

  const refused = (error as { status?: unknown } | undefined)?.status === 401
  // A hall may have a weak signal or none: the stage view opens at once with the lineup saved on this device.
  const stage = matchPath("/app/shows/:spaceId/stage", location.pathname)
  if (
    !me &&
    !refused &&
    stage?.params.spaceId &&
    savedLineup(stage.params.spaceId)
  )
    return children

  if (waits) return <FirstWait />
  if (refused) return <ToLogin />
  // Asked for again and not answered, it changes nothing: the page stays, and the event stream asks once more.
  if (error && !me) {
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <PageState
          kind="unavailable"
          description={notTheirConnection(error)}
          onRetry={() => void refetch()}
        />
      </div>
    )
  }

  // Logged out here: whoever signs in next must not be sent back to this page.
  if (!me) return <Navigate to="/login" replace />

  const hasClub = me.memberships.length > 0
  if (!allowNoClub && !hasClub) return <Navigate to="/no-club" replace />
  if (allowNoClub && hasClub) return <Navigate to="/app" replace />
  return children
}
