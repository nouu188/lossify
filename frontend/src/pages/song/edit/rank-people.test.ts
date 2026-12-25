import { describe, expect, it } from "vitest"

import type { MemberDto } from "@/contracts/api"
import {
  clubPlayers,
  groupForStretch,
  groupPeople,
  rankPeople,
  suggestPeople,
} from "@/pages/song/edit/rank-people"

const member = (memberId: string, name: string, capabilities: string[]) => ({
  memberId,
  name,
  capabilities,
})
const part = (name: string, ...memberIds: string[]) => ({ name, memberIds })

const members = [
  member("zed", "Zed", []),
  member("an", "An", ["Bass", "Vocals"]),
  member("lan", "Lan", ["Bass"]),
  member("minh", "Minh", ["Bass guitar"]),
  member("hathu", "Hà Thu", ["Bass"]),
  member("dung", "Dũng", ["Guitar"]),
]
const songs = [
  { parts: [part("Vocals", "an"), part("Bass", "an")] },
  { parts: [part("Vocals", "lan"), part("Guitar", "dung")] },
  { parts: [part("Guitar", "dung")] },
]
const onBass = { members, part: "Bass", songs, songParts: [part("Bass")] }

describe("rankPeople", () => {
  it("puts people who can play the part first, then those on the fewest songs, then the alphabet", () => {
    expect(rankPeople(onBass).map((p) => p.memberId)).toEqual([
      "hathu",
      "an",
      "lan",
      "minh",
      "zed",
      "dung",
    ])
  })

  it("counts songs, not parts", () => {
    const an = rankPeople(onBass).find((p) => p.memberId === "an")
    expect(an?.songs).toBe(1)
  })

  it("puts those who are in this song already last among the people who can play it", () => {
    const ranked = rankPeople({
      ...onBass,
      songParts: [part("Bass"), part("Vocals", "hathu"), part("Cajon", "zed")],
    })
    expect(ranked.map((p) => p.memberId).slice(0, 3)).toEqual([
      "an",
      "lan",
      "hathu",
    ])
    expect(ranked[2].alsoOn).toEqual(["Vocals"])
  })
})

describe("suggestPeople", () => {
  it("offers at most three, and nobody who is in the song already or cannot play the part", () => {
    expect(
      suggestPeople({
        ...onBass,
        members: [
          ...members,
          member("tu", "Tú", ["Bass"]),
          member("vy", "Vy", ["Bass"]),
        ],
        songParts: [part("Bass"), part("Vocals", "hathu")],
      }).map((p) => p.name)
    ).toEqual(["Tú", "Vy", "An"])
    expect(suggestPeople({ ...onBass, part: "Drums" })).toEqual([])
  })
})

describe("groupPeople", () => {
  it("starts with the people on the part and names every group", () => {
    const songParts = [part("Bass", "dung"), part("Vocals", "hathu")]
    const groups = groupPeople(rankPeople({ ...onBass, songParts }), ["dung"])
    expect(
      groups.map((g) => [g.kind, g.people.map((p) => p.memberId)])
    ).toEqual([
      ["onPart", ["dung"]],
      ["canPlay", ["an", "lan"]],
      ["inSong", ["hathu"]],
      ["others", ["minh", "zed"]],
    ])
  })
})

describe("groupForStretch", () => {
  it("offers the singers of the song first, then its players, then the rest of the show", () => {
    const songParts = [
      part("Bass", "an"),
      part("Backing vocals", "minh", "lan"),
    ]
    const groups = groupForStretch(members, songParts, ["lan"])
    expect(
      groups.map((g) => [g.kind, g.people.map((p) => p.memberId)])
    ).toEqual([
      ["onPart", ["lan"]],
      ["inSong", ["minh", "an"]],
      ["others", ["dung", "hathu", "zed"]],
    ])
  })
})

describe("clubPlayers", () => {
  it("finds active club members who can play it and are not in the show", () => {
    const person = (id: string, capabilities: string[], status = "active") =>
      ({ id, name: id, capabilities, status }) as MemberDto
    expect(
      clubPlayers(
        [
          person("vy", ["Violin"]),
          person("an", ["Violin"]),
          person("binh", ["Violin"]),
          person("cuc", ["Violin"], "invited"),
          person("dung", ["Bass"]),
        ],
        ["an"],
        "Violin"
      ).map((m) => m.id)
    ).toEqual(["binh", "vy"])
  })
})
