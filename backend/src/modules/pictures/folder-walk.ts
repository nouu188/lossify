import { z } from 'zod';
import type { DriveRef } from '../../contracts/api';
import { DRIVE_ID } from '../../contracts/links';
import { OutboundError } from '../music/outbound.client';
import { driveName, FOLDER, troubleOf } from './drive-api';
import type { DriveApi, Trouble } from './drive-api';
import type { ListedPicture } from './sort-order';

/** A thousand files with their dates take longer than the names for the tab, and nobody waits for this answer. */
const CALL_MS = 15_000;
/** The most that Google gives in one answer. */
const PER_CALL = 1000;
/** One folder for each photographer and each part of the evening. Stops somebody who adds a whole archive. */
export const FOLDERS_MAX = 60;
/** With RAW files, copies and videos. How many pictures people see is decided afterwards (SORT.pictures). */
export const FILES_MAX = 30_000;
/** Google may answer with fewer files than asked for although there are more, even with none. */
const CALLS_MAX = 300;

const SHORTCUT = 'application/vnd.google-apps.shortcut';
/** Never where a picture was taken. */
const FIELDS =
  'nextPageToken,files(id,name,mimeType,resourceKey,md5Checksum,hasThumbnail,imageMediaMetadata(time,cameraModel),shortcutDetails(targetId,targetMimeType,targetResourceKey))';
const listSchema = z.object({
  nextPageToken: z.string().optional(),
  files: z
    .array(
      z.object({
        id: z.string(),
        name: driveName,
        mimeType: z.string(),
        resourceKey: z.string().optional(),
        md5Checksum: z.string().optional(),
        hasThumbnail: z.boolean().optional(),
        imageMediaMetadata: z
          .object({
            time: z.string().optional(),
            cameraModel: z.string().optional(),
          })
          .optional(),
        shortcutDetails: z
          .object({
            targetId: z.string(),
            targetMimeType: z.string(),
            targetResourceKey: z.string().optional(),
          })
          .optional(),
      }),
    )
    .default([]),
});
type Listed = z.infer<typeof listSchema>['files'][number];

/** An album that is a folder. */
export interface AlbumFolder extends DriveRef {
  albumId: string;
}
interface OneFolder {
  folder: DriveRef;
  albumId: string;
  isAlbum: boolean;
  /** It is a folder, and it is shared. */
  isOpen: boolean;
  /** Where its next page begins. */
  next?: string;
  files: ListedPicture[];
  videos: number;
  listed: number;
  /** Read from the start for the second time. */
  isAgain: boolean;
}

/**
 * Finds every picture in some folders and in the folders inside them, one call after the other. It can stop at any time and
 * goes on where it was, so a slow Google costs time and nothing else. What it knows goes with it: Google's terms do not
 * allow a copy of names and dates.
 */
export class FolderWalk {
  /** Of the folders that were read to their end, in the order in which they were found. */
  readonly files: ListedPicture[] = [];
  videos = 0;
  /** Folders inside an album that are not shared. */
  closedFolders = 0;
  /** Albums that are not shared. */
  readonly closed = new Set<string>();
  /** Why it ended before it had seen everything. */
  more: 'pictures' | 'folders' | null = null;
  private waiting: OneFolder[];
  private readonly known: Set<string>;
  /** Albums of which something was left out. */
  private readonly parts = new Set<string>();
  private listed = 0;
  private calls = 0;

  constructor(albums: readonly AlbumFolder[]) {
    this.waiting = albums.map(({ albumId, ...folder }) =>
      unread(folder, albumId, true),
    );
    this.known = new Set(albums.map((album) => album.driveId));
  }

  get isDone(): boolean {
    return this.waiting.length === 0;
  }

  /** Pictures seen so far, for a page that waits for the first ones. */
  get found(): number {
    return this.waiting.reduce(
      (n, folder) => n + folder.files.length,
      this.files.length,
    );
  }

  /** Read to the end, so a picture that is not in `files` is gone. Not a closed album: it may be open again tomorrow. */
  isWhole(albumId: string): boolean {
    return this.isRead(albumId) && !this.parts.has(albumId);
  }

  /** Seen to its end, or as far as this goes. Not a closed one. */
  isRead(albumId: string): boolean {
    return (
      !this.closed.has(albumId) &&
      !this.waiting.some((folder) => folder.albumId === albumId)
    );
  }

