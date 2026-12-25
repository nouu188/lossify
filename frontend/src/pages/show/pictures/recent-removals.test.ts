import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { MINUTE } from "@/contracts/logic"
import {
  forgetRemoval,
  recentRemovals,
  rememberRemoval,
  removedRows,
} from "@/pages/show/pictures/recent-removals"

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ now: 0, toFake: ["Date"] })
})
afterEach(() => {
  vi.useRealTimers()
})

const one = (undoId: string, albumId = "a", isAlbum = false) => ({
  undoId,
  albumId,
  name: albumId.toUpperCase(),
  pictures: isAlbum ? null : 1,
  isAlbum,
})

it("remembers what was removed in a show for as long as it can come back", () => {
  rememberRemoval("s", one("1"))
  vi.setSystemTime(10 * MINUTE)
  rememberRemoval("s", one("2"))
  expect(recentRemovals("s").map(({ undoId }) => undoId)).toEqual(["2", "1"])
  expect(recentRemovals("another show")).toEqual([])
  vi.setSystemTime(16 * MINUTE)
  expect(recentRemovals("s").map(({ undoId }) => undoId)).toEqual(["2"])
  forgetRemoval("s", "2")
  expect(recentRemovals("s")).toEqual([])
})

it("makes one row of an album, to be undone from the newest on", () => {
  for (const removal of [one("1"), one("2", "b", true), one("3")])
    rememberRemoval("s", removal)
  const [a, b] = removedRows(recentRemovals("s"))
  expect(a).toMatchObject({ name: "A", pictures: 2, undoIds: ["3", "1"] })
  expect(b).toMatchObject({ name: "B", pictures: null, isAlbum: true })
})

it("does not count pictures that nobody counted", () => {
  rememberRemoval("s", one("1"))
  rememberRemoval("s", one("2", "a", true))
  expect(removedRows(recentRemovals("s"))).toEqual([
    {
      albumId: "a",
      name: "A",
      pictures: null,
      isAlbum: true,
      undoIds: ["2", "1"],
    },
  ])
})
