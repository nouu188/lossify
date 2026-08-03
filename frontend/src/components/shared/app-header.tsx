import { Bell, Search } from "lucide-react"
import { useLocation, useParams } from "react-router-dom"

import { useAppSelector } from "@/app/hooks"
import { ThemeToggle } from "@/components/shared/theme-toggle"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

const routeLabels: Record<string, string> = {
  spaces: "Spaces",
  assignments: "My Assignments",
  members: "Members",
  profile: "Profile",
  admin: "Admin",
  overview: "Overview",
  songs: "Songs",
  activity: "Activity",
}

export function AppHeader() {
  const location = useLocation()
  const { spaceId } = useParams()
  const currentSpace = useAppSelector((state) =>
    spaceId ? state.spaces.entities[spaceId] : undefined
  )
  const segments = location.pathname.split("/").filter(Boolean)
  const lastSegment = segments.at(-1) ?? "spaces"
  const pageLabel = currentSpace?.name ?? routeLabels[lastSegment] ?? "Lossify"

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:px-6">
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-5" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{pageLabel}</p>
        {currentSpace && (
          <p className="truncate text-xs text-muted-foreground">Lossless</p>
        )}
      </div>
      {/* Both are not built yet. Say so in the tooltip instead of letting a
          live-looking control do nothing when pressed. */}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled
              focusableWhenDisabled
              aria-label="Search"
            >
              <Search />
            </Button>
          }
        />
        <TooltipContent>Search is not available yet</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled
              focusableWhenDisabled
              aria-label="Notifications"
            >
              <Bell />
            </Button>
          }
        />
        <TooltipContent>Notifications are not available yet</TooltipContent>
      </Tooltip>
      <ThemeToggle />
    </header>
  )
}
