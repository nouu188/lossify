import { CalendarDays, MapPin } from "lucide-react"
import { NavLink, Outlet, useParams } from "react-router-dom"

import { useAppSelector } from "@/app/hooks"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SPACE_STATUS_LABELS } from "@/domain/statuses"

const tabs = [
  { label: "Overview", path: "overview" },
  { label: "Finalized songs", path: "songs" },
  { label: "Picking songs", path: "picking" },
  { label: "Members", path: "members" },
  { label: "Activity", path: "activity" },
]

export function SpaceLayout() {
  const { spaceId = "" } = useParams()
  const space = useAppSelector((state) => state.spaces.entities[spaceId])

  if (!space) {
    return <p className="text-sm text-muted-foreground">Space not found.</p>
  }

  return (
    <div className="space-y-6">
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Badge variant="outline">{SPACE_STATUS_LABELS[space.status]}</Badge>
            <h1 className="mt-3 text-2xl font-semibold tracking-normal">
              {space.name}
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
              {space.description}
            </p>
          </div>
          <div className="space-y-1 text-sm text-muted-foreground">
            <p className="flex items-center gap-2">
              <CalendarDays className="size-4" />
              {new Date(space.eventDate).toLocaleDateString()}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="size-4" />
              {space.venue}
            </p>
          </div>
        </div>
        <nav
          className="mt-6 flex gap-1 overflow-x-auto"
          aria-label="Space sections"
        >
          {tabs.map((tab) => (
            <Button
              key={tab.path}
              variant="ghost"
              render={<NavLink to={tab.path} />}
            >
              {tab.label}
            </Button>
          ))}
        </nav>
        <Separator />
      </section>
      <Outlet />
    </div>
  )
}
