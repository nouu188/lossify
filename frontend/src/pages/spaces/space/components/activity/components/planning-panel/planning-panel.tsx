import {
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  Plus,
  Sparkles,
  TriangleAlert,
  UsersRound,
} from "lucide-react"
import { type SyntheticEvent, useMemo, useState } from "react"

import { SpectrumRail } from "@/components/shared/spectrum-rail"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { RehearsalSession } from "@/domain/models"
import { cn } from "@/lib/utils"
import {
  ActivityField,
  type CalendarParticipant,
  PaginationControls,
  SessionTimeline,
  SongScheduleCalendar,
  findAvailabilityOverlap,
  formatWindowLength,
  songSpectrumColor,
  todayInProductTimeZone,
} from "@/pages/spaces/space/components/activity/shared"

const rehearsalsPerPage = 3
const maximumSuggestions = 3

type SessionScope = "song" | "all"

const scopeOptions: { id: SessionScope; label: string }[] = [
  { id: "song", label: "This song" },
  { id: "all", label: "All songs" },
]

type Member = { id: string; name: string; initials: string }

/**
 * Starts on the soonest date somebody has offered, so the availability evidence
 * is populated on arrival rather than pointing at an empty day. Falls back to
 * the first scheduled rehearsal, then to today.
 */
function initialPlanningDate(
  availability: { start: string }[],
  sessions: RehearsalSession[]
) {
  const today = todayInProductTimeZone()
  const upcomingAvailability = availability
    .map((slot) => slot.start.slice(0, 10))
    .filter((date) => date >= today)
    .sort()

  if (upcomingAvailability.length > 0) return upcomingAvailability[0]

  const upcomingSessions = sessions
    .map((session) => session.start.slice(0, 10))
    .filter((date) => date >= today)
    .sort()

  return upcomingSessions[0] ?? today
}

