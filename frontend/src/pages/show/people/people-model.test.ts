import { describe, expect, it } from "vitest"

import type { SongDto } from "@/contracts/api"
import {
  findPeople,
  playedParts,
  songsByPerson,
} from "@/pages/show/people/people-model"

const song = (id: string, parts: Record<string, string[]>) =>
  ({
    id,
    parts: Object.entries(parts).map(([name, memberIds]) => ({
      id: name,
      name,
      memberIds,
    })),
  }) as SongDto

describe("songsByPerson", () => {
  const lineup = [{ id: "s", name: "Set", songIds: ["b", "a"] }]

  it("follows the running order and puts ideas last", () => {
    const songs = [
      song("idea", { Vocals: ["an"] }),
      song("a", { Vocals: ["an"] }),
      song("b", { Bass: ["an"] }),
    ]
    const mine = songsByPerson(songs, lineup).get("an")
    expect(mine?.map((s) => [s.song.id, s.number])).toEqual([
      ["b", 1],
      ["a", 2],
      ["idea", undefined],
    ])
  })

  it("counts a song once, with every part the person has in it", () => {
    const result = songsByPerson(
      [song("a", { Vocals: ["an"], "Acoustic guitar": ["an", "duy"] })],
      lineup
    )
    expect(result.get("an")).toHaveLength(1)
    expect(result.get("an")?.[0].parts).toEqual(["Vocals", "Acoustic guitar"])
    expect(result.get("nobody")).toBeUndefined()
  })
})

const people = [
  { name: "Đức Duy", capabilities: ["Vocals"] },
  { name: "Hà Thu", capabilities: ["Bass", "vocals"] },
  { name: "Lan", capabilities: ["Sáo trúc"] },
]

describe("playedParts", () => {
  it("keeps the club's order, leaves out what nobody plays, and adds parts the club no longer lists", () => {
    expect(playedParts(people, ["Bass", "Drums", "Vocals"])).toEqual([
      { name: "Bass", count: 1 },
      { name: "Vocals", count: 2 },
      { name: "Sáo trúc", count: 1 },
    ])
  })
})

describe("findPeople", () => {
  const names = (search: string) =>
    findPeople(people, search).map((p) => p.name)

  it("searches names and parts without accents", () => {
    expect(names("duc")).toEqual(["Đức Duy"])
    expect(names("sao")).toEqual(["Lan"])
    expect(names("")).toHaveLength(3)
  })

  it("takes the whole name of a part for that part, not for a longer one", () => {
    const singers = [
      { name: "An", capabilities: ["Backing vocals"] },
      { name: "Vy", capabilities: ["Vocals"] },
    ]
    const found = (search: string) =>
      findPeople(singers, search).map((p) => p.name)
    expect(found("voca")).toEqual(["An", "Vy"])
    expect(found("vocals")).toEqual(["Vy"])
  })
})
