import { describe, expect, it } from "vitest"

import {
  canChooseByPlayers,
  carriedBy,
  chooseByPlayers,
  offered,
  rankBringers,
} from "@/pages/show/gear/gear-people"
import { aThing, anAmp, bringer } from "@/pages/show/gear/gear.fixture"

const person = (name: string, ...capabilities: string[]) => ({
  memberId: name.toLowerCase(),
  name,
  capabilities,
})
const part = (name: string, ...memberIds: string[]) => ({ name, memberIds })
const [an, binh, chi, duy, em] = [
  person("An", "Guitar"),
  person("Binh", "Guitar"),
  person("Chi", "Guitar", "Bass"),
  person("Duy", "Guitar"),
  person("Em", "Vocals"),
]
const members = [em, duy, chi, binh, an]
const songs = [
  { parts: [part("Guitar", "binh", "chi"), part("Vocals", "em")] },
  { parts: [part("guitar ", "chi"), part("Bass", "duy")] },
]

const rank = (thing = aThing("Guitar"), carried = new Map<string, number>()) =>
  rankBringers(thing, { members, songs, carried })

describe("rankBringers", () => {
  it("has who plays it in the setlist first, the one with more songs before, then who can play it", () => {
    expect(rank()).toEqual(["chi", "binh", "an", "duy"])
    expect(offered(rank())).toEqual(["chi", "binh", "an"])
  })

  it("puts who carries less before who has more songs, but nobody before the players", () => {
    expect(
      rank(
        aThing("Guitar"),
        new Map([
          ["chi", 2],
          ["binh", 1],
          ["an", 1],
        ])
      )
    ).toEqual(["binh", "chi", "duy", "an"])
  })

  it("never offers who is on it, also not who has said no", () => {
    expect(
      rank(aThing("Guitar", { bringers: [bringer("chi", "no")] }))
    ).toEqual(["binh", "an", "duy"])
  })

  it("does not know who owns an amp", () => {
    expect(rank(anAmp())).toEqual([])
  })
})

it("counts what somebody carries, without what they can't bring", () => {
  expect(
    carriedBy([
      aThing("Guitar", { bringers: [bringer("an", "yes"), bringer("chi")] }),
      aThing("Bass", { bringers: [bringer("an"), bringer("chi", "no")] }),
    ])
  ).toEqual(
    new Map([
      ["an", 2],
      ["chi", 1],
    ])
  )
})

describe("chooseByPlayers", () => {
  const choose = (...things: ReturnType<typeof aThing>[]) =>
    chooseByPlayers(things, songs, members).map(({ thing, memberIds }) => [
      thing.name,
      memberIds,
    ])

  it("takes as many players as play it at once, those with most songs", () => {
    expect(choose(aThing("Guitar"), aThing("Bass"))).toEqual([
      ["Guitar", ["chi"]],
      ["Bass", ["duy"]],
    ])
    const together = { song: "Tình Cờ", players: 2 }
    expect(
      choose(aThing("Guitar", { setlist: { songs: 2, together } }))
    ).toEqual([["Guitar", ["chi", "binh"]]])
  })

  it("leaves out what is decided, what nobody plays, what was added, and what stands at most venues", () => {
    const played = [
      {
        parts: ["Trống", "Drum kit", "Piano", "Sáo"].map((n) => part(n, "an")),
      },
    ]
    const all = (name: string, changes = {}) =>
      chooseByPlayers([aThing(name, changes)], played, members)
    expect(all("Trống")).toEqual([])
    expect(all("Drum kit")).toEqual([])
    expect(all("Piano")).toEqual([])
    expect(all("Violin")).toEqual([])
    expect(all("Sáo")).toHaveLength(1)
    expect(all("Sáo", { atVenue: true })).toEqual([])
    expect(all("Sáo", { bringers: [bringer("chi", "no")] })).toEqual([])
    expect(canChooseByPlayers(aThing("Sáo"), played, members)).toBe(true)
    expect(canChooseByPlayers(anAmp(), played, members)).toBe(false)
  })

  it("gives the next thing to who has nothing yet, among equals", () => {
    const equal = [
      { parts: [part("Guitar", "an", "binh"), part("Bass", "an", "binh")] },
    ]
    expect(
      chooseByPlayers([aThing("Guitar"), aThing("Bass")], equal, members).map(
        (c) => c.memberIds
      )
    ).toEqual([["an"], ["binh"]])
  })
})
