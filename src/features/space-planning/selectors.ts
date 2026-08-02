import { createSelector } from "@reduxjs/toolkit"

import type { RootState } from "@/app/root-reducer"
import type { MusicalRole } from "@/domain/roles"
import { membersAdapterSelectors } from "@/features/members/members-slice"
import { planningAdapters } from "@/features/space-planning/planning-slice"
import { songsAdapterSelectors } from "@/features/song-catalog/catalog-slice"
import { spacesAdapterSelectors } from "@/features/spaces/spaces-slice"

export const selectAllSpaces = (state: RootState) =>
  spacesAdapterSelectors.selectAll(state.spaces)
export const selectAllSongs = (state: RootState) =>
  songsAdapterSelectors.selectAll(state.catalog)
export const selectAllMembers = (state: RootState) =>
  membersAdapterSelectors.selectAll(state.members)
export const selectAllSpaceSongs = planningAdapters.spaceSongs.getSelectors(
  (state: RootState) => state.planning.spaceSongs
).selectAll
export const selectAllAssignments = planningAdapters.assignments.getSelectors(
  (state: RootState) => state.planning.assignments
).selectAll
export const selectAllAvailability = planningAdapters.availability.getSelectors(
  (state: RootState) => state.planning.availability
).selectAll
export const selectAllRehearsalSessions =
  planningAdapters.rehearsalSessions.getSelectors(
    (state: RootState) => state.planning.rehearsalSessions
  ).selectAll

export const selectSpaceSongs = createSelector(
  [selectAllSpaceSongs, (_state: RootState, spaceId: string) => spaceId],
  (spaceSongs, spaceId) =>
    spaceSongs.filter((plannedSong) => plannedSong.spaceId === spaceId)
)

export const selectAvailabilityForSpace = createSelector(
  [selectAllAvailability, (_state: RootState, spaceId: string) => spaceId],
  (availability, spaceId) =>
    availability.filter((slot) => slot.spaceId === spaceId)
)

export const selectRehearsalSessionsForSpace = createSelector(
  [selectAllRehearsalSessions, (_state: RootState, spaceId: string) => spaceId],
  (sessions, spaceId) =>
    sessions.filter((session) => session.spaceId === spaceId)
)

export const selectAssignmentsForSpaceSong = createSelector(
  [
    selectAllAssignments,
    (_state: RootState, spaceSongId: string) => spaceSongId,
  ],
  (assignments, spaceSongId) =>
    assignments.filter((assignment) => assignment.spaceSongId === spaceSongId)
)

export const selectMissingRoles = createSelector(
  [
    selectAllSpaceSongs,
    selectAllAssignments,
    (_state: RootState, spaceSongId: string) => spaceSongId,
  ],
  (spaceSongs, assignments, spaceSongId) => {
    const plannedSong = spaceSongs.find((item) => item.id === spaceSongId)
    if (!plannedSong) {
      return []
    }

    const confirmedRequirementIds = new Set(
      assignments
        .filter(
          (assignment) =>
            assignment.spaceSongId === spaceSongId &&
            assignment.state === "confirmed"
        )
        .map((assignment) => assignment.roleRequirementId)
    )

    return plannedSong.requiredRoles.filter(
      (requirement) => !confirmedRequirementIds.has(requirement.id)
    )
  }
)

export const selectSongsMissingInformation = createSelector(
  [selectSpaceSongs, selectAllSongs, selectAllAssignments],
  (spaceSongs, songs, assignments) => {
    const songsById = new Map(songs.map((song) => [song.id, song]))

    return spaceSongs.filter((plannedSong) => {
      const song = songsById.get(plannedSong.songId)
      const confirmedRequirementIds = new Set(
        assignments
          .filter(
            (assignment) =>
              assignment.spaceSongId === plannedSong.id &&
              assignment.state === "confirmed"
          )
          .map((assignment) => assignment.roleRequirementId)
      )
      const hasMissingRole = plannedSong.requiredRoles.some(
        (requirement) => !confirmedRequirementIds.has(requirement.id)
      )

      return !song?.youtubeUrl || !plannedSong.performanceTone || hasMissingRole
    })
  }
)

export const selectMemberWorkload = createSelector(
  [selectAllAssignments, (_state: RootState, memberId: string) => memberId],
  (assignments, memberId) =>
    assignments.filter((assignment) => assignment.memberId === memberId).length
)

export const selectRankedCandidates = createSelector(
  [
    selectAllMembers,
    selectAllAssignments,
    selectAllSpaces,
    (_state: RootState, _spaceId: string, role: MusicalRole) => role,
    (_state: RootState, spaceId: string) => spaceId,
  ],
  (members, assignments, spaces, role, spaceId) => {
    const participatingIds = new Set(
      spaces.find((space) => space.id === spaceId)?.memberIds ?? []
    )
    const workload = new Map<string, number>()

    for (const assignment of assignments) {
      workload.set(
        assignment.memberId,
        (workload.get(assignment.memberId) ?? 0) + 1
      )
    }

    return members
      .filter((member) => member.capabilities.includes(role))
      .sort((a, b) => {
        const activeDifference = Number(b.isActive) - Number(a.isActive)
        if (activeDifference !== 0) return activeDifference

        const participationDifference =
          Number(participatingIds.has(b.id)) -
          Number(participatingIds.has(a.id))
        if (participationDifference !== 0) return participationDifference

        return (workload.get(a.id) ?? 0) - (workload.get(b.id) ?? 0)
      })
  }
)
