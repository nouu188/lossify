import { CircleUser, Disc3, House, Users, type LucideIcon } from "lucide-react"

import { useSession } from "@/app/session/use-session"
import type { PageTab } from "@/components/shared/tabbed-page"
import { useTexts } from "@/texts"

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Match only the exact path (Home), not its children. */
  end: boolean
}

/** Shared by the sidebar (md+), the bottom navigation (phones) and search. `page`: its name in the texts. */
const NAV_ITEMS = [
  { to: "/app", page: "home", icon: House, end: true },
  { to: "/app/shows", page: "shows", icon: Disc3, end: false },
  {
    to: "/app/club",
    page: "club",
    icon: Users,
    end: false,
    // Only for people who run a show or the club.
    managers: true,
  },
  { to: "/app/me", page: "me", icon: CircleUser, end: false },
] as const

export function useNavItems(): NavItem[] {
  const { pages } = useTexts().common
  const { managesShows } = useSession()
  return NAV_ITEMS.filter((item) => !("managers" in item) || managesShows).map(
    ({ to, page, icon, end }) => ({ to, label: pages[page], icon, end })
  )
}

const CLUB_TABS = [
  { to: "/app/club", page: "overview" },
  { to: "/app/club/people", page: "people", needs: "seesMembers" },
  { to: "/app/club/charts", page: "charts" },
  { to: "/app/club/history", page: "history", needs: "isClubAdmin" },
  { to: "/app/club/settings", page: "settings", needs: "isClubAdmin" },
] as const

export interface ClubTab extends PageTab {
  page: (typeof CLUB_TABS)[number]["page"]
}

/** The tabs of the Club area this person can open, for the area itself and for search. */
export function useClubTabs(): ClubTab[] {
  const { pages } = useTexts().common
  const session = useSession()
  if (!session.managesShows) return []
  return CLUB_TABS.filter((tab) => !("needs" in tab) || session[tab.needs]).map(
    ({ to, page }) => ({
      to,
      page,
      label: pages[page],
      end: page === "overview",
    })
  )
}
