import { useAppSelector } from "@/app/hooks"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  selectAllAssignments,
  selectSpaceSongs,
  selectSongsMissingInformation,
} from "@/features/space-planning/selectors"
import { useSpaceId } from "@/pages/spaces/space/hooks/use-space-id"

export function SpaceOverviewPage() {
  const spaceId = useSpaceId()
  const spaceSongs = useAppSelector((state) => selectSpaceSongs(state, spaceId))
  const incomplete = useAppSelector((state) =>
    selectSongsMissingInformation(state, spaceId)
  )
  const assignments = useAppSelector(selectAllAssignments)
  const metrics = [
    ["Songs", spaceSongs.length],
    ["Needs attention", incomplete.length],
    [
      "Assignments",
      assignments.filter((item) =>
        spaceSongs.some((song) => song.id === item.spaceSongId)
      ).length,
    ],
  ] as const

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {metrics.map(([label, value]) => (
        <Card key={label}>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold">{value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
