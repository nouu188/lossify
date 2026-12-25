import { describe, expect, it } from "vitest"

import {
  backText,
  isOpen,
  placesNow,
  placesOf,
} from "@/pages/show/people/removal"
import { makeSong } from "@/pages/song/song.fixture"
import { vi } from "@/test/languages"
import { en } from "@/test/setup-texts"

const part = (name: string, ...memberIds: string[]) => ({
  id: name,
  name,
  memberIds,
})
const song = makeSong({
  id: "a",
  parts: [part("Vocals", "an", "duy"), part("Bass", "an"), part("Drums")],
})
const idea = makeSong({ id: "b", parts: [part("Vocals", "an")] })
const mine = [
  { song, number: 1, parts: ["Vocals", "Bass"] },
  { song: idea, number: undefined, parts: ["Vocals"] },
]

describe("placesOf", () => {
  it("lists every part of a person, with who stays on it", () => {
    expect(
      placesOf("an", mine).map((p) => [p.part.name, p.staying, p.isIdea])
    ).toEqual([
      ["Vocals", ["duy"], false],
      ["Bass", [], false],
      ["Vocals", [], true],
    ])
  })
})

describe("placesNow", () => {
  const places = placesOf("an", mine)
  const members = [{ memberId: "nam" }, { memberId: "duy" }]

  it("follows the songs of now, so a place that is filled is not open", () => {
    const later = makeSong({ id: "a", parts: [part("bass", "nam")] })
    const now = placesNow(places, [later], members)
    // Vocals and the idea are gone meanwhile, and nobody has to take them over.
    expect(now.map((p) => p.part.name)).toEqual(["bass"])
    expect(now.filter(isOpen)).toHaveLength(0)
  })

  it("does not count the person who is out, even while an old list still has them", () => {
    expect(
      placesNow(places, [song, idea], members).map((p) => p.part.memberIds)
    ).toEqual([["duy"], [], []])
  })
})

describe("backText", () => {
  const backIn =
    ({ core, show }: typeof en) =>
    (skippedSongs: number, skippedRehearsals: number, skippedThings = 0) =>
      backText({ ...core, ...show }, "An", "Tình Ca", {
        skippedSongs,
        skippedRehearsals,
        skippedThings,
      })

  it("says what Undo could not bring back", () => {
    const back = backIn(en)
    expect(back(0, 0)).toEqual({ title: "An is back in Tình Ca" })
    expect(back(0, 1)).toEqual({
      title: "An is back in the show",
      description: "1 rehearsal has moved since, so An needs to answer again.",
    })
    expect(back(2, 2).description).toBe(
      "2 songs have changed since, so check who plays. 2 rehearsals have moved since, so An needs to answer again."
    )
    expect(back(0, 0, 1)).toEqual({
      title: "An is back in the show",
      description: "An is no longer down to bring 1 thing.",
    })
    expect(back(1, 0, 2).description).toBe(
      "1 song has changed since, so check who plays. An is no longer down to bring 2 things."
    )
  })

  it("says it in Vietnamese", () => {
    const back = backIn(vi)
    expect(back(0, 0)).toEqual({ title: "An đã trở lại Tình Ca" })
    expect(back(0, 1)).toEqual({
      title: "An đã trở lại chương trình",
      description: expect.stringMatching(
        /^Trong lúc đó có 1\sbuổi tập bị dời, An cần trả lời lại\.$/
      ),
    })
    expect(back(2, 0).description).toMatch(
      /có 2\sbài thay đổi\. Xem lại phân công của An\.$/
    )
    expect(back(1, 2).description).toMatch(
      /có 1\sbài thay đổi và 2\sbuổi tập bị dời\. Xem lại phân công và nhờ An trả lời lại\.$/
    )
  })
})
