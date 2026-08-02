import { useMemo } from "react"
import type { CalendarEvent } from "@schedule-x/calendar"

import type { RehearsalSession } from "@/domain/models"
import { ActivityCalendar } from "@/pages/spaces/space/activity/shared/activity-calendar"
import { toCalendarDate } from "@/pages/spaces/space/activity/shared/calendar-utils"

const initialCalendarDate = "2026-08-11"

type SongCalendarEvent = CalendarEvent & {
  songTitle?: string
  sessionState?: RehearsalSession["state"]
  songTone?: number
  isHighlighted?: boolean
}

function sessionTitle(songTitle: string | undefined) {
  return songTitle ? `Rehearsal · ${songTitle}` : "Song rehearsal"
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

  return (
    <div
      className={`schedule-event-badge schedule-event-badge--${songTone}${
        calendarEvent.isHighlighted ? "schedule-event-badge--selected" : ""
      }`}
    >
      <span className="min-w-0 truncate font-medium">
        {calendarEvent.songTitle ?? calendarEvent.title}
      </span>
      {calendarEvent.sessionState === "confirmed" && (
        <span className="shrink-0 text-[10px] font-semibold">Confirmed</span>
      )}
    </div>
  )
}

function MonthSongScheduleBadge({
  calendarEvent,
}: {
  calendarEvent: SongCalendarEvent
}) {
  const songTone = calendarEvent.songTone ?? 0

  return (
    <div
      className={`schedule-event-badge schedule-event-badge--month schedule-event-badge--${songTone}${
        calendarEvent.isHighlighted ? "schedule-event-badge--selected" : ""
      }`}
    >
      <span className="truncate">
        {calendarEvent.songTitle ?? calendarEvent.title}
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
}: {
  sessions: RehearsalSession[]
  songsById: Map<string, string>
  highlightedSongIds?: Set<string>
}) {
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
    <ActivityCalendar
      events={events}
      initialDate={initialCalendarDate}
      customComponents={songScheduleCalendarComponents}
    />
  )
}
