import { CalendarCheck2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { RehearsalSession } from "@/domain/models"
import {
  type CalendarParticipant,
  SongScheduleCalendar,
  ActivityMetric,
} from "@/pages/spaces/space/components/activity/shared"

export function SchedulePanel({
  sessions,
  ownSessions,
  songsById,
  isAdmin,
  highlightedSongIds,
  participantsBySongId,
  onUpdate,
  formatDateTime,
  formatTimeRange,
}: {
  sessions: RehearsalSession[]
  ownSessions: RehearsalSession[]
  songsById: Map<string, string>
  isAdmin: boolean
  highlightedSongIds: Set<string>
  participantsBySongId: Map<string, CalendarParticipant[]>
  onUpdate: (session: RehearsalSession) => void
  formatDateTime: (value: string) => string
  formatTimeRange: (start: string, end: string) => string
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <ActivityMetric
          label={isAdmin ? "Scheduled sessions" : "Your rehearsals"}
          value={isAdmin ? sessions.length : ownSessions.length}
        />
        <ActivityMetric label="All song sessions" value={sessions.length} />
        <ActivityMetric
          label="Confirmed"
          value={
            sessions.filter((session) => session.state === "confirmed").length
          }
        />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarCheck2 className="size-4" />
            Rehearsal calendar
          </CardTitle>
          <CardDescription>
            Each song keeps a consistent color. Sessions for songs assigned to
            you have an additional dark outline; all other sessions remain
            visible for coordination.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SongScheduleCalendar
            sessions={sessions}
            songsById={songsById}
            highlightedSongIds={highlightedSongIds}
            participantsBySongId={participantsBySongId}
            isAdmin={isAdmin}
            onUpdate={onUpdate}
          />
        </CardContent>
      </Card>
      <div className="divide-y rounded-lg border">
        {sessions.map((session) => (
          <div
            key={session.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div>
              <p className="text-sm font-medium">
                {songsById.get(session.spaceSongId) ?? "Untitled song"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDateTime(session.start)} ·{" "}
                {formatTimeRange(session.start, session.end)}
              </p>
            </div>
            <Badge
              variant={session.state === "confirmed" ? "default" : "outline"}
            >
              {session.state === "confirmed" ? "Confirmed" : "Scheduled"}
            </Badge>
          </div>
        ))}
      </div>
    </div>
  )
}
