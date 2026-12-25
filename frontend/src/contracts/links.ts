/**
 * Lossify link helpers (v1): what a pasted recording link plays, and where a link to Google Drive leads.
 * Pure string work, no I/O, no imports.
 *
 * CANONICAL COPY: <repo>/contracts/links.ts  → synced to backend/src/contracts and frontend/src/contracts.
 */

export type RecordingProvider = "youtube" | "soundcloud" | "spotify"

export interface Recording {
  provider: RecordingProvider
  /** YouTube video id, Spotify track id, or the SoundCloud page address. */
  ref: string
  /** Start time carried by the link (?t=90), in seconds. */
  startSec: number
}

const YOUTUBE_ID = /^[\w-]{11}$/
const YOUTUBE_HOSTS = new Set(["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"])

function parseUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:" ? url : null
  } catch {
    return null
  }
}

/** Characters that draw nothing or change the reading direction: they can make a false address look right. */
const HIDDEN = /[\p{Cc}\p{Cf}]/u

/** false for addresses built to mislead, such as https://docs.google.com@evil.example/ */
export function isPlainUrl(value: string): boolean {
  const url = parseUrl(value)
  return url !== null && url.username === "" && url.password === "" && !HIDDEN.test(value)
}

/** "https://www.docs.google.com/x" → "docs.google.com": shown next to links that other people added. */
export function linkHost(value: string): string {
  const url = parseUrl(value)
  return url ? hostOf(url) : ""
}

const hostOf = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, "")

/** "90", "90s", "1m30s", "1h2m3s" → seconds. */
export function parseTimestamp(value: string | null): number {
  if (!value) return 0
  if (/^\d+$/.test(value)) return Number(value)
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value)
  if (!m) return 0
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
}

/** What a pasted link plays, or null when the app cannot play it (it still opens in a new tab). */
export function parseRecording(value: string | null | undefined): Recording | null {
  const url = value ? parseUrl(value) : null
  if (!url) return null
  const host = hostOf(url)
  const path = url.pathname.split("/").filter(Boolean)

  if (host === "youtu.be" || YOUTUBE_HOSTS.has(host)) {
    const id =
      host === "youtu.be"
        ? path[0]
        : ["shorts", "embed", "live", "v"].includes(path[0])
          ? path[1]
          : url.searchParams.get("v")
    if (!id || !YOUTUBE_ID.test(id)) return null
    return { provider: "youtube", ref: id, startSec: parseTimestamp(url.searchParams.get("t") ?? url.searchParams.get("start")) }
  }
  if (host === "open.spotify.com") {
    const i = path.indexOf("track")
    const id = i === -1 ? undefined : path[i + 1]
    return id && /^[A-Za-z0-9]{22}$/.test(id) ? { provider: "spotify", ref: id, startSec: 0 } : null
  }
  if (host === "soundcloud.com" || host === "m.soundcloud.com") {
    return path.length >= 2 ? { provider: "soundcloud", ref: `https://soundcloud.com/${path.join("/")}`, startSec: 0 } : null
  }
  return host === "on.soundcloud.com" && path.length === 1
    ? { provider: "soundcloud", ref: `https://on.soundcloud.com/${path[0]}`, startSec: 0 }
    : null
}

const VIDEO_WORD = /official|video|audio|lyric|karaoke|mv|m\/v|live|visuali[sz]er|4k|hd|remaster/i

