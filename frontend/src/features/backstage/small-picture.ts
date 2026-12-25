import { BACKSTAGE } from "@/contracts/constants"

/**
 * One way for the finder and for a file of the phone's camera. Drawing the picture anew leaves out everything a file
 * carries besides it: the place, the time, the name of the phone.
 */
export interface Files {
  picture: Blob
  small: Blob
}

/** Never larger than it was. A panorama is bounded by its long side. */
export const scaleTo = (
  width: number,
  height: number,
  short: number,
  long: number
) =>
  Math.min(1, short / Math.min(width, height), long / Math.max(width, height))

function draw(
  from: CanvasImageSource,
  width: number,
  height: number,
  scale: number
) {
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext("2d", { alpha: false })
  if (!context) throw new Error("No picture")
  context.imageSmoothingQuality = "high"
  context.drawImage(from, 0, 0, canvas.width, canvas.height)
  return canvas
}

const jpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No picture"))),
      "image/jpeg",
      quality
    )
  )

/** A dark hall is full of noise, and noise is large: less quality first, then fewer pixels, until the server takes it. */
async function fit(
  canvas: HTMLCanvasElement,
  most: number,
  qualities: number[]
): Promise<Blob> {
  for (let now = canvas; ; now = draw(now, now.width, now.height, 0.75))
    for (const quality of qualities) {
      const blob = await jpeg(now, quality)
      if (blob.size <= most) return blob
    }
}

async function filesOf(canvas: HTMLCanvasElement): Promise<Files> {
  const { width, height } = canvas
  const { smallShortSide, smallLongSide, pictureBytes, smallBytes } = BACKSTAGE
  const little = draw(
    canvas,
    width,
    height,
    scaleTo(width, height, smallShortSide, smallLongSide)
  )
  const [picture, small] = await Promise.all([
    fit(canvas, pictureBytes, [0.8, 0.6, 0.45]),
    fit(little, smallBytes, [0.7, 0.5]),
  ])
  return { picture, small }
}

/** Rejects for a file that is no picture. The drawing is there at once, for the screen; the two files follow. */
export async function smallPicture(source: HTMLVideoElement | Blob) {
  const isVideo = source instanceof HTMLVideoElement
  // It also turns the picture upright.
  const image = isVideo ? source : await createImageBitmap(source)
  const [width, height] = isVideo
    ? [source.videoWidth, source.videoHeight]
    : [(image as ImageBitmap).width, (image as ImageBitmap).height]
  if (!width || !height) throw new Error("No picture")
  const canvas = draw(
    image,
    width,
    height,
    scaleTo(width, height, BACKSTAGE.shortSide, BACKSTAGE.longSide)
  )
  if (!isVideo) (image as ImageBitmap).close()
  const files = filesOf(canvas)
  // Whoever waits for them hears of it; nobody may be waiting yet.
  files.catch(() => undefined)
  return { canvas, files }
}

/** The address of a picture that is only here. No `blob:`: the policy of the page refuses it. */
export const addressOf = (bytes: ArrayBuffer) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(new Blob([bytes], { type: "image/jpeg" }))
  })
