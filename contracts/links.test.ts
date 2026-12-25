import { describe, expect, it } from "vitest"

import {
  albumsIn,
  cleanVideoTitle,
  driveFrame,
  drivePage,
  drivePicture,
  isGooglePhotos,
  isKnownDrive,
  isOpenLink,
  isPlainUrl,
  linkHost,
  linksIn,
  originalOf,
  parseDriveLink,
  parseRecording,
  parseTimestamp,
  withDriveFiles,
  type DriveLink,
} from "./links"

describe("parseRecording", () => {
  it.each([
    ["https://www.youtube.com/watch?v=kJQP7kiw5Fk", "youtube", "kJQP7kiw5Fk", 0],
    ["https://youtu.be/kJQP7kiw5Fk?t=1m30s", "youtube", "kJQP7kiw5Fk", 90],
    ["https://music.youtube.com/watch?v=kJQP7kiw5Fk&list=x", "youtube", "kJQP7kiw5Fk", 0],
    ["https://www.youtube.com/shorts/kJQP7kiw5Fk", "youtube", "kJQP7kiw5Fk", 0],
    ["https://open.spotify.com/intl-vi/track/4uLU6hMCjMI75M1A2tKUQC?si=1", "spotify", "4uLU6hMCjMI75M1A2tKUQC", 0],
    ["https://soundcloud.com/artist/song?utm=1", "soundcloud", "https://soundcloud.com/artist/song", 0],
  ])("%s", (url, provider, ref, startSec) => {
    expect(parseRecording(url)).toEqual({ provider, ref, startSec })
  })

  it.each([null, "", "not a link", "https://example.com/watch?v=kJQP7kiw5Fk", "https://youtube.com.evil.test/watch?v=kJQP7kiw5Fk", "javascript:alert(1)", "https://www.youtube.com/watch?v=short", "https://soundcloud.com/artist"])(
    "cannot play %s",
    (url) => expect(parseRecording(url)).toBeNull(),
  )
})

describe("parseTimestamp", () => {
  it.each([["90", 90], ["90s", 90], ["1h2m3s", 3723], ["", 0], ["abc", 0], [null, 0]])("%s", (value, seconds) => {
    expect(parseTimestamp(value)).toBe(seconds)
  })
})

describe("cleanVideoTitle", () => {
  it.each([
    ["Đừng Làm Trái Tim Anh Đau (Official Music Video) | Sơn Tùng M-TP", "Đừng Làm Trái Tim Anh Đau Sơn Tùng M-TP"],
    ["Hoàng Dũng - Nàng Thơ [Official MV]", "Hoàng Dũng Nàng Thơ"],
    ["VŨ. LẠ LÙNG (Original)", "VŨ. LẠ LÙNG (Original)"],
  ])("%s", (title, clean) => expect(cleanVideoTitle(title)).toBe(clean))
})

it("cleanVideoTitle stays quick on a very long title", () => {
  const start = performance.now()
  cleanVideoTitle("(video".repeat(20_000))
  expect(performance.now() - start).toBeLessThan(500)
})

describe("isPlainUrl", () => {
  it("accepts ordinary addresses", () => {
    expect(isPlainUrl("https://docs.google.com/document/d/1")).toBe(true)
    expect(isPlainUrl("http://nhạc.vn/bài-hát")).toBe(true)
  })

  it.each([
    ["a name before the host", "https://docs.google.com@evil.example/login"],
    ["a reversed reading direction", "https://evil.example/\u202Egnp.tsil"],
    ["an invisible character", "https://goog\u200Ble.com/"],
    ["a script", "javascript:alert(1)"],
    ["no address at all", "http://"],
  ])("refuses %s", (_, url) => expect(isPlainUrl(url)).toBe(false))
})

it("linkHost names the place a link opens", () => {
  expect(linkHost("https://www.docs.google.com/x?y=1")).toBe("docs.google.com")
  expect(linkHost("nope")).toBe("")
})

