import { afterEach, describe, expect, it, vi } from "vitest"

import {
  forgetLineup,
  forgetLineups,
  saveLineup,
  saveProgress,
  savedLineup,
  savedProgress,
} from "@/lib/stage-memory"

afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
})

describe("stage memory", () => {
  it("keeps one lineup per show until it is forgotten", () => {
    const lineup = {
      savedAt: 1,
      showName: "Acoustic Night",
      memberId: "me",
      order: [],
    }
    saveLineup("a", lineup)
    expect(savedLineup("a")).toEqual(lineup)
    expect(savedLineup("b")).toBeNull()
    forgetLineup("a")
    expect(savedLineup("a")).toBeNull()
  })

  it("forgets the lineups of shows that are gone, and says which club each is from", () => {
    const of = (workspaceId?: string) => ({
      savedAt: 1,
      workspaceId,
      showName: "Acoustic Night",
      memberId: "me",
      order: [],
    })
    saveLineup("a", of("w"))
    saveLineup("b", of("other"))
    saveLineup("old", of())
    saveProgress("a", { place: null, clockStartedAt: null })
    const asked: unknown[] = []
    forgetLineups((show, club) => {
      asked.push([show, club])
      return show === "a"
    })
    expect(asked.sort()).toEqual([
      ["a", "w"],
      ["b", "other"],
      ["old", undefined],
    ])
    expect(savedLineup("a")).toBeNull()
    expect(savedLineup("b")).not.toBeNull()
  })

  it("reads a lineup that was saved before songs had a tempo", () => {
    const old = { order: [{ id: "1", name: "Demo", songs: [{ id: "a" }] }] }
    window.localStorage.setItem(
      "Lossify.stage.lineup.v1.a",
      JSON.stringify(old)
    )
    expect(savedLineup("a")?.order[0].songs[0]).toEqual({
      id: "a",
      tempo: null,
      meter: null,
    })
  })

  it("opens where the reader stopped, but not on another day", () => {
    vi.useFakeTimers({ now: 1_000 })
    saveProgress("a", {
      place: { songId: "s4", number: 4 },
      clockStartedAt: 500,
    })
    expect(savedProgress("a").place?.number).toBe(4)
    vi.setSystemTime(1_000 + 7 * 3_600_000)
    expect(savedProgress("a")).toEqual({ place: null, clockStartedAt: null })
  })

  it("survives broken storage", () => {
    window.localStorage.setItem("Lossify.stage.lineup.v1.a", "{oops")
    expect(savedLineup("a")).toBeNull()
  })
})
