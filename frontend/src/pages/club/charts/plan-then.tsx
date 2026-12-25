import { CalendarPlus } from "lucide-react"
import { Link } from "react-router-dom"

import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SpaceSummaryDto } from "@/contracts/api"
import { HOUR } from "@/contracts/logic"
import { useTexts } from "@/texts"

/** To the planner with this time filled in. With several shows it asks first which one it is for. */
export function PlanThen({ startsAt }: { startsAt: string }) {
  const t = useTexts("club")
  const { workspaceId } = useSession()
  const { data = [] } = useListSpacesQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  // On the day of a show there is no time left for two more hours.
  const end = Date.parse(startsAt) + 2 * HOUR
  const shows = data
    .filter((show) => show.canManage && Date.parse(show.eventAt) >= end)
    .sort((a, b) => a.eventAt.localeCompare(b.eventAt))
  const planner = (show: SpaceSummaryDto) =>
    `/app/shows/${show.id}/rehearsals/new?songs=unplanned&at=${startsAt}`

  const label = (
    <>
      <CalendarPlus data-icon="inline-start" aria-hidden="true" />
      {t.common.planRehearsal}
    </>
  )

  if (shows.length === 0) return null
  if (shows.length === 1)
    return (
      <Button
        size="sm"
        nativeButton={false}
        render={<Link to={planner(shows[0])} />}
      >
        {label}
      </Button>
    )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" />}>
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {shows.map((show) => (
          <DropdownMenuItem key={show.id} render={<Link to={planner(show)} />}>
            {t.charts.free.planFor({ show: show.name })}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
