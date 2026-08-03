import { useMemo, useState } from "react"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useSpaceId } from "@/pages/spaces/space/shared"
import {
  ActivityHeader,
  type CalendarParticipant,
} from "@/pages/spaces/space/components/activity/shared"
import {
  AvailabilityPanel,
  PlanningPanel,
  SchedulePanel,
} from "@/pages/spaces/space/components/activity/components"
import {
  rehearsalSessionAdded,
  rehearsalSessionRemoved,
  rehearsalSessionUpdated,
} from "@/features/space-planning/planning-slice"
import {
  selectAllAssignments,
  selectAllMembers,
  selectAllSongs,
  selectAvailabilityForSpace,
  selectRehearsalSessionsForSpace,
  selectSpaceSongs,
} from "@/features/space-planning/selectors"

type ActivityTab = "schedule" | "availability" | "planning"

function displayDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value))
}

function displayTimeRange(start: string, end: string) {
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  })
  return `${time.format(new Date(start))}–${time.format(new Date(end))}`
}

export function ActivityPage() {
  const spaceId = useSpaceId()
  const dispatch = useAppDispatch()
  const role = useAppSelector((state) => state.session.role)
  const currentUserId = useAppSelector((state) => state.session.currentUserId)
  const currentMember = useAppSelector(
    (state) => state.members.entities[currentUserId]
  )
  const spaceSongs = useAppSelector((state) => selectSpaceSongs(state, spaceId))
  const songs = useAppSelector(selectAllSongs)
  const assignments = useAppSelector(selectAllAssignments)
  const sessions = useAppSelector((state) =>
    selectRehearsalSessionsForSpace(state, spaceId)
  )
  const availability = useAppSelector((state) =>
    selectAvailabilityForSpace(state, spaceId)
  )
  const spaceMemberIds = useAppSelector(
    (state) => state.spaces.entities[spaceId]?.memberIds ?? []
  )
  const members = useAppSelector(selectAllMembers)
  const [tab, setTab] = useState<ActivityTab>("schedule")

  const songTitleBySpaceSongId = useMemo(() => {
    const songsById = new Map(songs.map((song) => [song.id, song.title]))
    return new Map(
      spaceSongs.map((spaceSong) => [
        spaceSong.id,
        songsById.get(spaceSong.songId) ?? "Untitled song",
      ])
    )
  }, [songs, spaceSongs])
  const assignedSongIds = useMemo(
    () =>
      new Set(
        assignments
          .filter((assignment) => assignment.memberId === currentUserId)
          .map((assignment) => assignment.spaceSongId)
      ),
    [assignments, currentUserId]
  )
  const calendarParticipantsBySongId = useMemo(() => {
    const memberById = new Map(members.map((member) => [member.id, member]))
    const participantsBySongId = new Map<string, CalendarParticipant[]>()

    assignments.forEach((assignment) => {
      const member = memberById.get(assignment.memberId)
      if (!member) return

      const participants =
        participantsBySongId.get(assignment.spaceSongId) ?? []
      participants.push({
        id: assignment.memberId,
        initials: member.initials,
        name: member.name,
        state: assignment.state,
      })
      participantsBySongId.set(assignment.spaceSongId, participants)
    })

    return participantsBySongId
  }, [assignments, members])
  const ownSlots = availability.filter(
    (slot) => slot.memberId === currentUserId
  )
  const spaceMembers = useMemo(
    () => members.filter((member) => spaceMemberIds.includes(member.id)),
    [members, spaceMemberIds]
  )
  const ownSessions = sessions.filter((session) =>
    assignedSongIds.has(session.spaceSongId)
  )

  const tabs: { id: ActivityTab; label: string }[] = [
    { id: "schedule", label: "Song schedule" },
    { id: "availability", label: "My availability" },
    ...(role === "admin"
      ? [{ id: "planning" as const, label: "Plan sessions" }]
      : []),
  ]

  return (
    <section className="min-w-0 space-y-5">
      <ActivityHeader />
      <Tabs
        value={tab}
        onValueChange={(value) => value && setTab(value as ActivityTab)}
      >
        <TabsList aria-label="Activity schedule sections">
          {tabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="schedule" className="mt-5">
          <SchedulePanel
            sessions={sessions}
            ownSessions={ownSessions}
            songsById={songTitleBySpaceSongId}
            isAdmin={role === "admin"}
            highlightedSongIds={assignedSongIds}
            participantsBySongId={calendarParticipantsBySongId}
            onUpdate={(session) =>
              dispatch(
                rehearsalSessionUpdated({ id: session.id, changes: session })
              )
            }
            formatDateTime={displayDateTime}
            formatTimeRange={displayTimeRange}
          />
        </TabsContent>
        <TabsContent value="availability" className="mt-5">
          <AvailabilityPanel
            spaceId={spaceId}
            memberId={currentUserId}
            slots={ownSlots}
            memberName={currentMember?.name ?? "You"}
            formatDateTime={displayDateTime}
            formatTimeRange={displayTimeRange}
          />
        </TabsContent>
        {role === "admin" && (
          <TabsContent value="planning" className="mt-5">
            <PlanningPanel
              spaceId={spaceId}
              sessions={sessions}
              availability={availability}
              spaceSongs={spaceSongs}
              assignments={assignments}
              members={members}
              spaceMembers={spaceMembers}
              songsById={songTitleBySpaceSongId}
              currentUserId={currentUserId}
              onAdd={(session) => dispatch(rehearsalSessionAdded(session))}
              onUpdate={(session) =>
                dispatch(
                  rehearsalSessionUpdated({ id: session.id, changes: session })
                )
              }
              onRemove={(id) => dispatch(rehearsalSessionRemoved(id))}
              formatDateTime={displayDateTime}
              formatTimeRange={displayTimeRange}
              calendarParticipantsBySongId={calendarParticipantsBySongId}
            />
          </TabsContent>
        )}
      </Tabs>
    </section>
  )
}
