import { format } from "date-fns"
import { CalendarDays, MapPin, Users } from "lucide-react"
import { Link } from "react-router-dom"

import { useAppSelector } from "@/app/hooks"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { SPACE_STATUS_LABELS } from "@/domain/statuses"
import {
  selectAllSpaces,
  selectAllSpaceSongs,
} from "@/features/space-planning/selectors"

export function SpacesPage() {
  const spaces = useAppSelector(selectAllSpaces)
  const spaceSongs = useAppSelector(selectAllSpaceSongs)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-normal">Spaces</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Lossless Music Club
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {spaces.map((space) => {
          const songCount = spaceSongs.filter(
            (plannedSong) => plannedSong.spaceId === space.id
          ).length

          return (
            <Card key={space.id} className="overflow-hidden">
              <div className="h-1 bg-brand" />
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="text-base">{space.name}</CardTitle>
                  <Badge variant="outline">
                    {SPACE_STATUS_LABELS[space.status]}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p className="flex items-center gap-2">
                  <CalendarDays className="size-4" />
                  {format(new Date(space.eventDate), "dd MMM yyyy")}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="size-4" />
                  {space.venue}
                </p>
                <p className="flex items-center gap-2">
                  <Users className="size-4" />
                  {space.memberIds.length} members · {songCount} songs
                </p>
              </CardContent>
              <CardFooter>
                <Button
                  variant="outline"
                  className="w-full"
                  render={<Link to={`/app/spaces/${space.id}/overview`} />}
                >
                  Open space
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
