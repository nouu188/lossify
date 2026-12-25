import { Link, Outlet } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { EmptyState } from "@/components/states/empty-state"
import { Button } from "@/components/ui/button"
import { useTexts } from "@/texts"

/** Inside the Club area: the tabs of club admins. */
export function RequireClubAdmin() {
  const { state: words } = useTexts().shared
  const { isClubAdmin } = useSession()
  if (isClubAdmin) return <Outlet />
  return (
    <ClosedTab
      title={words.clubAdminsOnly}
      description={words.clubAdminsOnlyWhy}
    />
  )
}

/** A tab of the Club area that is not for the reader. Somebody who runs shows can still get there by a link. */
export function ClosedTab(why: { title: string; description: string }) {
  const { state: words } = useTexts().shared
  return (
    <EmptyState
      kind="no-results"
      {...why}
      action={
        <Button nativeButton={false} render={<Link to="/app/club" />}>
          {words.openOverview}
        </Button>
      }
    />
  )
}
