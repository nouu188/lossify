import { describe, expect, it } from "vitest"

import { reorderLineup, shiftTarget } from "@/features/space-planning/reorder"

const sectionIds = ["demo", "mixing"]

/** demo: a, b, c   mixing: d, e */
function lineup() {
  return [
    { id: "a", sectionId: "demo", order: 1 },
    { id: "b", sectionId: "demo", order: 2 },
    { id: "c", sectionId: "demo", order: 3 },
    { id: "d", sectionId: "mixing", order: 4 },
    { id: "e", sectionId: "mixing", order: 5 },
  ]
}

/** Compact "section:id" order, easiest to read in a failure message. */
function layout(result: { id: string; sectionId: string; order: number }[]) {
  return result
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((song) => `${song.sectionId}:${song.id}`)
}

describe("reorderLineup", () => {
  it("moves a song to the last position of its own concept", () => {
    // The reported bug: the row below `c` is the next concept's header, so
    // dropping after `c` is the only way to reach the end of demo.
    const result = reorderLineup({
      songs: lineup(),
      sectionIds,
      draggedSongId: "a",
      targetSectionId: "demo",
      targetSongId: "c",
      edge: "after",
    })

    expect(layout(result)).toEqual([
      "demo:b",
      "demo:c",
      "demo:a",
      "mixing:d",
      "mixing:e",
    ])
  })

  it("inserts before the target by default", () => {
    const result = reorderLineup({
      songs: lineup(),
      sectionIds,
      draggedSongId: "c",
      targetSectionId: "demo",
      targetSongId: "a",
    })

    expect(layout(result)).toEqual([
      "demo:c",
      "demo:a",
      "demo:b",
      "mixing:d",
      "mixing:e",
    ])
  })

  it("moves a song into another concept on the requested side", () => {
    const result = reorderLineup({
      songs: lineup(),
      sectionIds,
      draggedSongId: "a",
      targetSectionId: "mixing",
      targetSongId: "d",
      edge: "after",
    })

    expect(layout(result)).toEqual([
      "demo:b",
      "demo:c",
      "mixing:d",
      "mixing:a",
      "mixing:e",
    ])
  })

  it("puts a song at the top of a concept when dropped on its header", () => {
    const result = reorderLineup({
      songs: lineup(),
      sectionIds,
      draggedSongId: "e",
      targetSectionId: "demo",
    })

    expect(layout(result)).toEqual([
      "demo:e",
      "demo:a",
      "demo:b",
      "demo:c",
      "mixing:d",
    ])
  })

  it("reindexes continuously across the whole show", () => {
    const result = reorderLineup({
      songs: lineup(),
      sectionIds,
      draggedSongId: "a",
      targetSectionId: "mixing",
      targetSongId: "e",
      edge: "after",
    })

    expect(result.map((song) => song.order)).toEqual([1, 2, 3, 4, 5])
  })

  it("moving down inside one concept lands one position later, not two", () => {
    const result = reorderLineup({
      songs: lineup(),
      sectionIds,
      draggedSongId: "a",
      targetSectionId: "demo",
      targetSongId: "b",
      edge: "after",
    })

    expect(layout(result)).toEqual([
      "demo:b",
      "demo:a",
      "demo:c",
      "mixing:d",
      "mixing:e",
    ])
  })

  it("does nothing when the song is dropped on itself or is unknown", () => {
    const base = {
      songs: lineup(),
      sectionIds,
      targetSectionId: "demo",
    }
    expect(
      reorderLineup({ ...base, draggedSongId: "a", targetSongId: "a" })
    ).toEqual([])
    expect(
      reorderLineup({ ...base, draggedSongId: "zzz", targetSongId: "b" })
    ).toEqual([])
    expect(
      reorderLineup({
        ...base,
        draggedSongId: "a",
        targetSectionId: "unknown",
        targetSongId: "b",
      })
    ).toEqual([])
  })
})

describe("shiftTarget", () => {
  it("moving down from the second-to-last song reaches the last slot of the concept", () => {
    // Previously this skipped straight into the next concept.
    const target = shiftTarget({
      songs: lineup(),
      sectionIds,
      songId: "b",
      direction: 1,
    })

    expect(target).toEqual({
      targetSectionId: "demo",
      targetSongId: "c",
      edge: "after",
    })

    const result = reorderLineup({
      songs: lineup(),
      sectionIds,
      draggedSongId: "b",
      ...target!,
    })
    expect(layout(result)).toEqual([
      "demo:a",
      "demo:c",
      "demo:b",
      "mixing:d",
      "mixing:e",
    ])
  })

  it("moving down from a concept's last song crosses into the next concept", () => {
    expect(
      shiftTarget({ songs: lineup(), sectionIds, songId: "c", direction: 1 })
    ).toEqual({
      targetSectionId: "mixing",
      targetSongId: "d",
      edge: "after",
    })
  })

  it("moving up steps before the previous song", () => {
    expect(
      shiftTarget({ songs: lineup(), sectionIds, songId: "d", direction: -1 })
    ).toEqual({
      targetSectionId: "demo",
      targetSongId: "c",
      edge: "before",
    })
  })

  it("returns null at the ends of the lineup", () => {
    expect(
      shiftTarget({ songs: lineup(), sectionIds, songId: "a", direction: -1 })
    ).toBeNull()
    expect(
      shiftTarget({ songs: lineup(), sectionIds, songId: "e", direction: 1 })
    ).toBeNull()
  })
})
