import type { PictureAlbumDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import {
  albumsIn,
  isGooglePhotos,
  isKnownDrive,
  isOpenLink,
  linksIn,
  parseDriveLink,
  type DriveAlbum,
  type DriveLink,
} from "@/contracts/links"

/** From here on a name for each album would be a long form. "Rename" can do it later. */
const NAMES_UP_TO = 5

export interface NameField {
  /** Stays the same while somebody goes on pasting: the folder, or "files". */
  key: string
  /** Its place among the new albums, from 1. */
  at: number
  /** null: a folder. */
  pictures: number | null
}

export interface Paste {
  /** What there is to add. */
  links: DriveLink[]
  /** One for each folder, and one for all single pictures, also when they go into an album that is there. */
  albums: DriveAlbum[]
  folders: number
  pictures: number
  /** Nothing in the link says whether it is a folder. */
  unclear: number
  /** Addresses of neither a picture nor a folder in Google Drive. Google Photos has a sentence of its own. */
  leftOut: string[]
  hasGooglePhotos: boolean
  /** Something was typed, and there is no link in it. */
  hasNoLink: boolean
  /** They are there already. */
  picturesKnown: number
  foldersKnown: number
  tooMany: "pictures" | "albums" | null
  /** The new albums that Google cannot name. */
  names: NameField[]
}

export const keyOfAlbum = ({ folder }: DriveAlbum): string =>
  folder?.driveId ?? "files"

/** What a pasted text holds, beside what the show has already. */
export function readPaste(
  text: string,
  {
    albums: before,
    into,
    listsFolders,
  }: {
    albums: readonly PictureAlbumDto[]
    /** The album that single pictures go into. */
    into: PictureAlbumDto | null
    listsFolders: boolean
  }
): Paste {
  const found = linksIn(text)
  const good = found.flatMap((url) => {
    const link = parseDriveLink(url)
    return link ? [{ ...link, isUnclear: isOpenLink(url) }] : []
  })
  const knownFolders = before.flatMap(({ folder }) => folder ?? [])
  const isKnown = (link: DriveLink) =>
    isKnownDrive(
      link,
      link.kind === "folder" ? knownFolders : (into?.files ?? [])
    )
  const fresh = good.filter((link) => !isKnown(link))
  const albums = albumsIn(fresh)
  const known = albumsIn(good.filter(isKnown))
  const countIn = (some: DriveAlbum[]) => ({
    folders: some.filter(({ folder }) => folder !== null).length,
    pictures: some.reduce((sum, { files }) => sum + files.length, 0),
  })
  const { folders, pictures } = countIn(albums)

  const isNew = ({ folder }: DriveAlbum) => folder !== null || into === null
  const newAlbums = albums.filter(isNew).length
  const names = albums.filter(isNew).flatMap((album, i) =>
    album.folder && listsFolders
      ? []
      : [
          {
            key: keyOfAlbum(album),
            at: i + 1,
            pictures: album.folder ? null : album.files.length,
          },
        ]
  )
  return {
    links: fresh.map(({ kind, driveId, resourceKey }) => ({
      kind,
      driveId,
      resourceKey,
    })),
    albums,
    folders,
    pictures,
    unclear: fresh.filter(({ isUnclear }) => isUnclear).length,
    leftOut: found.filter(
      (url) => !parseDriveLink(url) && !isGooglePhotos(url)
    ),
    hasGooglePhotos: found.some(isGooglePhotos),
    hasNoLink: found.length === 0 && text.trim() !== "",
    picturesKnown: countIn(known).pictures,
    foldersKnown: countIn(known).folders,
    tooMany:
      fresh.length > LIMITS.picturesPerAlbum ||
      pictures + (into?.files.length ?? 0) > LIMITS.picturesPerAlbum
        ? "pictures"
        : before.length + newAlbums > LIMITS.albumsPerShow
          ? "albums"
          : null,
    names: names.length > NAMES_UP_TO ? [] : names,
  }
}
