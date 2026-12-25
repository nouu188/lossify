import { Link, Outlet, useLocation } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { TabbedPage } from "@/components/shared/tabbed-page"
import { PageState } from "@/components/states/page-state"
import { Button } from "@/components/ui/button"
import { useClubTabs } from "@/layouts/nav-items"
import { useTexts } from "@/texts"

/** The frame of the Club area: the club's name and the tabs this person may open. The server decides what is in them. */
export default function ClubLayout() {
  const t = useTexts("club")
  const { membership, managesShows } = useSession()
  const { pathname } = useLocation()
  const tabs = useClubTabs()
  if (!membership) return null
  if (!managesShows)
    return (
      <PageState
        kind="forbidden"
        description={t.club.forbidden}
        action={
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link to="/app" />}
          >
            {t.common.goHome}
          </Button>
        }
      />
    )

  const openTab = tabs.find(({ to, end }) =>
    end ? pathname.replace(/\/$/, "") === to : pathname.startsWith(to)
  )
  const club = membership.workspaceName
  const title = openTab ? `${openTab.label}, ${club}` : club
  return (
    <TabbedPage
      label={t.club.sections}
      tabs={tabs}
      header={
        <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-1 md:px-8 md:pt-10 md:pb-3 md:[@media(height<50rem)]:pt-6">
          <h1 className="font-poster text-title wrap-anywhere">{club}</h1>
        </div>
      }
    >
      <title>{`${title} · Lossify`}</title>
      <Outlet />
    </TabbedPage>
  )
}
