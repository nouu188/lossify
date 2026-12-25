import { describe, expect, it } from "vitest"

import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { canWait } from "@/lib/needs"
import { buildTodos } from "@/pages/show/lineup/todos"
import { en } from "@/test/setup-texts"

const sung = (id: string, tone = "G") =>
  ({
    id,
    title: id,
    tone,
    parts: [{ id: `${id}-v`, name: "Vocals", memberIds: ["lan"] }],
  }) as unknown as SongDto
const [a, b, c] = [sung("a"), sung("b", "C"), sung("c")]
const an = { memberId: "an", name: "An" } as SpaceMemberDto

type Input = Parameters<typeof buildTodos>[1]
const todosOf = (
  open: Partial<Input["needs"]>,
  daysLeft = 12,
  changes: Partial<Input> = {}
) =>
  buildTodos(en.core, {
    needs: {
      needPeople: [],
      incomplete: [],
      notRehearsed: [],
      noFreeTime: [],
      ...open,
    },
    gear: null,
    lineup: [
      { id: "s1", name: "Demo", songIds: ["a", "b"] },
      { id: "s2", name: "Finale", songIds: ["c"] },
    ],
    songs: [a, b, c],
    daysLeft,
    isBooked: true,
    nameOf: () => "Lan",
    ...changes,
  })

describe("buildTodos", () => {
  const all = {
    needPeople: [a],
    incomplete: [b],
    notRehearsed: [b, c],
    noFreeTime: [an],
  }

  it("has the words and the order of the overview, then the hints", () => {
    const todos = todosOf(all)
    expect(todos.map((t) => t.title)).toEqual([
      "1 of 3 songs needs people",
      "2 songs aren't in a rehearsal yet",
      "1 person hasn't marked free time",
      "1 song is missing a key or a recording",
      "Lan sings 3 songs in a row",
    ])
    expect(todos.map(canWait)).toEqual([false, false, false, false, true])
    expect(todos.map((t) => t.action?.kind)).toEqual([
      "cast",
      "rehearse",
      "remind",
      undefined,
      undefined,
    ])
    expect(todos[1].songIds).toEqual(["b", "c"])
    expect(todosOf(all, 60).every(canWait)).toBe(true)
  })

  it("leaves only the empty places on the day of the show", () => {
    expect(todosOf(all, 0).map((t) => t.key)).toEqual(["unassigned"])
  })

  it("asks for free time only while a song is left to plan", () => {
    expect(
      todosOf({ noFreeTime: [an] }).some((t) => t.key === "no-free-time")
    ).toBe(false)
  })

  it("gives hints about long voice runs and repeated keys, with their place in the running order", () => {
    const [voice, key] = todosOf({}, 12, { songs: [a, sung("b"), c] })
    expect(voice.title).toBe("Lan sings 3 songs in a row")
    expect(voice.songIds).toEqual(["a", "b", "c"])
    expect(key.title).toBe("3 songs in a row in the same key")
    expect(key.why).toContain("Songs 1 to 3 all start in G")
  })
})

describe("things to bring", () => {
  const gear = { things: 8, here: 2, nobody: ["Bass"], daysLeft: 11 }

  it("has the words of the overview and leads to the other view", () => {
    expect(todosOf({}, 12, { gear, lineup: [] })).toEqual([
      expect.objectContaining({
        key: "gear",
        title: "Nobody's bringing Bass yet",
        action: { kind: "gear", label: "Choose who brings them" },
      }),
    ])
  })

  it("asks to tick on the day, until everything has arrived", () => {
    const day = (here: number) =>
      todosOf({}, 0, { gear: { ...gear, here, daysLeft: 0 }, lineup: [] })
    expect(day(2)).toEqual([
      expect.objectContaining({
        key: "gear-day",
        title: "2 of 8 things are here",
      }),
    ])
    expect(day(8)).toEqual([])
  })
})
