import {
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  Plus,
  Trash2,
  UsersRound,
} from "lucide-react"
import { type FormEvent, useMemo, useState } from "react"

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
import {
  ActivityField,
  type CalendarParticipant,
  PaginationControls,
  SongScheduleCalendar,
} from "@/pages/spaces/space/components/activity/shared"

const rehearsalsPerPage = 3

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
  members: { id: string; name: string; initials: string }[]
  spaceMembers: { id: string; name: string; initials: string }[]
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
  const [form, setForm] = useState({
    spaceSongId: spaceSongs[0]?.id ?? "",
    date: "2026-08-18",
    start: "19:00",
    end: "21:00",
    state: "scheduled" as RehearsalSession["state"],
  })
  const [allSessionsPage, setAllSessionsPage] = useState(1)
  const [selectedSongPage, setSelectedSongPage] = useState(1)
  const selectedMemberIds = useMemo(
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
  const assignedMembers = members.filter((member) =>
    selectedMemberIds.has(member.id)
  )
  const matchingSlots = availability.filter(
    (slot) =>
      selectedMemberIds.has(slot.memberId) &&
      slot.start.slice(0, 10) === form.date
  )
  const missingAvailability = assignedMembers.filter(
    (member) => !matchingSlots.some((slot) => slot.memberId === member.id)
  )
  const membersWithoutAvailability = spaceMembers.filter(
    (member) => !availability.some((slot) => slot.memberId === member.id)
  )
  const selectedSongSessions = sessions.filter(
    (session) => session.spaceSongId === form.spaceSongId
  )
  const allSessionsTotalPages = Math.max(
    1,
    Math.ceil(sessions.length / rehearsalsPerPage)
  )
  const selectedSongTotalPages = Math.max(
    1,
    Math.ceil(selectedSongSessions.length / rehearsalsPerPage)
  )
  const currentAllSessionsPage = Math.min(
    allSessionsPage,
    allSessionsTotalPages
  )
  const currentSelectedSongPage = Math.min(
    selectedSongPage,
    selectedSongTotalPages
  )
  const paginatedAllSessions = sessions.slice(
    (currentAllSessionsPage - 1) * rehearsalsPerPage,
    currentAllSessionsPage * rehearsalsPerPage
  )
  const paginatedSelectedSongSessions = selectedSongSessions.slice(
    (currentSelectedSongPage - 1) * rehearsalsPerPage,
    currentSelectedSongPage * rehearsalsPerPage
  )
  const selectedSongHighlightIds = useMemo(
    () => new Set([form.spaceSongId]),
    [form.spaceSongId]
  )

  function saveSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.spaceSongId || form.end <= form.start) return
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
    setSelectedSongPage(1)
    setForm({
      spaceSongId: session.spaceSongId,
      date: session.start.slice(0, 10),
      start: session.start.slice(11, 16),
      end: session.end.slice(11, 16),
      state: session.state,
    })
  }

  function addAnotherSession() {
    setEditingId(null)
  }

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UsersRound className="size-4" /> Availability check
              </CardTitle>
              <CardDescription>
                The selected song’s confirmed performers and their submitted
                time for the chosen date.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {assignedMembers.map((member) => {
                  const slots = matchingSlots.filter(
                    (slot) => slot.memberId === member.id
                  )
                  return (
                    <div key={member.id} className="rounded-lg border p-3">
                      <p className="text-sm font-medium">{member.name}</p>
                      {slots.length ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {slots
                            .map((slot) =>
                              formatTimeRange(slot.start, slot.end)
                            )
                            .join(", ")}
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-warning-foreground">
                          No time on the selected date
                        </p>
                      )}
                    </div>
                  )
                })}
                {assignedMembers.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Confirm performers for this song first.
                  </p>
                )}
              </div>
              {missingAvailability.length > 0 && (
                <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock3 className="size-3.5" />
                  {missingAvailability.length} assigned performer
                  {missingAvailability.length === 1 ? "" : "s"} has not shared
                  time on this date.
                </p>
              )}
              <div className="mt-4 border-t pt-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium">
                    Waiting for availability
                  </p>
                  <Badge variant="outline">
                    {membersWithoutAvailability.length}
                  </Badge>
                </div>
                {membersWithoutAvailability.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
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
                  <p className="mt-2 text-xs text-muted-foreground">
                    Everyone in this space has submitted free time.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>All scheduled rehearsals</CardTitle>
              <CardDescription>
                Choose any session to adjust it without losing the full-song
                context.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {paginatedAllSessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {songsById.get(session.spaceSongId)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDateTime(session.start)} ·{" "}
                        {formatTimeRange(session.start, session.end)}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => editSession(session)}
                      >
                        Adjust
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${songsById.get(session.spaceSongId)} session`}
                        onClick={() => onRemove(session.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <PaginationControls
                page={currentAllSessionsPage}
                pageCount={allSessionsTotalPages}
                onPageChange={setAllSessionsPage}
              />
            </CardContent>
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>
                {editingId
                  ? "Adjust session"
                  : selectedSongSessions.length > 0
                    ? "Add another session"
                    : "Schedule a song"}
              </CardTitle>
              <CardDescription>
                Set one unified rehearsal for everyone assigned to this song.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={saveSession}>
                <ActivityField label="Song">
                  <Select
                    value={form.spaceSongId}
                    onValueChange={(spaceSongId) => {
                      if (!spaceSongId) return
                      setEditingId(null)
                      setSelectedSongPage(1)
                      setForm({ ...form, spaceSongId })
                    }}
                  >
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
                  disabled={form.end <= form.start}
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
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span>Sessions for this song</span>
                <Badge variant="outline">{selectedSongSessions.length}</Badge>
              </CardTitle>
              <CardDescription>
                A song can have multiple rehearsals. Adjust each session without
                changing the others.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {paginatedSelectedSongSessions.map((session) => (
                <div key={session.id} className="rounded-md border px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium">
                        {formatDateTime(session.start)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatTimeRange(session.start, session.end)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        session.state === "confirmed" ? "default" : "outline"
                      }
                    >
                      {session.state === "confirmed"
                        ? "Confirmed"
                        : "Scheduled"}
                    </Badge>
                  </div>
                  <div className="mt-2 flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => editSession(session)}
                    >
                      Adjust
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemove(session.id)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
              {selectedSongSessions.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No sessions scheduled for this song yet.
                </p>
              )}
              <PaginationControls
                page={currentSelectedSongPage}
                pageCount={selectedSongTotalPages}
                onPageChange={setSelectedSongPage}
              />
              {editingId && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={addAnotherSession}
                >
                  <Plus data-icon="inline-start" />
                  Add another session
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarCheck2 className="size-4" /> Schedule overview
          </CardTitle>
          <CardDescription>
            All song rehearsals are shown here. The selected song receives an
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
