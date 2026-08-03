import { CheckCircle2, Clock3, UsersRound } from "lucide-react"
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react"
import type { CalendarEvent } from "@schedule-x/calendar"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { RehearsalSession } from "@/domain/models"
import { cn } from "@/lib/utils"
import {
  ActivityCalendar,
  toCalendarDate,
} from "@/pages/spaces/space/components/activity/shared"

const initialCalendarDate = "2026-08-11"

type SongCalendarEvent = CalendarEvent & {
  songTitle?: string
  sessionState?: RehearsalSession["state"]
  songTone?: number
  isHighlighted?: boolean
}

export type CalendarParticipant = {
  id: string
  initials: string
  name: string
  state: string
}

type SessionDraft = {
  date: string
  start: string
  end: string
  state: RehearsalSession["state"]
}

function sessionToDraft(session: RehearsalSession): SessionDraft {
  return {
    date: session.start.slice(0, 10),
    start: session.start.slice(11, 16),
    end: session.end.slice(11, 16),
    state: session.state,
  }
}

function sessionTitle(songTitle: string | undefined) {
  return songTitle ? `Rehearsal · ${songTitle}` : "Song rehearsal"
}

function sessionTimeRange(calendarEvent: SongCalendarEvent) {
  const formatOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
  }

  return `${calendarEvent.start.toLocaleString("en-US", formatOptions)}–${calendarEvent.end.toLocaleString("en-US", formatOptions)}`
}

function songToneFor(spaceSongId: string) {
  return (
    [...spaceSongId].reduce(
      (sum, character) => sum + character.charCodeAt(0),
      0
    ) % 8
  )
}

function SongScheduleBadge({
  calendarEvent,
}: {
  calendarEvent: SongCalendarEvent
}) {
  const songTone = calendarEvent.songTone ?? 0
  const songTitle = calendarEvent.songTitle ?? calendarEvent.title
  const timeRange = sessionTimeRange(calendarEvent)

  return (
    <div
      className={cn(
        "schedule-event-badge",
        `schedule-event-badge--${songTone}`
      )}
    >
      <div className="min-w-0">
        <p className="truncate font-semibold">{songTitle}</p>
        <p className="flex items-center gap-1 text-[11px] opacity-80">
          <Clock3 className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{timeRange}</span>
        </p>
      </div>
    </div>
  )
}