  /** Goes on for as long as it may, asked before each call. Returns the trouble that stopped it, or null. */
  async run(
    drive: DriveApi,
    mayGoOn: () => boolean,
    onFound: (files: number) => void = () => {},
  ): Promise<Exclude<Trouble, 'closed'> | null> {
    while (this.waiting.length > 0 && mayGoOn()) {
      if (drive.isResting) return 'google';
      const [one] = this.waiting;
      try {
        if (one.isAlbum && !one.isOpen) await assertFolder(drive, one.folder);
        one.isOpen = true;
        await this.readPage(drive, one);
      } catch (error) {
        if (!(error instanceof OutboundError)) throw error;
        // Google does not know the page any more (that lasts some hours): this folder once more from its start.
        if (error.status === 400 && one.next && !one.isAgain) {
          this.listed -= one.listed;
          const { folder, albumId, isAlbum } = one;
          this.waiting[0] = unread(folder, albumId, isAlbum);
          this.waiting[0].isAgain = true;
          continue;
        }
        const trouble = troubleOf(error);
        this.waiting.shift();
        if (trouble !== 'closed') {
          // The others first next time, so that one folder does not hold up the rest.
          this.waiting.push(one);
          return trouble;
        }
        if (one.isAlbum) this.closed.add(one.albumId);
        else this.closedFolders++;
        continue;
      }
      onFound(this.found);
    }
    return null;
  }

  private async readPage(drive: DriveApi, one: OneFolder): Promise<void> {
    const { files, nextPageToken } = await drive.list(
      one.folder,
      {
        // The id is one of ours, or Google named it: only what matches DRIVE_ID is ever asked about.
        q: `'${one.folder.driveId}' in parents and trashed = false and (mimeType = '${FOLDER}' or mimeType = '${SHORTCUT}' or mimeType contains 'image/' or mimeType contains 'video/')`,
        fields: FIELDS,
        pageSize: String(PER_CALL),
        ...(one.next && { pageToken: one.next }),
      },
      listSchema,
      { timeoutMs: CALL_MS },
    );
    this.calls++;
    one.listed += files.length;
    this.listed += files.length;
    for (const file of files) this.take(one, behindShortcut(file));
    one.next = nextPageToken;

    const isLast = !one.next && this.waiting.length === 1;
    const isEnough = this.listed >= FILES_MAX || this.calls >= CALLS_MAX;
    const isFull = isEnough && !isLast;
    if (isFull) {
      this.more = 'pictures';
      for (const { albumId } of this.waiting) this.parts.add(albumId);
    } else if (one.next) return;
    this.files.push(...one.files);
    this.videos += one.videos;
    this.waiting = isFull ? [] : this.waiting.slice(1);
  }

  private take(one: OneFolder, file: Listed): void {
    if (!DRIVE_ID.test(file.id)) return;
    const { mimeType } = file;
    const ref = { driveId: file.id, resourceKey: file.resourceKey ?? null };
    if (mimeType === FOLDER) this.findFolder(ref, one.albumId);
    else if (mimeType.startsWith('video/')) one.videos++;
    else if (mimeType.startsWith('image/'))
      one.files.push({
        ...ref,
        albumId: one.albumId,
        folderId: one.folder.driveId,
        name: file.name,
        mimeType,
        checksum: file.md5Checksum ?? null,
        takenAt: clockOf(file.imageMediaMetadata?.time),
        camera: file.imageMediaMetadata?.cameraModel ?? null,
        hasPreview: file.hasThumbnail !== false,
      });
  }

  private findFolder(folder: DriveRef, albumId: string): void {
    // By way of shortcuts folders can lie in each other in a circle.
    if (this.known.has(folder.driveId)) return;
    if (this.known.size >= FOLDERS_MAX) {
      this.more ??= 'folders';
      this.parts.add(albumId);
      return;
    }
    this.known.add(folder.driveId);
    this.waiting.push(unread(folder, albumId, false));
  }
}

const unread = (
  folder: DriveRef,
  albumId: string,
  isAlbum: boolean,
): OneFolder => ({
  folder,
  albumId,
  isAlbum,
  isOpen: false,
  files: [],
  videos: 0,
  listed: 0,
  isAgain: false,
});

/** For a folder that is not shared the list can simply be empty. */
async function assertFolder(drive: DriveApi, folder: DriveRef): Promise<void> {
  const { mimeType } = await drive.folder(folder, { timeoutMs: CALL_MS });
  if (mimeType !== FOLDER) throw new OutboundError('not a folder', 404);
}

/** A shortcut is not the picture: what it leads to is. Google says nothing about its content. */
function behindShortcut(file: Listed): Listed {
  const { name, shortcutDetails: target } = file;
  if (!target) return file;
  return {
    name,
    id: target.targetId,
    mimeType: target.targetMimeType,
    resourceKey: target.targetResourceKey,
  };
}

/** Google passes on what the camera wrote. Some write zeros. */
const clockOf = (time: string | undefined): string | null =>
  time &&
  /^\d{4}\D\d\d\D\d\d\D\d\d\D\d\d\D\d\d/.test(time) &&
  !time.startsWith('0000')
    ? time
    : null;
