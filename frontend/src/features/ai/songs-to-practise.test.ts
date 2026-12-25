import { describe, expect, it } from "vitest"

import type { HomeDto } from "@/contracts/api"
import { songsToPractise } from "@/features/ai/songs-to-practise"

const song = (songId: string, myReadiness: string | null) => ({
  songId,
  myReadiness,
})
const home = {
  shows: [
    {
      space: { id: "late", eventAt: "2027-02-01T12:00:00Z" },
      songs: [song("late-ready", "ready"), song("late-learning", "learning")],
      nextRehearsals: [
        {
          startsAt: "2027-01-02T12:00:00Z",
          fullCast: false,
          songIds: ["late-learning"],
        },
      ],
    },
    {
      space: { id: "soon", eventAt: "2027-01-10T12:00:00Z" },
      songs: [song("soon-nearly", "nearly"), song("soon-new", null)],
      nextRehearsals: [],
    },
  ],
} as unknown as HomeDto

describe("songsToPractise", () => {
  it("puts what is needed first on top, then the least ready, and leaves out what is ready", () => {
    expect(songsToPractise(home).map((s) => s.song.songId)).toEqual([
      "late-learning",
      "soon-new",
      "soon-nearly",
    ])
  })
})
