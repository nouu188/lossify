import { Navigate } from "react-router-dom"

import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { FirstWait } from "@/components/states/first-wait"

/** `/`: signed in → `/app`; otherwise → `/login`. */
export function RootRedirect() {
  const { data, isError, isLoading } = useGetMeQuery()
  if (isLoading) return <FirstWait />
  if (isError || !data) return <Navigate to="/login" replace />
  return (
    <Navigate to={data.memberships.length > 0 ? "/app" : "/no-club"} replace />
  )
}