export function PlanningPanel({
  spaceId,
  sessions,
  availability,
  spaceSongs,
  assignments,
  members,
  spaceMembers,
  songsById,
  currentUserId,
  onAdd,
  onUpdate,
  onRemove,
  formatDateTime,
  formatTimeRange,
  calendarParticipantsBySongId,
}: {
  spaceId: string
  sessions: RehearsalSession[]
  availability: { memberId: string; start: string; end: string }[]
  spaceSongs: { id: string }[]
  assignments: { memberId: string; spaceSongId: string; state: string }[]
  members: Member[]
  spaceMembers: Member[]
  songsById: Map<string, string>
  currentUserId: string
  onAdd: (session: RehearsalSession) => void
  onUpdate: (session: RehearsalSession) => void
  onRemove: (id: string) => void
  formatDateTime: (value: string) => string
  formatTimeRange: (start: string, end: string) => string
  calendarParticipantsBySongId: Map<string, CalendarParticipant[]>
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(() => ({
    spaceSongId: spaceSongs[0]?.id ?? "",
    date: initialPlanningDate(availability, sessions),
    start: "19:00",
    end: "21:00",
    state: "scheduled" as RehearsalSession["state"],
  }))
  const [scope, setScope] = useState<SessionScope>("song")
  const [sessionsPage, setSessionsPage] = useState(1)

  const songTitleFor = (spaceSongId: string) =>
    songsById.get(spaceSongId) ?? "Untitled song"
  const selectedSongTitle = songsById.get(form.spaceSongId) ?? "this song"

  const confirmedMemberIds = useMemo(
    () =>
      new Set(
        assignments
          .filter(
            (assignment) =>
              assignment.spaceSongId === form.spaceSongId &&
              assignment.state === "confirmed"
          )
          .map((assignment) => assignment.memberId)
      ),
    [assignments, form.spaceSongId]
  )
  const assignedMembers = useMemo(
    () => members.filter((member) => confirmedMemberIds.has(member.id)),
    [members, confirmedMemberIds]
  )
  const slotsOnDate = useMemo(
    () =>
      availability.filter(
        (slot) =>
          confirmedMemberIds.has(slot.memberId) &&
          slot.start.slice(0, 10) === form.date
      ),
    [availability, confirmedMemberIds, form.date]
  )
  const membersWithTime = useMemo(
    () => new Set(slotsOnDate.map((slot) => slot.memberId)),
    [slotsOnDate]
  )
  const overlapWindows = useMemo(
    () => findAvailabilityOverlap(slotsOnDate),
    [slotsOnDate]
  )
  const membersWithoutAvailability = spaceMembers.filter(
    (member) => !availability.some((slot) => slot.memberId === member.id)
  )

  const songSessions = useMemo(
    () =>
      sessions
        .filter((session) => session.spaceSongId === form.spaceSongId)
        .sort((left, right) => left.start.localeCompare(right.start)),
    [sessions, form.spaceSongId]
  )

  /**
   * One entry per song, each holding that song's rehearsals in date order.
   * Songs are ordered by their first rehearsal so the card reads as a schedule.
   */
  const songGroups = useMemo(() => {
    const grouped = new Map<string, RehearsalSession[]>()

    for (const session of sessions) {
      const existing = grouped.get(session.spaceSongId) ?? []
      existing.push(session)
      grouped.set(session.spaceSongId, existing)
    }

    return [...grouped.entries()]
      .map(([spaceSongId, groupSessions]) => ({
        spaceSongId,
        title: songsById.get(spaceSongId) ?? "Untitled song",
        sessions: [...groupSessions].sort((left, right) =>
          left.start.localeCompare(right.start)
        ),
      }))
      .sort((left, right) =>
        left.sessions[0].start.localeCompare(right.sessions[0].start)
      )
  }, [sessions, songsById])

  // "This song" pages over rehearsals; "All songs" pages over songs, so a song's
  // timeline is never split across two pages.
  const pageItemCount =
    scope === "song" ? songSessions.length : songGroups.length
  const pageCount = Math.max(1, Math.ceil(pageItemCount / rehearsalsPerPage))
  const currentPage = Math.min(sessionsPage, pageCount)
  const pageStart = (currentPage - 1) * rehearsalsPerPage
  const paginatedSessions = songSessions.slice(
    pageStart,
    pageStart + rehearsalsPerPage
  )
  const paginatedGroups = songGroups.slice(
    pageStart,
    pageStart + rehearsalsPerPage
  )

  const selectedSongHighlightIds = useMemo(
    () => new Set([form.spaceSongId]),
    [form.spaceSongId]
  )
  const isTimeRangeValid = form.end > form.start

  function selectSong(spaceSongId: string | null) {
    if (!spaceSongId) return
    setEditingId(null)
    setSessionsPage(1)
    setForm((current) => ({ ...current, spaceSongId }))
  }

  function saveSession(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.spaceSongId || !isTimeRangeValid) return
    const payload: RehearsalSession = {
      id: editingId ?? `session-${Date.now()}`,
      spaceId,
      spaceSongId: form.spaceSongId,
      start: `${form.date}T${form.start}:00+07:00`,
      end: `${form.date}T${form.end}:00+07:00`,
      state: form.state,
      createdByMemberId: currentUserId,
      createdAt: new Date().toISOString(),
    }
    if (editingId) onUpdate(payload)
    else onAdd(payload)
    setEditingId(null)
  }

  function editSession(session: RehearsalSession) {
    setEditingId(session.id)
    setForm({
      spaceSongId: session.spaceSongId,
      date: session.start.slice(0, 10),
      start: session.start.slice(11, 16),
      end: session.end.slice(11, 16),
      state: session.state,
    })
  }

  /**
   * Leaving `editingId` pointing at a deleted session left the form saving into
   * nothing, so clear it whenever the session under edit goes away.
   */
  function removeSession(id: string) {
    if (editingId === id) setEditingId(null)
    onRemove(id)
  }

  function applyWindow(window: { start: string; end: string }) {
    setForm((current) => ({
      ...current,
      start: window.start,
      end: window.end,
    }))
  }

  if (spaceSongs.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Nothing to schedule yet</CardTitle>
          <CardDescription>
            Finalize at least one song before planning rehearsals.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      {/* Song and date own everything below them, so they lead the view instead
          of sitting inside the form they happen to submit with. */}
      <Card>
        <SpectrumRail bars={32} />
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <ActivityField label="Song">
              <Select value={form.spaceSongId} onValueChange={selectSong}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {spaceSongs.map((song) => (
                    <SelectItem key={song.id} value={song.id}>
                      {songsById.get(song.id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ActivityField>
            <ActivityField label="Date">
              <Input
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm({ ...form, date: event.target.value })
                }
                required
              />
            </ActivityField>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <UsersRound className="size-3.5" aria-hidden="true" />
            <span>
              {assignedMembers.length} confirmed performer
              {assignedMembers.length === 1 ? "" : "s"}
            </span>
            <span aria-hidden="true">·</span>
            <span>{membersWithTime.size} shared time on this date</span>
          </p>
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UsersRound className="size-4" aria-hidden="true" />
                Who is free
              </CardTitle>
              <CardDescription>
                Confirmed performers for {selectedSongTitle} and the time they
                submitted on the selected date.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {assignedMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Confirm performers for this song first.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {assignedMembers.map((member) => {
                    const slots = slotsOnDate.filter(
                      (slot) => slot.memberId === member.id
                    )

                    return (
                      <div key={member.id} className="rounded-lg border p-3">
                        <p className="text-sm font-medium">{member.name}</p>
                        {slots.length > 0 ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            {slots
                              .map((slot) =>
                                formatTimeRange(slot.start, slot.end)
                              )
                              .join(", ")}
                          </p>
                        ) : (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-warning-text">
                            <TriangleAlert
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            No time on this date
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Space-wide and date-independent, so it is its own card rather than
              a divided-off region of the per-date result. */}
          <Card size="sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2">
                  <Clock3 className="size-4" aria-hidden="true" />
                  Waiting for availability
                </span>
                <Badge
                  variant={
                    membersWithoutAvailability.length > 0
                      ? "warning"
                      : "success"
                  }
                >
                  {membersWithoutAvailability.length}
                </Badge>
              </CardTitle>
              <CardDescription>
                Space members who have not submitted any free time at all.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {membersWithoutAvailability.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {membersWithoutAvailability.map((member) => (
                    <span
                      key={member.id}
                      className="rounded-md border bg-muted px-2 py-1 text-xs"
                    >
                      {member.initials} · {member.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Everyone in this space has submitted free time.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>
              {editingId ? "Adjust session" : "Schedule session"}
            </CardTitle>
            <CardDescription>
              {editingId
                ? `Editing one rehearsal for ${selectedSongTitle}. Saving leaves the other sessions untouched.`
                : `One unified rehearsal for everyone assigned to ${selectedSongTitle}.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={saveSession}>
              <div className="grid grid-cols-2 gap-3">
                <ActivityField label="Start">
                  <Input
                    type="time"
                    value={form.start}
                    onChange={(event) =>
                      setForm({ ...form, start: event.target.value })
                    }
                    required
                  />
                </ActivityField>
                <ActivityField label="End">
                  <Input
                    type="time"
                    value={form.end}
                    onChange={(event) =>
                      setForm({ ...form, end: event.target.value })
                    }
                    required
                  />
                </ActivityField>
              </div>
              {!isTimeRangeValid && (
                <p className="text-xs text-destructive-text">
                  End time must be later than the start time.
                </p>
              )}

              {/* The intersection of the performers' submitted time, so the
                  manager picks a window instead of computing one. */}
              {assignedMembers.length > 0 && (
                <div className="rounded-lg border border-dashed p-3">
                  <p className="flex items-center gap-1.5 text-xs font-medium">
                    <Sparkles
                      className="size-3.5 text-brand-text"
                      aria-hidden="true"
                    />
                    {membersWithTime.size === assignedMembers.length
                      ? "Everyone is free"
                      : `${membersWithTime.size} of ${assignedMembers.length} performers free`}
                  </p>
                  {overlapWindows.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {overlapWindows
                        .slice(0, maximumSuggestions)
                        .map((window) => (
                          <Button
                            key={`${window.start}-${window.end}`}
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => applyWindow(window)}
                          >
                            {window.start}–{window.end}
                            <span className="text-muted-foreground">
                              {formatWindowLength(window.minutes)}
                            </span>
                          </Button>
                        ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {membersWithTime.size === 0
                        ? "No performer has shared time on this date."
                        : "No window where all of them overlap on this date."}
                    </p>
                  )}
                </div>
              )}

              <ActivityField label="Status">
                <Select
                  value={form.state}
                  onValueChange={(state) =>
                    setForm({
                      ...form,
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
              </ActivityField>
              <Button
                type="submit"
                className="w-full"
                disabled={!isTimeRangeValid}
              >
                {editingId ? (
                  <CheckCircle2 data-icon="inline-start" />
                ) : (
                  <Plus data-icon="inline-start" />
                )}
                {editingId ? "Save session" : "Schedule session"}
              </Button>
              {editingId && (
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => setEditingId(null)}
                >
                  Cancel editing
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      </div>

      {/* One list, one paginator. Scope replaces the two overlapping lists that
          rendered the same sessions with different actions. */}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-3">
            <span>Rehearsals</span>
            {/* Toggle buttons rather than tabs: this filters one list in place,
                it does not switch between panels. */}
            <div
              role="group"
              aria-label="Rehearsal list scope"
              className="inline-flex rounded-lg border bg-muted/50 p-1"
            >
              {scopeOptions.map((option) => (
                <Button
                  key={option.id}
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-pressed={scope === option.id}
                  className={cn(
                    "font-medium",
                    scope === option.id &&
                      "bg-background text-foreground shadow-sm hover:bg-background"
                  )}
                  onClick={() => {
                    setScope(option.id)
                    setSessionsPage(1)
                  }}
                >
                  {option.label}
                  <Badge variant="outline">
                    {option.id === "song"
                      ? songSessions.length
                      : sessions.length}
                  </Badge>
                </Button>
              ))}
            </div>
          </CardTitle>
          <CardDescription>
            {scope === "song"
              ? `Every rehearsal booked for ${selectedSongTitle}.`
              : "Every rehearsal in this space. Adjusting one from another song switches the song above."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col">
          {pageItemCount === 0 && (
            <p className="text-sm text-muted-foreground">
              {scope === "song"
                ? `No rehearsals booked for ${selectedSongTitle} yet.`
                : "No rehearsals booked in this space yet."}
            </p>
          )}

          {scope === "song" && paginatedSessions.length > 0 && (
            <SessionTimeline
              spaceSongId={form.spaceSongId}
              sessions={paginatedSessions}
              editingId={editingId}
              songTitleFor={songTitleFor}
              formatDateTime={formatDateTime}
              formatTimeRange={formatTimeRange}
              onAdjust={editSession}
              onRemove={removeSession}
            />
          )}

          {/* Grouped by song: one block per song holding its whole run of
              rehearsals, instead of a separate card for every session. */}
          {scope === "all" && paginatedGroups.length > 0 && (
            <div className="space-y-3">
              {paginatedGroups.map((group) => (
                <section
                  key={group.spaceSongId}
                  className={cn(
                    "rounded-lg border p-3 transition-colors duration-(--duration-fast)",
                    group.spaceSongId === form.spaceSongId &&
                      "border-primary/30 bg-primary/3"
                  )}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{
                          background: songSpectrumColor(group.spaceSongId),
                        }}
                        aria-hidden="true"
                      />
                      <h3 className="truncate text-sm font-medium">
                        {group.title}
                      </h3>
                      {group.spaceSongId === form.spaceSongId && (
                        <Badge variant="outline">Selected</Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {group.sessions.length} rehearsal
                      {group.sessions.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <SessionTimeline
                    spaceSongId={group.spaceSongId}
                    sessions={group.sessions}
                    editingId={editingId}
                    songTitleFor={songTitleFor}
                    formatDateTime={formatDateTime}
                    formatTimeRange={formatTimeRange}
                    onAdjust={editSession}
                    onRemove={removeSession}
                  />
                </section>
              ))}
            </div>
          )}
          <PaginationControls
            page={currentPage}
            pageCount={pageCount}
            onPageChange={setSessionsPage}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarCheck2 className="size-4" aria-hidden="true" />
            Schedule overview
          </CardTitle>
          <CardDescription>
            All song rehearsals are shown here. {selectedSongTitle} receives an
            outline so you can spot nearby sessions before saving.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SongScheduleCalendar
            sessions={sessions}
            songsById={songsById}
            highlightedSongIds={selectedSongHighlightIds}
            participantsBySongId={calendarParticipantsBySongId}
            isAdmin
            onUpdate={onUpdate}
          />
        </CardContent>
      </Card>
    </div>
  )
}
