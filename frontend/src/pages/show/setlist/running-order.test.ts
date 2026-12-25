import { describe, expect, it } from "vitest"

import type { SongDto } from "@/contracts/api"
import {
  orderNames,
  runningClock,
  runningOrder,
} from "@/pages/show/setlist/running-order"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const song = (id: string, over: Partial<SongDto> = {}) =>
  ({
    id,
    title: id,
    artist: "",
    notes: "",
    durationSec: null,
    parts: [],
    ...over,
  }) as SongDto

describe("runningOrder", () => {
  it("numbers songs across sections and leaves empty sections out", () => {
    const order = runningOrder(
      [
        { id: "1", name: "Demo", songIds: ["a", "b"] },
        { id: "2", name: "Empty", songIds: [] },
        { id: "3", name: "Mixing", songIds: ["c"] },
      ],
      [song("c"), song("a"), song("b"), song("idea")],
      []
    )
    expect(
      order.map((s) => [s.name, s.songs.map((x) => `${x.number} ${x.id}`)])
    ).toEqual([
      ["Demo", ["1 a", "2 b"]],
      ["Mixing", ["3 c"]],
    ])
  })

  it("names people, keeps only filled parts and skips songs that are not loaded yet", () => {
    const parts = [
      { id: "p1", name: "Vocals", memberIds: ["m1", "gone"] },
      { id: "p2", name: "Bass", memberIds: [] },
    ]
    const [section] = runningOrder(
      [{ id: "1", name: "Demo", songIds: ["a", "new"] }],
      [song("a", { parts })],
      [{ memberId: "m1", name: "Minh An" }]
    )
    expect(section.songs).toHaveLength(1)
    const [part, ...others] = section.songs[0].parts
    expect(others).toEqual([])
    expect(part.name).toBe("Vocals")
    expect(orderNames(en.core, part.people)).toEqual([
      "Minh An",
      "Former member",
    ])
    // The order is saved on the device: who left is said in the language of the moment.
    expect(orderNames(vi.core, part.people)).toEqual([
      "Minh An",
      "Thành viên cũ",
    ])
  })
})

describe("runningClock", () => {
  const lengths = (...seconds: (number | null)[]) =>
    seconds.map((durationSec) => ({ durationSec }))

  it("adds lengths to the start time", () => {
    const clock = runningClock(lengths(180, 240), 1_000)
    expect(clock.starts).toEqual([
      { at: 1_000, about: false },
      { at: 181_000, about: false },
    ])
    expect(clock).toMatchObject({ end: 421_000, missing: 0 })
  })

  it("counts four minutes for a missing length and says so from then on", () => {
    const clock = runningClock(lengths(180, null, 300), 0)
    expect(clock).toMatchObject({ missing: 1 })
    expect(clock.starts).toEqual([
      { at: 0, about: false },
      { at: 180_000, about: false },
      { at: 420_000, about: true },
    ])
  })
})
