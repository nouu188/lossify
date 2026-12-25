import { afterEach, describe, expect, it, vi } from "vitest"

import {
  canShareFiles,
  pictureFile,
  pictureName,
  withoutEnding,
} from "@/features/pictures/picture-file"

afterEach(() => vi.unstubAllGlobals())

it("names a file after the show, without marks and spaces", () => {
  expect(pictureName("Chào tân sinh viên 2027", 14)).toBe(
    "chao-tan-sinh-vien-2027-14"
  )
  expect(pictureName("Đêm nhạc: Acoustic!", 1)).toBe("dem-nhac-acoustic-1")
  expect(pictureName("✨", 3)).toBe("3")
})

it("leaves out only the ending of a file name", () => {
  expect(withoutEnding("IMG_2381.jpg")).toBe("IMG_2381")
  expect(withoutEnding("Poster v2.final.PNG")).toBe("Poster v2.final")
  expect(withoutEnding("clip.mp4")).toBe("clip")
  expect(withoutEnding("Ảnh 15.12")).toBe("Ảnh 15.12")
  expect(withoutEnding(".jpg")).toBe(".jpg")
  expect(withoutEnding("Poster")).toBe("Poster")
})

describe("pictureFile", () => {
  it("asks without the reader's Google account and keeps the kind of picture", async () => {
    const asked = vi.fn(
      async () =>
        new Response("x", { headers: { "content-type": "image/png" } })
    )
    vi.stubGlobal("fetch", asked)
    const file = await pictureFile("a-picture-in-drive", "tinh-ca-2")
    expect(file.name).toBe("tinh-ca-2.png")
    expect(asked).toHaveBeenCalledWith(
      "https://lh3.googleusercontent.com/d/a-picture-in-drive=w1600",
      expect.objectContaining({
        credentials: "omit",
        referrerPolicy: "no-referrer",
      })
    )
  })

  it("does not hand on an answer that is no picture", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }))
    await expect(pictureFile("a-picture-in-drive", "x")).rejects.toThrow("404")
  })
})

it("shares files only on a phone that can", () => {
  const coarse = (matches: boolean) =>
    vi.stubGlobal("matchMedia", () => ({ matches }))
  coarse(true)
  vi.stubGlobal("navigator", { canShare: () => true })
  expect(canShareFiles()).toBe(true)
  coarse(false)
  expect(canShareFiles()).toBe(false)
  coarse(true)
  vi.stubGlobal("navigator", {})
  expect(canShareFiles()).toBe(false)
})
