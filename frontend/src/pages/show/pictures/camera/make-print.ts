import { BACKSTAGE } from "@/contracts/constants"
import { smallPicture } from "@/features/backstage/small-picture"
import type { Print, Taken } from "@/pages/show/pictures/camera/taking"

const printOf = (pictures: Taken[], face: HTMLCanvasElement): Print => ({
  pictures,
  face,
  note: "",
  isKept: false,
  isChosen: false,
  unusable: 0,
  hasTooMany: false,
})

/** Of one that is not the first any more, or not yet. */
export const faceOf = async ({ files }: Taken) =>
  (await smallPicture((await files).picture)).canvas

export async function printOfVideo(video: HTMLVideoElement): Promise<Print> {
  const takenAt = Date.now()
  const { canvas, files } = await smallPicture(video)
  return printOf([{ id: crypto.randomUUID(), takenAt, files }], canvas)
}

/** One after the other: thirty large pictures at once are too much for a phone. */
export async function printOfFiles(
  files: File[]
): Promise<Print | { unusable: number }> {
  const pictures: Taken[] = []
  let face: HTMLCanvasElement | null = null
  let unusable = 0
  for (const file of files.slice(0, BACKSTAGE.perDay))
    try {
      const small = await smallPicture(file)
      const made = await small.files
      pictures.push({
        id: crypto.randomUUID(),
        takenAt: file.lastModified,
        files: Promise.resolve(made),
      })
      face ??= small.canvas
    } catch {
      unusable++
    }
  if (!face) return { unusable }
  return {
    ...printOf(pictures, face),
    isChosen: true,
    unusable,
    hasTooMany: files.length > BACKSTAGE.perDay,
  }
}