function SessionDetailDialog({
  session,
  songTitle,
  participants,
  isAdmin,
  draft,
  onDraftChange,
  onClose,
  onUpdate,
}: {
  session: RehearsalSession | null
  songTitle: string
  participants: CalendarParticipant[]
  isAdmin: boolean
  draft: SessionDraft
  onDraftChange: (draft: SessionDraft) => void
  onClose: () => void
  onUpdate?: (session: RehearsalSession) => void
}) {
  function saveSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || !onUpdate || draft.end <= draft.start) return

    onUpdate({
      ...session,
      start: `${draft.date}T${draft.start}:00+07:00`,
      end: `${draft.date}T${draft.end}:00+07:00`,
      state: draft.state,
    })
    onClose()
  }

  const confirmedParticipants = participants.filter(
    (participant) => participant.state === "confirmed"
  )

  return (
    <Dialog open={Boolean(session)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl gap-5">
        <DialogHeader>
          <DialogTitle>{songTitle}</DialogTitle>
          <DialogDescription>
            {session?.state === "confirmed"
              ? "Confirmed rehearsal session"
              : "Scheduled rehearsal session"}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <section aria-labelledby="session-members-heading">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="session-members-heading"
                className="flex items-center gap-2 text-sm font-medium"
              >
                <UsersRound className="size-4" /> Members involved
              </h3>
              <Badge variant="outline">{participants.length}</Badge>
            </div>
            {participants.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {participants.map((participant) => (
                  <li
                    key={participant.id}
                    className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                  >
                    <span className="min-w-0 text-sm font-medium">
                      {participant.initials} · {participant.name}
                    </span>
                    <Badge
                      variant={
                        participant.state === "confirmed"
                          ? "default"
                          : "outline"
                      }
                    >
                      {participant.state === "confirmed"
                        ? "Confirmed"
                        : "Invited"}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                No members have been assigned to this song yet.
              </p>
            )}
            {participants.length > 0 && confirmedParticipants.length === 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                No assigned member has confirmed their part yet.
              </p>
            )}
          </section>
          {isAdmin && session ? (
            <form className="space-y-4 border-t pt-5" onSubmit={saveSession}>
              <div>
                <h3 className="text-sm font-medium">Adjust session</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Changes are saved directly to this rehearsal.
                </p>
              </div>
              <label className="grid gap-1.5 text-sm font-medium">
                Date
                <Input
                  type="date"
                  value={draft.date}
                  onChange={(event) =>
                    onDraftChange({ ...draft, date: event.target.value })
                  }
                  required
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1.5 text-sm font-medium">
                  Start
                  <Input
                    type="time"
                    value={draft.start}
                    onChange={(event) =>
                      onDraftChange({ ...draft, start: event.target.value })
                    }
                    required
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  End
                  <Input
                    type="time"
                    value={draft.end}
                    onChange={(event) =>
                      onDraftChange({ ...draft, end: event.target.value })
                    }
                    required
                  />
                </label>
              </div>
              <label className="grid gap-1.5 text-sm font-medium">
                Status
                <Select
                  value={draft.state}
                  onValueChange={(state) =>
                    onDraftChange({
                      ...draft,
                      state: state as RehearsalSession["state"],
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              {draft.end <= draft.start && (
                <p className="text-xs text-destructive">
                  End time must be after start time.
                </p>
              )}
              <DialogFooter className="border-t pt-4">
                <Button type="submit" disabled={draft.end <= draft.start}>
                  Save changes
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <section
              className="border-t pt-5"
              aria-labelledby="session-time-heading"
            >
              <h3 id="session-time-heading" className="text-sm font-medium">
                Time period
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {session
                  ? `${session.start.slice(0, 10)} · ${session.start.slice(11, 16)}–${session.end.slice(11, 16)}`
                  : ""}
              </p>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function MonthSongScheduleBadge({
  calendarEvent,
}: {
  calendarEvent: SongCalendarEvent
}) {
  const songTone = calendarEvent.songTone ?? 0
  const songTitle = calendarEvent.songTitle ?? calendarEvent.title
  const timeRange = sessionTimeRange(calendarEvent)
  const isConfirmed = calendarEvent.sessionState === "confirmed"

  return (
    <div
      className={cn(
        "schedule-event-badge",
        "schedule-event-badge--month",
        `schedule-event-badge--${songTone}`,
        calendarEvent.isHighlighted && "schedule-event-badge--selected"
      )}
      title={`${songTitle} · ${timeRange} · ${
        isConfirmed ? "Confirmed" : "Scheduled"
      }`}
    >
      {isConfirmed && (
        <CheckCircle2
          className="size-3 shrink-0"
          aria-label="Confirmed session"
        />
      )}
      <span className="truncate">{songTitle}</span>
      <span className="ml-auto shrink-0 text-[10px] opacity-75">
        {timeRange}
      </span>
    </div>
  )
}

const songScheduleCalendarComponents = {
  timeGridEvent: SongScheduleBadge,
  monthGridEvent: MonthSongScheduleBadge,
}

export function SongScheduleCalendar({
  sessions,
  songsById,
  highlightedSongIds = new Set<string>(),
  participantsBySongId = new Map<string, CalendarParticipant[]>(),
  isAdmin = false,
  onUpdate,
}: {
  sessions: RehearsalSession[]
  songsById: Map<string, string>
  highlightedSongIds?: Set<string>
  participantsBySongId?: Map<string, CalendarParticipant[]>
  isAdmin?: boolean
  onUpdate?: (session: RehearsalSession) => void
}) {
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  )
  const [draft, setDraft] = useState<SessionDraft>({
    date: "",
    start: "",
    end: "",
    state: "scheduled",
  })
  const sessionsRef = useRef(sessions)
  useEffect(() => {
    sessionsRef.current = sessions
  }, [sessions])
  const selectedSession = sessions.find(
    (session) => session.id === selectedSessionId
  )

  function openSession(sessionId: string) {
    const session = sessionsRef.current.find((item) => item.id === sessionId)
    if (!session) return

    setDraft(sessionToDraft(session))
    setSelectedSessionId(sessionId)
  }
  const events = useMemo<CalendarEvent[]>(
    () =>
      sessions.map((session) => ({
        id: session.id,
        title: sessionTitle(songsById.get(session.spaceSongId)),
        songTitle: songsById.get(session.spaceSongId),
        sessionState: session.state,
        songTone: songToneFor(session.spaceSongId),
        isHighlighted: highlightedSongIds.has(session.spaceSongId),
        start: toCalendarDate(session.start),
        end: toCalendarDate(session.end),
        calendarId: "schedule",
        _options: { disableDND: true, disableResize: true },
      })),
    [highlightedSongIds, sessions, songsById]
  )

  return (
    <>
      <ActivityCalendar
        events={events}
        initialDate={initialCalendarDate}
        onEventClick={(event) => openSession(String(event.id))}
        customComponents={songScheduleCalendarComponents}
      />
      <SessionDetailDialog
        session={selectedSession ?? null}
        songTitle={
          selectedSession
            ? (songsById.get(selectedSession.spaceSongId) ?? "Untitled song")
            : "Rehearsal details"
        }
        participants={
          selectedSession
            ? (participantsBySongId.get(selectedSession.spaceSongId) ?? [])
            : []
        }
        isAdmin={isAdmin}
        draft={draft}
        onDraftChange={setDraft}
        onClose={() => setSelectedSessionId(null)}
        onUpdate={onUpdate}
      />
    </>
  )
}
