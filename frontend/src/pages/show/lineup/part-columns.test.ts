import { describe, expect, it } from "vitest"

import { partColumns, partFor } from "@/pages/show/lineup/part-columns"

const songs = [
  {
    parts: [
      { id: "1", name: "Vocals", memberIds: ["an"] },
      { id: "2", name: "Bass", memberIds: [] },
    ],
  },
  {
    parts: [
      { id: "3", name: "guitar 2", memberIds: ["minh"] },
      { id: "4", name: "Hát bè", memberIds: [] },
    ],
  },
  {
    parts: [
      { id: "5", name: "BASS", memberIds: ["lan"] },
      { id: "6", name: "Rap", memberIds: [] },
    ],
  },
]
const club = [
  "Vocals",
  "Backing vocals",
  "Rap",
  "Electric guitar",
  "Bass",
  "Drums",
]

describe("partColumns", () => {
  it("unions part names used in the lineup, ordered by the club list, then A–Z", () => {
    expect(partColumns(songs, club)).toEqual([
      "Vocals",
      "Rap",
      "Bass",
      "guitar 2",
      "Hát bè",
    ])
  })

  it("merges case- and accent-insensitive duplicates once", () => {
    const columns = partColumns(songs, club)
    expect(columns.filter((c) => /bass/i.test(c))).toHaveLength(1)
  })

  it("uses the club spelling when the name is in the club list", () => {
    expect(
      partColumns([{ parts: [{ id: "x", name: "bass", memberIds: [] }] }], club)
    ).toEqual(["Bass"])
  })

  it("puts parts opened by hand first, and keeps them there once a song uses them", () => {
    expect(partColumns(songs, club, ["Drums"])).toEqual([
      "Drums",
      "Vocals",
      "Rap",
      "Bass",
      "guitar 2",
      "Hát bè",
    ])
    expect(partColumns(songs, club, ["Bass"])).toEqual([
      "Bass",
      "Vocals",
      "Rap",
      "guitar 2",
      "Hát bè",
    ])
  })
})

describe("partFor", () => {
  it("reports absent parts separately from unassigned ones", () => {
    expect(partFor(songs[0], "Bass")).toMatchObject({
      present: true,
      memberIds: [],
    })
    expect(partFor(songs[0], "Guitar 2")).toEqual({
      present: false,
      parts: [],
      memberIds: [],
    })
  })

  it("merges people across a duplicated part name", () => {
    expect(partFor(songs[2], "Bass")).toMatchObject({
      present: true,
      memberIds: ["lan"],
    })
    const { parts, memberIds } = partFor(
      {
        parts: [
          { id: "a", name: "Vocals", memberIds: ["an"] },
          { id: "b", name: "vocals", memberIds: ["lan"] },
          { id: "c", name: "Bass", memberIds: [] },
        ],
      },
      "Vocals"
    )
    expect(memberIds).toEqual(["an", "lan"])
    expect(parts.map((part) => part.id)).toEqual(["a", "b"])
  })
})
