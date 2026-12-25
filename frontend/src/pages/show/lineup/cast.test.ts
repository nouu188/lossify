import { describe, expect, it } from "vitest"

import { castLine, openParts, songsToCast } from "@/pages/show/lineup/cast"
import { en } from "@/test/setup-texts"

const parts = [
  { id: "1", name: "Vocals", memberIds: ["an", "lan"] },
  { id: "2", name: "Guitar", memberIds: ["an"] },
  { id: "3", name: "Cajon", memberIds: [] },
]
const t = { ...en.core, ...en.show }
const nameOf = (id: string) => ({ an: "Nguyễn Minh An", lan: "Lan Phạm" })[id]

describe("cast", () => {
  it("lists the parts nobody is on", () => {
    expect(openParts(parts)).toEqual(["Cajon"])
  })

  it("tells the caller their own parts first", () => {
    expect(castLine(t, { parts }, "an", nameOf)).toBe("You: Vocals, Guitar")
  })

  it("names everyone once for the rest", () => {
    expect(castLine(t, { parts }, null, nameOf)).toBe(
      "Nguyễn Minh An, Lan Phạm"
    )
  })
})

describe("songsToCast", () => {
  const song = (id: string, ...people: string[]) => ({
    id,
    parts: [{ id: `${id}-v`, name: "Vocals", memberIds: people }],
  })
  const lineup = [song("a"), song("b", "an"), song("c"), { id: "d", parts: [] }]

  it("lists the songs that need people in running order", () => {
    expect(songsToCast(lineup)).toEqual(["a", "c", "d"])
  })

  it("starts at the song that was tapped and leaves out none", () => {
    expect(songsToCast(lineup, "c")).toEqual(["c", "d", "a"])
  })

  it("is about one song when that one needs nobody", () => {
    expect(songsToCast(lineup, "b")).toEqual(["b"])
  })
})
