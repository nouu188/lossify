import { describe, expect, it } from "vitest"

import { newOnParts, takeovers } from "@/pages/show/takeovers"
import { makeSong } from "@/pages/song/song.fixture"

const part = (name: string, ...memberIds: string[]) => ({
  id: name,
  name,
  memberIds,
})

describe("takeovers", () => {
  it("names each new person once, with all their new parts song by song", () => {
    const song = makeSong({ id: "a" })
    const other = makeSong({ id: "c", parts: [part("Cajon", "nam")] })
    expect(
      takeovers([
        { song, part: part("Bass", "nam") },
        { song, part: part("Drums", "nam", "duy") },
        { song: other, part: other.parts[0] },
      ])
    ).toEqual([
      {
        memberId: "nam",
        songs: [
          { song, parts: ["Bass", "Drums"] },
          { song: other, parts: ["Cajon"] },
        ],
      },
      { memberId: "duy", songs: [{ song, parts: ["Drums"] }] },
    ])
  })
})

describe("newOnParts", () => {
  it("leaves out whoever was on the part before, and songs that are gone", () => {
    const before = [
      makeSong({ id: "a", parts: [part("Vocals", "an"), part("Bass")] }),
      makeSong({ id: "b", parts: [part("Cajon")] }),
    ]
    const now = makeSong({
      id: "a",
      parts: [
        part("Vocals", "an", "duy"),
        part("Bass", "nam"),
        part("Rap", "an"),
      ],
    })
    expect(
      takeovers(newOnParts(["a", "b"], before, [now])).map((p) => [
        p.memberId,
        p.songs.map((s) => s.parts),
      ])
    ).toEqual([
      ["duy", [["Vocals"]]],
      ["nam", [["Bass"]]],
      ["an", [["Rap"]]],
    ])
  })
})
