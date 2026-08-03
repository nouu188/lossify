import { ListMusic, TriangleAlert, UsersRound } from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { useAppSelector } from "@/app/hooks"
import { SpectrumRail } from "@/components/shared/spectrum-rail"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  selectAllAssignments,
  selectSpaceSongs,
  selectSongsMissingInformation,
} from "@/features/space-planning/selectors"
import { useSpaceId } from "@/pages/spaces/space/shared"
import { cn } from "@/lib/utils"

type Metric = {
  label: string
  value: number
  icon: LucideIcon
  rail: string
  /** Shown under the count so the number always comes with a next step. */
  hint: string
  /** Raises the count to the warning color while work is outstanding. */
  isAlerting?: boolean
}

export function SpaceOverviewPage() {
  const spaceId = useSpaceId()
  const spaceSongs = useAppSelector((state) => selectSpaceSongs(state, spaceId))
  const incomplete = useAppSelector((state) =>
    selectSongsMissingInformation(state, spaceId)
  )
  const assignments = useAppSelector(selectAllAssignments)
  const assignmentCount = assignments.filter((item) =>
    spaceSongs.some((song) => song.id === item.spaceSongId)
  ).length

  const metrics: Metric[] = [
    {
      label: "Songs",
      value: spaceSongs.length,
      icon: ListMusic,
      rail: "var(--spectrum-1)",
      hint: "In the finalized lineup",
    },
    {
      label: "Needs attention",
      value: incomplete.length,
      icon: TriangleAlert,
      rail:
        incomplete.length > 0 ? "var(--spectrum-3)" : "var(--muted-foreground)",
      hint:
        incomplete.length > 0
          ? "Missing source, tone, or roles"
          : "Every song has what it needs",
      isAlerting: incomplete.length > 0,
    },
    {
      label: "Assignments",
      value: assignmentCount,
      icon: UsersRound,
      rail: "var(--brand)",
      hint: "Performers placed on roles",
    },
  ]

  return (
    <div className="motion-rise-group grid gap-4 sm:grid-cols-3">
      {metrics.map((metric) => (
        <Card key={metric.label} className="overflow-hidden">
          <SpectrumRail color={metric.rail} bars={18} />
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <metric.icon className="size-4" aria-hidden="true" />
              {metric.label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p
              className={cn(
                "text-3xl font-semibold tabular-nums",
                metric.isAlerting && "text-warning-text"
              )}
            >
              {metric.value}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