/** "Đừng Làm Trái Tim Anh Đau (Official Music Video) | Sơn Tùng M-TP" → "Đừng Làm Trái Tim Anh Đau Sơn Tùng M-TP". */
export function cleanVideoTitle(title: string): string {
  return title
    .replace(/[([【][^()[\]【】]*[)\]】]/g, (bracket) => (VIDEO_WORD.test(bracket) ? " " : bracket))
    .replace(/\b(official\s+)?(music\s+|lyrics?\s+)?(video|audio|mv|m\/v|visuali[sz]er)\b/gi, " ")
    .replace(/\bofficial\b/gi, " ")
    .replace(/[|｜_–—]+|\s-\s/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/* Google Drive */

/** Where a file or folder in Google Drive is. */
export interface DriveRef {
  driveId: string
  /** Some older files and folders open only with it. Google puts it into the link. */
  resourceKey: string | null
}
export interface DriveLink extends DriveRef {
  kind: "folder" | "file"
}

/** Only these characters: an id goes into addresses and into Google's search text without being escaped. */
export const DRIVE_ID = /^[\w-]{15,100}$/
const RESOURCE_KEY = /^[\w-]{1,100}$/

/** The folder or file a link to Google Drive points at. Null for anything else: other sites, documents, "My Drive". */
export function parseDriveLink(value: string): DriveLink | null {
  const url = isPlainUrl(value) ? parseUrl(value) : null
  if (!url || url.port !== "") return null
  const host = hostOf(url)
  if (host !== "drive.google.com" && host !== "docs.google.com") return null

  const path = url.pathname.split("/").filter(Boolean)
  const after = (word: string) => path[path.indexOf(word) + 1]
  const key = url.searchParams.get("resourcekey")
  const link = (kind: DriveLink["kind"], id: string | null | undefined): DriveLink | null =>
    id && DRIVE_ID.test(id) ? { kind, driveId: id, resourceKey: key && RESOURCE_KEY.test(key) ? key : null } : null

  // Before the id come "u/0" with several accounts, or "a/<school>" with an account of a school.
  if (path.includes("folders")) return link("folder", after("folders"))
  if (path.includes("d")) return path.includes("file") ? link("file", after("d")) : null
  const page = path.at(-1) ?? ""
  if (page === "folderview" || page === "embeddedfolderview") return link("folder", url.searchParams.get("id"))
  // "open" does not say what it opens. Taken as a file; the sheet says so (isOpenLink).
  return ["open", "uc", "thumbnail"].includes(page) ? link("file", url.searchParams.get("id")) : null
}

/** "open?id=…" can be a file or a folder, and nothing in it says which. Drive on a computer copies such links. */
export const isOpenLink = (value: string): boolean =>
  parseDriveLink(value) !== null && /\/open\/?$/.test(parseUrl(value)!.pathname)

/** Already there. A link with a key that is not known yet is news: Google opens some older files and folders only with it. */
export const isKnownDrive = (ref: DriveRef, known: readonly DriveRef[]): boolean =>
  known.some((one) => one.driveId === ref.driveId && (ref.resourceKey === null || ref.resourceKey === one.resourceKey))

const refOf = ({ driveId, resourceKey }: DriveRef): DriveRef => ({ driveId, resourceKey })

/** The files with `more` behind them. What is there keeps its place and takes over a new key. */
export const withDriveFiles = (files: readonly DriveRef[], more: readonly DriveRef[]): DriveRef[] =>
  more.reduce<DriveRef[]>((all, ref) => {
    const at = all.findIndex((one) => one.driveId === ref.driveId)
    if (at === -1) return [...all, refOf(ref)]
    return isKnownDrive(ref, all) ? all : all.with(at, refOf(ref))
  }, files.map(refOf))

export interface DriveAlbum {
  /** null: single files. */
  folder: DriveRef | null
  files: DriveRef[]
}

/** The albums in one paste, in the order of their first link: each folder is one, all single files together are one. */
export function albumsIn(links: readonly DriveLink[]): DriveAlbum[] {
  const albums: DriveAlbum[] = []
  for (const link of links) {
    const isFile = link.kind === "file"
    const at = albums.findIndex(({ folder }) => (isFile ? folder === null : folder?.driveId === link.driveId))
    const old = albums[at]
    const album = isFile
      ? { folder: null, files: withDriveFiles(old?.files ?? [], [link]) }
      : { folder: refOf(link), files: [] }
    if (!old) albums.push(album)
    // The same folder twice: the link that has a key wins.
    else if (isFile || link.resourceKey) albums[at] = album
  }
  return albums
}

/** An album in Google Photos. Google lets no other site show it. */
export function isGooglePhotos(value: string): boolean {
  const url = parseUrl(value)
  return url !== null && ["photos.app.goo.gl", "photos.google.com"].includes(hostOf(url))
}

/** Every address in a pasted text. Drive copies the links of several files as one text with commas between them. */
export function linksIn(text: string): string[] {
  const found = text.match(/(?:https?:\/\/|(?<![\w./@-])(?:drive|docs)\.google\.com\/)[^\s,;<>"']+/gi) ?? []
  const links = found
    .map((link) => link.replace(/[).\]}!?]+$/, ""))
    .map((link) => (/^https?:/i.test(link) ? link : `https://${link}`))
  return [...new Set(links)]
}

const withKey = (url: string, { resourceKey }: Pick<DriveRef, "resourceKey">) =>
  resourceKey ? `${url}${url.includes("?") ? "&" : "?"}resourcekey=${resourceKey}` : url

/** The page of a file or folder at Google. parseDriveLink reads it back, so it also puts a removed link back. */
export const drivePage = (link: DriveLink): string =>
  withKey(
    link.kind === "folder"
      ? `https://drive.google.com/drive/folders/${link.driveId}`
      : `https://drive.google.com/file/d/${link.driveId}/view`,
    link,
  )

/** Google's own view of a folder, for a frame. */
export const driveFrame = (link: DriveRef): string =>
  `${withKey(`https://drive.google.com/embeddedfolderview?id=${link.driveId}`, link)}#grid`

/** The picture of a file, `width` pixels wide at most. Also the first page of a PDF, and a picture from a video. */
export const drivePicture = (driveId: string, width: number): string =>
  `https://lh3.googleusercontent.com/d/${driveId}=w${width}`

/** The file itself, as a download from Google. For a frame that nobody sees (frontend/src/lib/originals.ts), never for a link. */
export const originalOf = (link: DriveRef): string =>
  withKey(`https://drive.google.com/uc?export=download&id=${link.driveId}`, link)
