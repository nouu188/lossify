import { describe, expect, it } from "vitest"

import type { ClubTrackDto, SongDto, TrackDto } from "@/contracts/api"
import {
  findLink,
  groupResults,
  typedOption,
} from "@/pages/show/ideas/song-options"
import { en } from "@/test/setup-texts"

const words = en.show.ideas.search

const track = (title: string, artist = "Vũ."): TrackDto => ({
  title,
  artist,
  durationSec: 200,
  recordingUrl: null,
})
const club = (title: string): ClubTrackDto => ({
  ...track(title),
  recordingUrl: "https://youtu.be/ysz5S6PUM-U",
  songId: "s-1",
  spaceId: "other-show",
  spaceName: "Acoustic Night",
  tone: "C",
  toneChange: "D",
  tempo: 76,
  meter: "4/4",
  recordingTone: "Bb",
  chartUrl: "https://example.com/sheet",
})

describe("findLink", () => {
  it("finds the link inside shared text and adds a missing https", () => {
    expect(
      findLink("Nghe thử bài này https://youtu.be/ysz5S6PUM-U?si=x nhé")
    ).toBe("https://youtu.be/ysz5S6PUM-U?si=x")
    expect(findLink("youtu.be/ysz5S6PUM-U")).toBe(
      "https://youtu.be/ysz5S6PUM-U"
    )
  })

  it("leaves song names alone", () => {
    expect(findLink("AC/DC - T.N.T")).toBeNull()
    expect(findLink("Mr. Siro / Đừng")).toBeNull()
  })
})

describe("typedOption", () => {
  it("keeps typed text as the title and a link as the recording", () => {
    expect(typedOption(words, "nang tho", null)).toMatchObject({
      title: "Use “nang tho”",
      song: { title: "nang tho" },
    })
    expect(typedOption(words, "https://a.vn/x", "https://a.vn/x").song).toEqual(
      {
        recordingUrl: "https://a.vn/x",
      }
    )
  })
})

describe("groupResults", () => {
  it("brings the club's key, recording and sheet along", () => {
    const [group] = groupResults(
      words,
      { club: [club("Lạ Lùng")], catalog: [], catalogAvailable: true },
      []
    )
    expect(group.label).toBe("Already in your club")
    expect(group.items[0].detail).toBe("Vũ., Acoustic Night")
    expect(group.items[0].song).toEqual({
      title: "Lạ Lùng",
      artist: "Vũ.",
      durationSec: 200,
      recordingUrl: "https://youtu.be/ysz5S6PUM-U",
      tone: "C",
      toneChange: "D",
      tempo: 76,
      meter: "4/4",
      recordingTone: "Bb",
      chartUrl: "https://example.com/sheet",
    })
  })

  it("lists a song once when the club and the catalogue both have it", () => {
    const groups = groupResults(
      words,
      {
        club: [club("Lạ Lùng")],
        catalog: [track("Lạ lùng"), track("Bước Qua Nhau")],
        catalogAvailable: true,
      },
      []
    )
    expect(groups.map((g) => g.items.map((o) => o.title))).toEqual([
      ["Lạ Lùng"],
      ["Bước Qua Nhau"],
    ])
  })

  it("marks songs this show already has", () => {
    const here = { id: "here", title: "Lạ Lùng", artist: "Vũ." } as SongDto
    const [online] = groupResults(
      words,
      { club: [], catalog: [track("Lạ Lùng")], catalogAvailable: true },
      [here]
    )
    expect(online.items[0]).toMatchObject({
      existingId: "here",
      detail: "Vũ., already in this show",
    })
  })
})
