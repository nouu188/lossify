import { describe, expect, it } from "vitest"

import type { RehearsalDto, SongDto } from "@/contracts/api"
import { DAY, HOUR } from "@/contracts/logic"
import type { PersonSong } from "@/pages/show/people/people-model"
import { nextToAnswer, openAbout } from "@/pages/show/people/people-open"

const NOW = Date.parse("2026-12-23T02:00:00.000Z")
const rehearsal = (days: number, called: string[], answered: string[] = []) =>
  ({
    id: `in-${days}`,
    startsAt: new Date(NOW + days * DAY).toISOString(),
    endsAt: new Date(NOW + days * DAY + 2 * HOUR).toISOString(),
    calledMemberIds: called,
    replies: answered.map((memberId) => ({ memberId, reply: "no", note: "" })),
  }) as unknown as RehearsalDto
const onSong = (number?: number): PersonSong[] => [
  { song: { id: "s" } as SongDto, parts: ["Vocals"], number },
]
const linh = { memberId: "linh", capabilities: ["Vocals", "Bass"] }
const about = (
  known: Partial<Parameters<typeof openAbout>[1]>,
  person = linh
) =>
  openAbout(
    person,
    { songsOf: null, toAnswer: undefined, slotsByMember: null, ...known },
    NOW,
    "Asia/Ho_Chi_Minh"
  )

describe("the rehearsal that waits for answers", () => {
  it("is the next one somebody owes an answer for, like on Home", () => {
    const next = (...rehearsals: RehearsalDto[]) =>
      nextToAnswer(rehearsals, NOW)?.id
    expect(
      next(
        rehearsal(4, ["linh"]),
        rehearsal(3, ["linh"]),
        // Everybody has answered, and this one has begun.
        rehearsal(2, ["an"], ["an"]),
        rehearsal(-0.01, ["linh"])
      )
    ).toBe("in-3")
    expect(next(rehearsal(2, ["an"], ["an"]))).toBeUndefined()
  })
})

describe("what is open about somebody", () => {
  it("says nothing about what is not loaded", () => {
    expect(about({})).toEqual([])
  })

  it("asks for an answer only from whoever is called and has given none, not even a no", () => {
    expect(about({ toAnswer: rehearsal(2, ["linh"]) })).toEqual(["answer"])
    expect(about({ toAnswer: rehearsal(2, ["linh", "an"], ["linh"]) })).toEqual(
      []
    )
    expect(about({ toAnswer: rehearsal(2, ["an"]) })).toEqual([])
  })

  it("counts songs of the lineup only: an idea is no work yet", () => {
    expect(about({ songsOf: new Map([["linh", onSong(1)]]) })).toEqual([])
    expect(about({ songsOf: new Map([["linh", onSong()]]) })).toEqual(["songs"])
    expect(about({ songsOf: new Map() })).toEqual(["songs"])
  })

  it("misses the free time of everybody who has marked none, like their row, with a song or without", () => {
    const none = new Map([["linh", []]])
    const songsOf = new Map([["linh", onSong(1)]])
    expect(about({ slotsByMember: none, songsOf })).toEqual(["free"])
    expect(about({ slotsByMember: none })).toEqual(["free"])
    expect(about({ slotsByMember: none, songsOf: new Map() })).toEqual([
      "songs",
      "free",
    ])
    const tomorrow = { start: NOW + DAY, end: NOW + DAY + 2 * HOUR }
    const some = new Map([["linh", [tomorrow]]])
    expect(about({ slotsByMember: some, songsOf })).toEqual([])
  })

  it("knows who has picked no parts", () => {
    expect(about({}, { memberId: "linh", capabilities: [] })).toEqual(["parts"])
  })
})
