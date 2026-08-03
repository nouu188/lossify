import { Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { RehearsalSession } from "@/domain/models"
import { cn } from "@/lib/utils"
import { songSpectrumColor } from "@/pages/spaces/space/components/activity/shared/song-color"

/**
 * A song's rehearsals as one chronological timeline rather than one card per
 * session. Several sessions for the same song are a sequence, so they read as a
 * single run of dates instead of a stack of unrelated records.
 */
export function SessionTimeline({
  spaceSongId,
  sessions,
  editingId,
  songTitleFor,
  formatDateTime,
  formatTimeRange,
  onAdjust,
  onRemove,
}: {
  /** Colors the timeline. Omit when the list mixes songs. */
  spaceSongId?: string
  sessions: RehearsalSession[]
  editingId: string | null
  songTitleFor: (spaceSongId: string) => string
  formatDateTime: (value: string) => string
  formatTimeRange: (start: string, end: string) => string
  onAdjust: (session: RehearsalSession) => void
  onRemove: (id: string) => void
}) {
  return (
    <ol className="space-y-1">
      {sessions.map((session, index) => {
        const isEditing = session.id === editingId
        const isLast = index === sessions.length - 1
        const songTitle = songTitleFor(session.spaceSongId)
        const dotColor = songSpectrumColor(spaceSongId ?? session.spaceSongId)

        return (
          <li key={session.id} className="relative flex gap-3 pb-1 last:pb-0">
            <div className="relative flex w-2.5 shrink-0 justify-center pt-2">
              <span
                className="z-10 size-2.5 rounded-full ring-2 ring-card"
                style={{ background: dotColor }}
                aria-hidden="true"
              />
              {!isLast && (
                <span
                  className="absolute top-4 bottom-[-0.5rem] w-px bg-border"
                  aria-hidden="true"
                />
              )}
            </div>
            <div
              className={cn(
                "flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md px-2 py-1.5 transition-colors duration-(--duration-fast)",
                isEditing && "bg-primary/5 ring-1 ring-primary/30"
              )}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  <time dateTime={session.start}>
                    {formatDateTime(session.start)}
                  </time>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatTimeRange(session.start, session.end)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge
                  variant={session.state === "confirmed" ? "success" : "info"}
                >
                  {session.state === "confirmed" ? "Confirmed" : "Scheduled"}
                </Badge>
                {isEditing && <Badge variant="outline">Editing</Badge>}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onAdjust(session)}
                >
                  Adjust
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${songTitle} rehearsal on ${formatDateTime(session.start)}`}
                  onClick={() => onRemove(session.id)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
