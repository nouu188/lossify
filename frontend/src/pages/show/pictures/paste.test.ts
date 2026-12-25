import { describe, expect, it } from "vitest"

import { LIMITS } from "@/contracts/constants"
import { readPaste } from "@/pages/show/pictures/paste"
import {
  aFolder,
  anAlbum,
  fileLink,
  folder,
  folderLink,
  picture,
  upTo,
} from "@/pages/show/pictures/pictures.fixture"

const show = { albums: [], into: null, listsFolders: true }

describe("readPaste", () => {
  it("finds the links between other words, also with commas between them", () => {
    const paste = readPaste(
      `mọi người ơi ${fileLink(1)}, ${fileLink(2)}\nvà thư mục: ${folderLink(1)}`,
      show
    )
    expect(paste).toMatchObject({ folders: 1, pictures: 2, leftOut: [] })
    expect(paste.albums).toHaveLength(2)
    expect(paste.links.map(({ kind }) => kind)).toEqual([
      "file",
      "file",
      "folder",
    ])
  })

  it("says what it cannot take", () => {
    const paste = readPaste(
      `https://photos.app.goo.gl/abc https://example.org/a.jpg ${fileLink(1)}`,
      show
    )
    expect(paste).toMatchObject({
      pictures: 1,
      // Google Photos has a sentence of its own.
      leftOut: ["https://example.org/a.jpg"],
      hasGooglePhotos: true,
      hasNoLink: false,
    })
    expect(readPaste("poster đây", show)).toMatchObject({
      links: [],
      leftOut: [],
      hasNoLink: true,
    })
    expect(readPaste("  ", show).hasNoLink).toBe(false)
  })

  it("says that nobody can tell what an open link leads to", () => {
    const paste = readPaste(
      `https://drive.google.com/open?id=${picture(1)} ${fileLink(2)}`,
      show
    )
    expect(paste).toMatchObject({ pictures: 2, unclear: 1 })
  })

  it("does not add a folder of the show again", () => {
    const paste = readPaste(folderLink(1), { ...show, albums: [aFolder(1)] })
    expect(paste).toMatchObject({ links: [], folders: 0, foldersKnown: 1 })
  })

  it("compares pictures only with the album they go into", () => {
    const poster = anAlbum()
    const text = `${fileLink(1)} ${fileLink(9)}`
    expect(readPaste(text, { ...show, albums: [poster] })).toMatchObject({
      pictures: 2,
      picturesKnown: 0,
    })
    expect(
      readPaste(text, { ...show, albums: [poster], into: poster })
    ).toMatchObject({ pictures: 1, picturesKnown: 1, names: [] })
  })

  it("asks for a name only where Google has none", () => {
    const text = `${folderLink(1)} ${fileLink(1)} ${fileLink(2)}`
    expect(readPaste(text, show).names).toEqual([
      { key: "files", at: 2, pictures: 2 },
    ])
    expect(readPaste(text, { ...show, listsFolders: false }).names).toEqual([
      { key: folder(1), at: 1, pictures: null },
      { key: "files", at: 2, pictures: 2 },
    ])
  })

  it("asks for no names at all when there would be a long list of them", () => {
    const text = upTo(6).map(folderLink).join(" ")
    expect(readPaste(text, { ...show, listsFolders: false }).names).toEqual([])
  })

  it("knows how much fits", () => {
    const many = (count: number) =>
      upTo(count)
        .map((n) => fileLink(1000 + n))
        .join(",")
    const all = LIMITS.picturesPerAlbum
    expect(readPaste(many(all), show).tooMany).toBeNull()
    expect(readPaste(many(all + 1), show).tooMany).toBe("pictures")
    const poster = anAlbum()
    expect(
      readPaste(many(all), { ...show, albums: [poster], into: poster }).tooMany
    ).toBe("pictures")

    const albums = upTo(LIMITS.albumsPerShow).map((n) => aFolder(n))
    expect(readPaste(fileLink(1), { ...show, albums }).tooMany).toBe("albums")
    expect(
      readPaste(fileLink(9), {
        ...show,
        albums: [poster, ...albums.slice(1)],
        into: poster,
      }).tooMany
    ).toBeNull()
  })
})
