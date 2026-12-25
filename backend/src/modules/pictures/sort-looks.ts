import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  asJson,
  parseDriveRefs,
  parseStringArray,
} from '../../common/json-columns';
import { lockSpace } from '../../common/db-locks';
import { SORT } from '../../contracts/api';
import { HOUR, MINUTE } from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import type {
  PictureAlbum,
  PictureSort,
  Space,
} from '../../generated/prisma/client';
import { DriveApi } from './drive-api';
import type { Trouble } from './drive-api';
import { FolderWalk } from './folder-walk';
import type { AlbumFolder } from './folder-walk';
import { hideCopies } from './hidden-pictures';
import { SortNews } from './sort-news';
import { arrange } from './sort-order';
import type { ListedPicture } from './sort-order';
import { afterReading, hasAnswers } from './sort-portions';
import { foldersOf, goneFrom, settleLetters, sortedAlbums } from './sort-rows';

/** A good look counts this long. Then the next person who comes starts another one. */
const FRESH_MS = 10 * MINUTE;
/** After trouble: as long as DriveApi leaves Google alone. */
const RETRY_MS = MINUTE;
/** "Try again": an admin has just shared the folder. */
const AGAIN_MS = 10_000;
/** A look that takes longer writes down what it has, so that people can begin. */
const STEP_MS = 30_000;
/** Google's page tokens last some hours, and names and dates of pictures are not kept. */
const WALK_MS = HOUR;

type Show = Pick<Space, 'id' | 'workspaceId'>;
/**
 * "changed": other albums are being sorted than before, or a picture was hidden, whose copies have to be found before its
 * file is gone. "again": somebody pressed "Try again".
 */
export type LookWhy = 'visit' | 'again' | 'changed';

interface Walk {
  /** The folders it is about, to notice when they are others by now. */
  of: string;
  since: number;
  folders: FolderWalk;
  /** Albums that were read before. What is new in them can have to wait. */
  settled: ReadonlySet<string>;
}
/** What this server knows about looking into the folders of one show. Only in memory: after a restart the next visit looks again. */
export interface Look {
  /** Ends when the look does, and never fails. null: nobody is looking. */
  running: Promise<void> | null;
  /** Files found so far. */
  found: number;
  /** Why the last look had to stop. */
  trouble: Exclude<Trouble, 'closed'> | null;
  /** Albums that are not shared. */
  closed: ReadonlySet<string>;
}
interface OwnLook extends Look {
  /** The end of the last one. */
  at: number;
  /** The albums were changed while it was running. */
  isOutdated: boolean;
  /** Not at its end yet. */
  walk: Walk | null;
}

/**
 * Turns the albums that are being sorted into portions, and keeps them up to date. In the background: no request waits for
 * Google.
 */
