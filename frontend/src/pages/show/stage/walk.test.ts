import { describe, expect, it } from "vitest"

import type { OrderSong } from "@/pages/show/setlist/running-order"
import {
  aheadOf,
  newSection,
  partsOf,
  songAt,
  step,
} from "@/pages/show/stage/walk"

const song = (number: number, people: string[] = []) =>
  ({
    id: `s${number}`,
    number,
    parts: [{ name: "Vocals", people: people.map((id) => ({ id, name: id })) }],
  }) as unknown as OrderSong

const songs = [
  song(1),
  song(2, ["me"]),
  song(3),
  song(4),
  song(5, ["me", "you"]),
]
const mine = (s: OrderSong) => partsOf(s, "me").length > 0

describe("stage walk", () => {
  it("moves one song at a time and stops at both ends", () => {
    expect(step(songs, songs[0], 1)).toBe(songs[1])
    expect(step(songs, songs[2], -1)).toBe(songs[1])
    expect(step(songs, songs[0], -1)).toBeUndefined()
    expect(step(songs, songs[4], 1)).toBeUndefined()
  })

  it("skips to the reader's own songs and says how far they are", () => {
    expect(step(songs, songs[1], 1, mine)).toBe(songs[4])
    expect(step(songs, songs[3], -1, mine)).toBe(songs[1])
    expect(aheadOf(songs[1], songs[4])).toEqual({ songs: 3, number: 5 })
    expect(aheadOf(songs[3], songs[4])).toEqual({ songs: 1, number: 5 })
    expect(partsOf(songs[1], null)).toEqual([])
  })

  it("keeps its place when the lineup changes during the show", () => {
    expect(songAt(songs, null)).toBe(songs[0])
    expect(songAt(songs, { songId: "s3", number: 9 })).toBe(songs[2])
    expect(songAt(songs, { songId: "removed", number: 4 })).toBe(songs[3])
    expect(songAt(songs, { songId: "removed", number: 9 })).toBe(songs[4])
    expect(songAt([], null)).toBeUndefined()
  })

  it("names a section only where it begins", () => {
    const order = [
      { id: "a", name: "Demo", songs: songs.slice(0, 2) },
      { id: "b", name: "Mixing", songs: songs.slice(2) },
    ]
    expect(newSection(order, songs[0], songs[1])).toBeNull()
    expect(newSection(order, songs[1], songs[2])).toBe("Mixing")
  })
})
