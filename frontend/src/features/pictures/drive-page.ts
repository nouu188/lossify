import {
  drivePage,
  isOpenLink,
  parseDriveLink,
  type DriveLink,
} from "@/contracts/links"
import type { Picture } from "@/pages/show/pictures/use-album-pictures"

/** Its page in Google Drive. */
export const pageOf = ({ driveId, resourceKey }: Picture) =>
  drivePage({ kind: "file", driveId, resourceKey })

export const openInDrive = (picture: Picture) =>
  void window.open(pageOf(picture), "_blank", "noopener,noreferrer")

/**
 * The file in Google Drive that the sheet music of a song is, for the dock. null: it opens on its own site. So does
 * "open?id=…", which does not say whether it leads to a file, a folder or a document.
 */
export function sheetFileOf(
  chartUrl: string | null | undefined
): DriveLink | null {
  if (!chartUrl || isOpenLink(chartUrl)) return null
  const link = parseDriveLink(chartUrl)
  return link?.kind === "file" ? link : null
}