describe("Google Drive", () => {
  const F = "15uNXeRBIhVvZJIhL4yTw4IsStMhUaaxl"
  const OLD = "0B1x2y3z4A5B6C7D8E9F0G1H2I3J4"
  const TEAM = "0ADf1abcdEFGHUk9PVA"
  const ref = (driveId: string, resourceKey: string | null = null) => ({ driveId, resourceKey })
  const folder = (driveId: string, resourceKey: string | null = null): DriveLink => ({ kind: "folder", ...ref(driveId, resourceKey) })
  const file = (driveId: string, resourceKey: string | null = null): DriveLink => ({ kind: "file", ...ref(driveId, resourceKey) })
  /** As many different ids as a test needs. */
  const idOf = (i: number) => F.slice(0, 29) + String(1000 + i)

  it.each<[string, DriveLink]>([
    [`https://docs.google.com/file/d/${F}/edit`, file(F)],
    [`https://drive.google.com/drive/folders/${F}?usp=sharing`, folder(F)],
    [`https://drive.google.com/drive/folders/${F}?usp=drive_link`, folder(F)],
    [`https://drive.google.com/drive/u/0/folders/${F}`, folder(F)],
    [`https://drive.google.com/drive/mobile/folders/${F}?usp=sharing&sort=13&direction=a`, folder(F)],
    [`https://drive.google.com/drive/u/1/mobile/folders/${F}`, folder(F)],
    [`https://drive.google.com/a/school.edu.vn/folders/${F}`, folder(F)],
    [`https://drive.google.com/folderview?id=${F}&usp=sharing`, folder(F)],
    [`https://drive.google.com/embeddedfolderview?id=${F}#grid`, folder(F)],
    [`https://drive.google.com/drive/folders/${OLD}?resourcekey=0-aB_c-9&usp=sharing`, folder(OLD, "0-aB_c-9")],
    [`https://drive.google.com/drive/folders/${TEAM}`, folder(TEAM)],
    [`https://drive.google.com/file/d/${F}/view?usp=drive_link`, file(F)],
    [`https://drive.google.com/file/d/${F}/preview`, file(F)],
    [`https://drive.google.com/file/d/${F}`, file(F)],
    [`https://drive.google.com/file/u/2/d/${F}/view`, file(F)],
    [`https://drive.google.com/a/school.edu.vn/file/d/${F}/view`, file(F)],
    [`https://drive.google.com/file/d/${OLD}/view?usp=sharing&resourcekey=0-xyz`, file(OLD, "0-xyz")],
    [`https://drive.google.com/open?id=${F}`, file(F)],
    [`https://drive.google.com/open?id=${F}&authuser=0`, file(F)],
    [`https://drive.google.com/u/0/open?id=${F}`, file(F)],
    [`https://drive.google.com/uc?export=view&id=${F}`, file(F)],
    [`https://drive.google.com/thumbnail?id=${F}&sz=w800`, file(F)],
    [`http://www.drive.google.com/file/d/${F}/view`, file(F)],
    [`HTTPS://DRIVE.GOOGLE.COM/file/d/${F}/view`, file(F)],
    [`https://drive.google.com//file//d//${F}//view`, file(F)],
  ])("reads %s", (url, link) => {
    expect(parseDriveLink(url)).toEqual(link)
    // What the page opens again leads to the same place.
    expect(parseDriveLink(drivePage(link))).toEqual(link)
  })

  it.each([
    // Documents, tables and slides are no pictures.
    `https://docs.google.com/document/d/${F}/edit?usp=sharing#heading=h.1`,
    `https://docs.google.com/presentation/u/0/d/${F}/edit`,
    `https://docs.google.com/drawings/d/${F}/edit`,
    `https://docs.google.com/forms/d/${F}/viewform`,
    `https://docs.google.com/document/d/e/2PACX-1vT_abcdefghijklmnop/pub`,
    "https://docs.google.com/spreadsheets",
    "",
    " ",
    "drive",
    F,
    "https://drive.google.com",
    "https://drive.google.com/drive/my-drive",
    "https://drive.google.com/drive/shared-with-me",
    "https://drive.google.com/drive/folders/",
    "https://drive.google.com/drive/folders",
    "https://drive.google.com/drive/folders/short",
    `https://drive.google.com/drive/folders/${"a".repeat(101)}`,
    "https://drive.google.com/open",
    "https://drive.google.com/open?id=",
    `https://drive.google.com/settings?id=${F}`,
    // Addresses that only look like Google's.
    `https://drive.google.com.evil.test/file/d/${F}/view`,
    `https://evil.test/drive.google.com/file/d/${F}/view`,
    `https://drive.google.com@evil.test/file/d/${F}`,
    `https://evil.test@drive.google.com/file/d/${F}`,
    `https://drive.google.com:8443/file/d/${F}/view`,
    `https://xdrive.google.com/file/d/${F}`,
    `https://sites.google.com/file/d/${F}`,
    `https://drive.google.co/file/d/${F}`,
    `https://dr\u0456ve.google.com/file/d/${F}/view`,
    `https://drive.google.com/file/d/${F}\u200b/view`,
    `https://drive.google.com/\u202efile/d/${F}`,
    "javascript:alert(1)",
    `javascript://drive.google.com/file/d/${F}/%0aalert(1)`,
    `data:text/html,https://drive.google.com/file/d/${F}`,
    `ftp://drive.google.com/file/d/${F}`,
    `//drive.google.com/file/d/${F}`,
    // Ids that would mean something else in an address or in Google's search text.
    `https://drive.google.com/drive/folders/${F}'%20or%20name%20contains%20'a`,
    `https://drive.google.com/drive/folders/${F}%2F..%2F..`,
    `https://drive.google.com/open?id=${F}'+or+'1'='1`,
    `https://drive.google.com/open?id=../../${F}`,
    `https://drive.google.com/file/d/${F}=w100/view`,
    "https://photos.app.goo.gl/abcdefghijklmnopq",
    "https://photos.google.com/share/AF1QipAbcdefghijklmnop",
    `https://drive.usercontent.google.com/download?id=${F}`,
  ])("refuses %j", (url) => expect(parseDriveLink(url)).toBeNull())

  it("drops a resource key with other characters", () => {
    expect(parseDriveLink(`https://drive.google.com/file/d/${F}/view?resourcekey=a%26id%3Db`)).toEqual(file(F))
  })

  it("knows albums in Google Photos", () => {
    expect(isGooglePhotos("https://photos.app.goo.gl/abc")).toBe(true)
    expect(isGooglePhotos("https://photos.google.com/share/x")).toBe(true)
    expect(isGooglePhotos("https://photos.google.com.evil.test/x")).toBe(false)
    expect(isGooglePhotos("nope")).toBe(false)
  })

  it.each([
    [`https://drive.google.com/open?id=${F}&usp=drive_fs`, true],
    [`https://drive.google.com/u/0/open?id=${F}`, true],
    [`https://drive.google.com/file/d/${F}/view`, false],
    [`https://drive.google.com/uc?id=${F}`, false],
    ["https://drive.google.com/open", false],
    [`https://evil.test/open?id=${F}`, false],
    ["x", false],
  ])("%s: could it be a folder too? %s", (url, isOpen) => expect(isOpenLink(url)).toBe(isOpen))

  it("finds many files that were copied at once", () => {
    const ids = Array.from({ length: 200 }, (_, i) => idOf(i))
    const text = ids.map((id) => `https://drive.google.com/file/d/${id}/view?usp=drive_link`).join(", ")
    expect(linksIn(text).map((link) => parseDriveLink(link)?.driveId)).toEqual(ids)
  })

  it("finds the links inside a chat message", () => {
    expect(
      linksIn(
        `Ảnh đêm diễn (https://drive.google.com/drive/folders/${F}). Poster: drive.google.com/file/d/${F}/view\nhttps://youtu.be/kJQP7kiw5Fk`,
      ),
    ).toEqual([
      `https://drive.google.com/drive/folders/${F}`,
      `https://drive.google.com/file/d/${F}/view`,
      "https://youtu.be/kJQP7kiw5Fk",
    ])
    expect(linksIn(`<https://drive.google.com/open?id=${F}>;https://drive.google.com/open?id=${F}`)).toEqual([
      `https://drive.google.com/open?id=${F}`,
    ])
    expect(linksIn("chưa có link")).toEqual([])
    expect(linksIn(`https://evil.test/drive.google.com/file/d/${F}`).map(parseDriveLink)).toEqual([null])
  })

  it("stays quick on a very long text", () => {
    const start = performance.now()
    linksIn("https://".repeat(100_000))
    linksIn("drive.google.com/".repeat(50_000))
    linksIn("a".repeat(1_000_000))
    expect(performance.now() - start).toBeLessThan(1000)
  })

  it("takes the same id with a new key as news", () => {
    expect(isKnownDrive(ref(OLD, "0-a"), [ref(OLD)])).toBe(false)
    expect(isKnownDrive(ref(OLD), [ref(OLD, "0-a")])).toBe(true)
    expect(isKnownDrive(ref(OLD, "0-a"), [ref(OLD, "0-a")])).toBe(true)
    expect(isKnownDrive(ref(OLD, "0-b"), [ref(OLD, "0-a")])).toBe(false)
    expect(withDriveFiles([ref(F), ref(OLD)], [ref(OLD, "0-a"), ref(TEAM), ref(F)])).toEqual([
      ref(F),
      ref(OLD, "0-a"),
      ref(TEAM),
    ])
    expect(withDriveFiles([ref(OLD, "0-a")], [ref(OLD)])).toEqual([ref(OLD, "0-a")])
  })

  it("makes one album of each folder and one of all single files", () => {
    const [a, b, x] = [file(F), file(OLD, "0-k"), folder(TEAM)]
    expect(albumsIn([])).toEqual([])
    expect(albumsIn([a, x, b, a, x])).toEqual([
      { folder: null, files: [ref(F), ref(OLD, "0-k")] },
      { folder: ref(TEAM), files: [] },
    ])
    expect(albumsIn([x, a])).toEqual([
      { folder: ref(TEAM), files: [] },
      { folder: null, files: [ref(F)] },
    ])
    expect(albumsIn([folder(OLD), folder(OLD, "0-z"), folder(OLD)])).toEqual([{ folder: ref(OLD, "0-z"), files: [] }])
  })

  it("stays quick with as many links as a paste may have, and small enough for one request", () => {
    const links = Array.from({ length: 500 }, (_, i) => file(idOf(i)))
    const start = performance.now()
    expect(albumsIn(links)[0].files).toHaveLength(500)
    expect(performance.now() - start).toBeLessThan(500)
    expect(JSON.stringify({ links: links.map(drivePage), names: ["x".repeat(80)] }).length).toBeLessThan(60_000)
  })

  it("builds Google's addresses", () => {
    expect(driveFrame(ref(F))).toBe(`https://drive.google.com/embeddedfolderview?id=${F}#grid`)
    expect(driveFrame(ref(OLD, "0-k"))).toBe(`https://drive.google.com/embeddedfolderview?id=${OLD}&resourcekey=0-k#grid`)
    expect(drivePicture(F, 400)).toBe(`https://lh3.googleusercontent.com/d/${F}=w400`)
    expect(originalOf(ref(F))).toBe(`https://drive.google.com/uc?export=download&id=${F}`)
    expect(originalOf(ref(OLD, "0-k"))).toBe(`https://drive.google.com/uc?export=download&id=${OLD}&resourcekey=0-k`)
  })
})