@Injectable()
export class SortLooks implements OnModuleDestroy {
  private readonly log = new Logger('Pictures');
  /** One for each show. A look that is not in here any more ends by itself and writes nothing. */
  private readonly looks = new Map<string, OwnLook>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly drive: DriveApi,
    private readonly news: SortNews,
  ) {}

  of(spaceId: string): Look | undefined {
    return this.looks.get(spaceId);
  }

  /** Starts a look when one is due. */
  look(show: Show, why: LookWhy = 'visit'): Look {
    const last = this.looks.get(show.id);
    if (last?.running) {
      if (why === 'changed') last.isOutdated = true;
      return last;
    }
    if (last && Date.now() - last.at < waitOf(last, why)) return last;
    const look: OwnLook = last ?? {
      running: null,
      found: 0,
      trouble: null,
      closed: new Set(),
      at: 0,
      isOutdated: false,
      walk: null,
    };
    this.looks.set(show.id, look);
    look.running = this.run(show, look);
    return look;
  }

  forget(spaceId: string): void {
    this.looks.delete(spaceId);
  }

  /** A walk that trouble stopped, and that nobody has gone on with. */
  forgetOldWalks(): void {
    for (const look of this.looks.values())
      if (!look.running && look.walk && isOld(look.walk)) look.walk = null;
  }

  onModuleDestroy(): void {
    this.looks.clear();
  }

  private isOver(show: Show, look: OwnLook): boolean {
    return this.looks.get(show.id) !== look;
  }

  private async run(show: Show, look: OwnLook): Promise<void> {
    let isMore = true;
    // Asked in the same breath as `running` is emptied: no change of the albums can fall in between.
    while (isMore || look.isOutdated) {
      look.isOutdated = false;
      try {
        isMore = await this.step(show, look);
      } catch (error) {
        if (this.isOver(show, look)) return;
        this.log.error(
          'Looking into the pictures of a show failed',
          error instanceof Error ? error.stack : String(error),
        );
        // As after a silent Google: the next visit tries again, but not at once.
        look.trouble = 'google';
        isMore = false;
      }
      if (isMore) this.news.tellReading(show);
    }
    look.running = null;
    look.at = Date.now();
    // At once: somebody waits for the first pictures, and a look is over only once a minute at most.
    if (!this.isOver(show, look)) this.news.tell(show);
  }

  /** Reads on for a while and writes down what is new. true: that was not all. */
  private async step(show: Show, look: OwnLook): Promise<boolean> {
    if (this.isOver(show, look)) return false;
    const where = { spaceId: show.id };
    const sort = await this.prisma.pictureSort.findUnique({ where });
    if (this.isOver(show, look)) return false;
    if (!sort || sort.stoppedAt) {
      look.walk = null;
      if (!sort) this.forget(show.id);
      return false;
    }
    const walk = await this.walkOf(sort, look.walk);
    look.walk = walk;
    look.found = walk.folders.found;
    const until = Date.now() + STEP_MS;
    const trouble = await walk.folders.run(
      this.drive,
      () => !look.isOutdated && !this.isOver(show, look) && Date.now() < until,
      (found) => {
        look.found = found;
        this.news.tellReading(show);
      },
    );
    if (this.isOver(show, look)) return false;
    // The walk goes on when only pasted pictures are different.
    if (look.isOutdated) return true;
    const isWritten = await this.prisma.$transaction((tx) =>
      this.write(tx, show.id, walk),
    );
    if (!isWritten) return true;
    look.trouble = trouble;
    look.closed = walk.folders.closed;
    const { isDone } = walk.folders;
    if (isDone && !look.isOutdated) look.walk = null;
    return !isDone && !trouble;
  }

  /** The one that was stopped goes on, unless the folders are others by now. */
  private async walkOf(sort: PictureSort, last: Walk | null): Promise<Walk> {
    const folders = foldersOf(await sortedAlbums(this.prisma, sort));
    const of = keyOf(folders);
    if (last?.of === of && !isOld(last)) return last;
    return {
      of,
      since: Date.now(),
      folders: new FolderWalk(folders),
      settled: new Set(parseStringArray(sort.readIds)),
    };
  }

  /** false: the folders that were read are not the ones that are being sorted by now, or nothing is. */
  private async write(tx: Tx, spaceId: string, walk: Walk): Promise<boolean> {
    await lockSpace(tx, spaceId);
    const sort = await tx.pictureSort.findUnique({ where: { spaceId } });
    if (!sort || sort.stoppedAt) return false;
    const albums = await sortedAlbums(tx, sort);
    if (keyOf(foldersOf(albums)) !== walk.of) return false;
    const { folders, settled } = walk;
    await hideCopies(tx, spaceId, folders.files);
    const all = await tx.picturePortion.findMany({
      where: { spaceId },
      orderBy: { position: 'asc' },
    });
    const here = new Set(albums.map((album) => album.id));
    const stored = all
      .filter((portion) => here.has(portion.albumId))
      .map((portion) => ({
        ...portion,
        pictures: parseDriveRefs(portion.pictures),
      }));
    // What an admin took out of its album can still stand in another one.
    const isGone = goneFrom(albums);
    const known = new Set(
      stored.flatMap(({ albumId, pictures }) =>
        pictures.flatMap(({ driveId }) =>
          isGone(albumId, driveId) ? [] : driveId,
        ),
      ),
    );

    // In the order of the albums, whichever of them Google answered for first.
    const files = albums.flatMap((album) =>
      album.folderId
        ? folders.files.filter((file) => file.albumId === album.id)
        : filesOf(album),
    );
    const isWhole = (album: PictureAlbum) =>
      !album.folderId || folders.isWhole(album.id);
    const isRead = (album: PictureAlbum) =>
      !album.folderId || folders.isRead(album.id);
    const { pictures, ...left } = arrange(files, known);
    const { changed, added, isFull } = afterReading(stored, {
      files,
      pictures,
      whole: new Set(albums.filter(isWhole).map((album) => album.id)),
      settled,
      known,
    });

    for (const { id, letters } of changed)
      await tx.picturePortion.update({ where: { id }, data: { letters } });
    const from = (all.at(-1)?.position ?? -1) + 1;
    await tx.picturePortion.createMany({
      data: added.map((portion, i) => ({
        ...portion,
        spaceId,
        position: from + i,
        pictures: asJson(portion.pictures),
      })),
    });
    await settleLetters(tx, spaceId);
    // Those of albums that were removed keep what people said, so that Undo works, but not without end. The rest comes back
    // by reading.
    const away = all.filter((portion) => !here.has(portion.albumId));
    const isTooMuch =
      away.reduce((n, p) => n + p.letters.length, 0) > SORT.pictures;
    const old = away.filter((p) => isTooMuch || !hasAnswers(p.letters));
    await tx.picturePortion.deleteMany({
      where: { id: { in: old.map((portion) => portion.id) } },
    });
    await tx.pictureSort.update({
      where: { spaceId },
      data: {
        leftOut: asJson({
          ...left,
          videos: folders.videos,
          closedFolders: folders.closedFolders,
          more: isFull ? 'pictures' : folders.more,
        }),
        readIds: asJson([
          ...new Set([
            ...parseStringArray(sort.readIds),
            ...albums.filter(isRead).map((album) => album.id),
          ]),
        ]),
      },
    });
    return true;
  }
}

const isOld = ({ since }: Walk): boolean => Date.now() - since > WALK_MS;
const keyOf = (folders: AlbumFolder[]): string => JSON.stringify(folders);

/** How long the last look counts. */
function waitOf({ trouble, closed }: Look, why: LookWhy): number {
  if (why === 'changed') return 0;
  if (why === 'again') return AGAIN_MS;
  return trouble || closed.size > 0 ? RETRY_MS : FRESH_MS;
}

/** Of pasted pictures nothing is known but where they are. They keep their order. */
const filesOf = (album: PictureAlbum): ListedPicture[] =>
  parseDriveRefs(album.files).map((ref) => ({
    ...ref,
    albumId: album.id,
    folderId: album.id,
    name: '',
    takenAt: null,
    camera: null,
    checksum: null,
    mimeType: 'image/*',
    hasPreview: true,
  }));
