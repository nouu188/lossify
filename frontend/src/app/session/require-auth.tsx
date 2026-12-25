import { useEffect, type ReactNode } from "react"
import { matchPath, Navigate, Outlet, useLocation } from "react-router-dom"

import { api } from "@/app/api/base-api"
import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useSamePerson } from "@/app/session/use-same-person"
import { PageState } from "@/components/states/page-state"
import { LossifyLogo } from "@/components/shared/lossify-logo"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { savedLineup } from "@/lib/stage-memory"
import { useTexts } from "@/texts"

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
  const t = useTexts()
  const location = useLocation()
  const { data: me, error, isLoading, isError, refetch } = useGetMeQuery()
  const ended = useAppSelector((state) => state.appState.session === "ended")
  const showSkeleton = useDelayedPending(isLoading, 400, 200)
  useSamePerson(me?.user.id)

  if (ended) return <SessionEnded />

  const refused =
    isError && (error as { status?: unknown } | undefined)?.status === 401
  // A hall may have a weak signal or none: the stage view opens at once with the lineup saved on this device.
  const stage = matchPath("/app/shows/:spaceId/stage", location.pathname)
  if (
    !me &&
    !refused &&
    stage?.params.spaceId &&
    savedLineup(stage.params.spaceId)
  )
    return children

  if (isLoading) {
    return showSkeleton ? (
      <div className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
        <LossifyLogo className="size-10" />
        <Skeleton className="h-2 w-40" />
      </div>
    ) : null
  }

  if (isError) {
    if (refused) return <ToLogin />
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <PageState
          kind="unavailable"
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => void refetch()}
            >
              {t.common.retry}
            </Button>
          }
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
