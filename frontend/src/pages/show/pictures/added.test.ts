import { expect, it } from "vitest"

import type { PictureAlbumDto } from "@/contracts/api"
import { addedOf, placeOf, stillThere } from "@/pages/show/pictures/added"
import {
  aFolder,
  anAlbum,
  files,
  picture,
} from "@/pages/show/pictures/pictures.fixture"

it("knows which pictures are new in an album that was there", () => {
  const before = anAlbum({ files: files(1, 2) })
  const after = anAlbum({ files: files(1, 2, 3) })
  expect(
    addedOf({ undoId: "u", albums: [after, aFolder(1)] }, [before], null)
  ).toEqual({
    undoId: "u",
    from: null,
    albums: [
      { albumId: "poster", driveIds: [picture(3)] },
      { albumId: "f1", driveIds: null },
    ],
  })
})

it("has nothing more to say once all of it is gone", () => {
  const added = addedOf(
    { undoId: "u", albums: [anAlbum(), aFolder(1)] },
    [],
    null
  )
  expect(stillThere(added, [anAlbum(), aFolder(1)])).toHaveLength(2)
  expect(stillThere(added, [anAlbum({ files: files(3) })])).toHaveLength(1)
  expect(stillThere(added, [anAlbum({ files: files(9) })])).toEqual([])
  expect(stillThere(added, [])).toEqual([])
  expect(stillThere(null, [anAlbum()])).toEqual([])
})

it("stands in the album it was added from, unless something else came out of it too", () => {
  const added = (from: string | null, ...albums: PictureAlbumDto[]) => {
    const now = addedOf({ undoId: "u", albums }, [], from)
    return placeOf(now, now.albums)
  }
  expect(added("poster", anAlbum())).toBe("poster")
  expect(added("poster", anAlbum(), aFolder(1))).toBeNull()
  expect(added("poster", aFolder(1))).toBeNull()
  expect(added(null, anAlbum())).toBeNull()
})
