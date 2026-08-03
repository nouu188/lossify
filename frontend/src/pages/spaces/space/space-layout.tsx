import { CalendarDays, MapPin } from "lucide-react"
import { NavLink, Outlet, useParams } from "react-router-dom"

import { useAppSelector } from "@/app/hooks"
import { SpectrumRail } from "@/components/shared/spectrum-rail"
import { Badge } from "@/components/ui/badge"
import {
  SPACE_STATUS_LABELS,
  SPACE_STATUS_RAIL,
  SPACE_STATUS_VARIANTS,
} from "@/domain/statuses"
import { cn } from "@/lib/utils"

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
      <section className="motion-rise">
        <SpectrumRail
          color={SPACE_STATUS_RAIL[space.status]}
          bars={40}
          className="mb-5"
        />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Badge variant={SPACE_STATUS_VARIANTS[space.status]}>
              {space.status === "ready" && (
                <span className="live-dot size-1.5" aria-hidden="true" />
              )}
              {SPACE_STATUS_LABELS[space.status]}
            </Badge>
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
        {/* The underline grows from the center on activation, so switching
            sections reads as the indicator moving rather than blinking. */}
        <nav
          className="mt-6 flex gap-1 overflow-x-auto border-b"
          aria-label="Space sections"
        >
          {tabs.map((tab) => (
            <NavLink
              key={tab.path}
              to={tab.path}
              className={({ isActive }) =>
                cn(
                  "relative shrink-0 rounded-t-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-(--duration-fast) outline-none",
                  "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:origin-center after:scale-x-0 after:bg-primary after:transition-transform after:duration-(--duration-base) after:ease-(--ease-signal) after:content-['']",
                  "focus-visible:ring-3 focus-visible:ring-ring/50",
                  isActive
                    ? "text-foreground after:scale-x-100"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </section>
      <Outlet />
    </div>
  )
}
