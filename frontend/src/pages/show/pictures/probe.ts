import { drivePicture } from "@/contracts/links"
import { SMALL_PX } from "@/features/pictures/picture-file"

/** Enough to tell a closed album from one lost picture. */
const LOOKS_AT = 3

const loads = (driveId: string) =>
  new Promise<void>((resolve, reject) => {
    const picture = new Image()
    // As on the page: without the Google account of the reader (picture-frame.tsx).
    picture.crossOrigin = "anonymous"
    picture.referrerPolicy = "no-referrer"
    picture.onload = () => resolve()
    picture.onerror = reject
    picture.src = drivePicture(driveId, SMALL_PX)
  })

/** Whether everybody can see these pictures, as far as the first few tell. */
export const canBeSeen = (driveIds: readonly string[]): Promise<boolean> =>
  Promise.any(driveIds.slice(0, LOOKS_AT).map(loads)).then(
    () => true,
    () => false
  )
