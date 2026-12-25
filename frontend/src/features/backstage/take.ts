import { isFromProxy } from "@/app/api/server-watch"
import type { BackstagePicture } from "@/features/backstage/use-backstage"
import { canShareFiles, download } from "@/features/pictures/picture-file"
import { zonedParts } from "@/contracts/logic"

/** "hau-truong-2026-12-26-18-42.jpg": the same in both languages, and in order in a folder. */
export function nameOfFile(takenAt: number, timeZone: string, nth = 1) {
  const { ymd, hm } = zonedParts(new Date(takenAt), timeZone)
  return `hau-truong-${ymd}-${hm.replace(":", "-")}${nth > 1 ? `-${nth}` : ""}.jpg`
}

export const asFile = (bytes: BlobPart, name: string) =>
  new File([bytes], name, { type: "image/jpeg" })

/** Rejects when it is not here and cannot be loaded. */
export async function fileOf(one: BackstagePicture, timeZone: string) {
  const name = nameOfFile(Date.parse(one.takenAt), timeZone)
  if (one.bytes) return asFile(one.bytes, name)
  const response = await fetch(one.sharp ?? one.small, {
    credentials: "same-origin",
  })
  if (!response.ok || isFromProxy(response))
    throw new Error(`Picture: ${response.status}`)
  return asFile(await response.blob(), name)
}

/** A phone hands them to another app, a computer saves them. */
export async function takeFiles(files: File[]) {
  if (!canShareFiles()) return files.forEach(download)
  try {
    await navigator.share({ files })
  } catch (error) {
    // Closing the phone's window is an answer too.
    if ((error as Error).name !== "AbortError") throw error
  }
}
