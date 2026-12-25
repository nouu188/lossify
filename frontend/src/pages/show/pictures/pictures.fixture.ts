import type {
  DriveFileDto,
  FolderViewDto,
  PictureAlbumDto,
  PictureSortDto,
  SortedPictureDto,
} from "@/contracts/api"
import type { SortChoice } from "@/contracts/constants"

/** Ids as long as those of Google Drive. */
export const picture = (n: number | string) => `picture-in-drive-${n}`
export const folder = (n: number | string) => `folder-in-drive-${n}`

export const files = (...names: (number | string)[]) =>
  names.map((n) => ({ driveId: picture(n), resourceKey: null }))
export const upTo = (count: number) =>
  Array.from({ length: count }, (_, i) => i + 1)

export const fileLink = (n: number | string) =>
  `https://drive.google.com/file/d/${picture(n)}/view`
export const folderLink = (n: number | string) =>
  `https://drive.google.com/drive/folders/${folder(n)}`

export const anAlbum = (
  album: Partial<PictureAlbumDto> = {}
): PictureAlbumDto => ({
  id: "poster",
  name: "Poster",
  folder: null,
  files: album.folder ? [] : files(1, 2, 3, 4),
  createdAt: "2026-12-20T05:00:00.000Z",
  ...album,
})
export const aFolder = (
  n: number | string,
  album: Partial<PictureAlbumDto> = {}
) =>
  anAlbum({
    id: `f${n}`,
    name: "",
    folder: { driveId: folder(n), resourceKey: null },
    files: [],
    ...album,
  })

/** What the server says is in a folder. */
export const inFolder = (
  name: string,
  some: (Pick<DriveFileDto, "name" | "type"> | number)[],
  more: Partial<Extract<FolderViewDto, { show: "pictures" }>> = {}
): FolderViewDto => ({
  show: "pictures",
  name,
  files: some.map((one, i) => ({
    driveId: picture(i + 1),
    resourceKey: null,
    ...(typeof one === "number"
      ? { name: `IMG_${2400 + one}.JPG`, type: "image" as const }
      : one),
  })),
  folders: [],
  more: false,
  ...more,
})

/** The pictures of the album "poster" are sorted together. */
export const aSort = (sort: Partial<PictureSortDto> = {}): PictureSortDto => ({
  state: "open",
  found: 0,
  pictures: 100,
  seen: 0,
  chosen: 0,
  best: 0,
  helping: 0,
  yours: null,
  waiting: 0,
  failed: 0,
  leftOut: {
    videos: 0,
    raw: 0,
    doubles: 0,
    unreadable: 0,
    closedFolders: 0,
    more: null,
  },
  trouble: null,
  forClub: true,
  hint: "",
  albumIds: ["poster"],
  ...sort,
})
export const sorted = (
  answer: SortChoice,
  ...names: (number | string)[]
): SortedPictureDto[] => files(...names).map((file) => ({ ...file, answer }))
