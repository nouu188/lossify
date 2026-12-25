import { drivePicture } from "@/contracts/links"

/** One size for the dock, full screen and sharing: whoever goes on from one to the next loads nothing again. */
export const SHARP_PX = 1600
/** For the squares of an album. */
export const SMALL_PX = 400

const ENDINGS: Record<string, string> = {
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
}

/** "Chào tân sinh viên 2027", 14 → "chao-tan-sinh-vien-2027-14" */
export const pictureName = (show: string, at: number): string =>
  [
    ...show
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean),
    at,
  ].join("-")

/** "IMG_2381.jpg" → "IMG_2381": how people speak of a file. In "Ảnh 15.12" it is a day. */
export const withoutEnding = (file: string): string =>
  file.replace(/(?<=.)\.(?=\d*[a-z])[a-z0-9]{2,5}$/i, "")

/**
 * The picture as a file. It comes out of the browser's memory: the page has just shown it, asked for in the same way,
 * without the Google account of the reader (`crossOrigin` of the <img>).
 */
export async function pictureFile(driveId: string, name: string) {
  const response = await fetch(drivePicture(driveId, SHARP_PX), {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "force-cache",
  })
  if (!response.ok) throw new Error(`Picture: ${response.status}`)
  const picture = await response.blob()
  return new File([picture], `${name}.${ENDINGS[picture.type] ?? "jpg"}`, {
    type: picture.type,
  })
}

/** Phones and tablets that take a picture to a chat app. */
export function canShareFiles(): boolean {
  if (!window.matchMedia("(pointer: coarse)").matches) return false
  const any = new File([""], "picture.jpg", { type: "image/jpeg" })
  return navigator.canShare?.({ files: [any] }) === true
}

export function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = url
  link.download = file.name
  link.click()
  // The browser has begun by then.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
