import { describe, expect, it } from "vitest"

import type { UpdateSongInput } from "@/contracts/api"
import { mergeSong } from "@/pages/song/edit/merge"

describe("mergeSong", () => {
  const vocal = { id: "v", name: "Vocals", memberIds: ["an"] }
  const bass = { id: "b", name: "Bass", memberIds: ["thu"] }
  const before: UpdateSongInput = {
    version: 3,
    title: "Phố Không Em",
    artist: "Thái Đinh",
    recordingUrl: null,
    durationSec: null,
    recordingTone: null,
    chartUrl: null,
    tone: "D",
    toneChange: null,
    notes: "",
    parts: [vocal, bass],
  }

  it("keeps their key when I only wrote a note", () => {
    const merged = mergeSong(
      before,
      { ...before, notes: "Slower" },
      { ...before, version: 4, tone: "Em" }
    )
    expect(merged).toEqual({
      ...before,
      version: 4,
      tone: "Em",
      notes: "Slower",
    })
  })

  it("lets mine win where both changed the same field, and keeps the cover I chose", () => {
    const cover = { ink: "jade", motif: "moon" } as const
    const merged = mergeSong(
      before,
      { ...before, tone: "G", cover },
      { ...before, version: 4, tone: "Em" }
    )
    expect(merged).toMatchObject({ version: 4, tone: "G", cover })
  })

  const partsAfter = (
    mine: UpdateSongInput["parts"],
    theirs: UpdateSongInput["parts"]
  ) =>
    mergeSong(
      before,
      { ...before, parts: mine },
      { ...before, version: 4, parts: theirs }
    ).parts

  it("merges people part by part, also when parts moved", () => {
    const drums = { id: "d", name: "Drums", memberIds: ["nam"] }
    expect(
      partsAfter(
        [vocal, { ...bass, memberIds: ["thu", "ly"] }],
        [drums, { ...bass, memberIds: ["thu", "ngoc"] }, vocal]
      )
    ).toEqual([vocal, { ...bass, memberIds: ["thu", "ngoc", "ly"] }, drums])
  })

  it("keeps a part removed by either side away, unless I was changing it", () => {
    expect(partsAfter([vocal], [vocal, bass])).toEqual([vocal])
    expect(partsAfter([vocal, bass], [vocal])).toEqual([vocal])
    expect(partsAfter([vocal, { ...bass, name: "Bass 2" }], [vocal])).toEqual([
      vocal,
      { ...bass, name: "Bass 2" },
    ])
  })

  it("does not end up with the same new part twice", () => {
    const mine = { name: "Drums", memberIds: ["nam"] }
    const theirs = { id: "d", name: "Drums", memberIds: ["huy"] }
    expect(partsAfter([vocal, bass, mine], [vocal, bass, theirs])).toEqual([
      vocal,
      bass,
      { ...theirs, memberIds: ["huy", "nam"] },
    ])
  })
})
