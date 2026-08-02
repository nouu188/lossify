import { describe, expect, it } from "vitest"

import { rootReducer } from "@/app/root-reducer"
import {
  selectAllAssignments,
  selectAllMembers,
  selectAllSongs,
  selectAllSpaces,
  selectAvailabilityForSpace,
  selectRankedCandidates,
  selectRehearsalSessionsForSpace,
  selectSongsMissingInformation,
} from "@/features/space-planning/selectors"

const state = rootReducer(undefined, { type: "test/initialized" })

describe("planning selectors", () => {
  it("hydrates the expected foundation fixtures", () => {
    expect(selectAllSpaces(state)).toHaveLength(3)
    expect(selectAllMembers(state)).toHaveLength(17)
    expect(selectAllSongs(state)).toHaveLength(20)
    expect(selectAllAssignments(state)).toHaveLength(40)
  })

  it("identifies songs with missing planning information", () => {
    const incompleteSongs = selectSongsMissingInformation(
      state,
      "space-tinh-ca"
    )

    expect(incompleteSongs.length).toBeGreaterThan(0)
    expect(
      incompleteSongs.some((plannedSong) => plannedSong.id === "space-song-03")
    ).toBe(true)
  })

  it("limits role candidates to members with the requested capability", () => {
    const candidates = selectRankedCandidates(
      state,
      "space-tinh-ca",
      "lead-guitar"
    )

    expect(candidates.length).toBeGreaterThan(0)
    expect(
      candidates.every((member) => member.capabilities.includes("lead-guitar"))
    ).toBe(true)
    expect(candidates[0]?.isActive).toBe(true)
  })

  it("provides persisted scheduling fixtures for the active space", () => {
    const availability = selectAvailabilityForSpace(state, "space-tinh-ca")
    const sessions = selectRehearsalSessionsForSpace(state, "space-tinh-ca")

    expect(availability.length).toBeGreaterThan(0)
    expect(sessions).toHaveLength(3)
    expect(
      sessions.every((session) => session.spaceSongId.startsWith("space-song-"))
    ).toBe(true)
  })
})
