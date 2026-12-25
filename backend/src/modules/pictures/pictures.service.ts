import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import { AppError, notFound } from '../../common/app-error';
import { recordEvent } from '../../common/club-history';
import type { ClubEventInput } from '../../common/club-history';
import { lockSpace } from '../../common/db-locks';
import { asJson, parseDriveRefs } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import type {
  StoredAlbum,
  UndoData,
  UndoSubject,
} from '../../common/undo-memory';
import { LIMITS } from '../../contracts/api';
import type {
  AddPicturesParsed,
  DriveRef,
  FolderViewDto,
  HidePictureInput,
  PictureAlbumDto,
  PicturesChangedDto,
  RemovePictureInput,
  RenameAlbumInput,
  ShowPicturesDto,
  UndoInput,
} from '../../contracts/api';
import { albumsIn, isKnownDrive, withDriveFiles } from '../../contracts/links';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Db, Tx } from '../../database/prisma.service';
import type { PictureAlbum } from '../../generated/prisma/client';
import { RealtimeHub } from '../realtime/realtime.hub';
import { DriveFoldersService } from './drive-folders.service';
import { hide, shownIn, unhide } from './hidden-pictures';
import { SortLooks } from './sort-looks';
import { SortNews } from './sort-news';
import { hasAnswers } from './sort-portions';
import { settleLetters } from './sort-rows';
import { takeBack } from './take-back';

type Change = UndoData['pictures']['albums'][number];

/**
 * Pictures of one show that stand in Google Drive. Everybody in the show sees them, its admins add and remove them, also
 * after the show. Only where they are is kept, never a picture.
 */
@Injectable()
export class PicturesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
    private readonly folders: DriveFoldersService,
    private readonly looks: SortLooks,
    private readonly news: SortNews,
  ) {}

  async list(userId: string, spaceId: string): Promise<ShowPicturesDto> {
    await this.access.space(userId, spaceId);
    const albums = await albumsOf(this.prisma, spaceId);
    return {
      albums: await shownOf(this.prisma, spaceId, albums),
      listsFolders: this.folders.isOn,
    };
  }

  /** Each folder becomes an album, all single pictures together one, or they go into `albumId`. */
  async add(
    ctx: RequestContext,
    spaceId: string,
    { links, names, albumId }: AddPicturesParsed,
  ): Promise<PicturesChangedDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const change = await this.prisma
      .$transaction(async (tx): Promise<UndoData['pictures']> => {
        await lockSpace(tx, spaceId);
        const there = await albumsOf(tx, spaceId);
        const target = albumId ? there.find((a) => a.id === albumId) : null;
        if (target === undefined || target?.folderId)
          throw notFound(because('album/gone'));

        const now = Date.now();
        const changes: Change[] = [];
        const pasted = albumsIn(links);
        // Whoever pastes a picture that was hidden here wants to see it again.
        const ids = pasted.flatMap(({ files }) => files.map((f) => f.driveId));
        const shown = await unhide(tx, spaceId, ids);
        const isShown = await shownIn(tx, spaceId);
        for (const [i, { folder, files }] of pasted.entries()) {
          const old = folder
            ? there.find((a) => a.folderId === folder.driveId)
            : target;
          if (!old) {
            const row = await tx.pictureAlbum.create({
              data: {
                spaceId,
                name: names[i] ?? '',
                folderId: folder?.driveId,
                folderKey: folder?.resourceKey,
                files: asJson(files),
                // The first link of a paste stands on top.
                createdAt: new Date(now - i),
              },
            });
            changes.push({ id: row.id, before: null, after: read(row) });
          } else if (folder) {
            const { folderKey } = old;
            const known = { ...folder, resourceKey: folderKey };
            if (isKnownDrive(folder, [known])) continue;
            const after = { ...old, folderKey: folder.resourceKey };
            changes.push(await this.save(tx, old, after));
          } else if (files.some((file) => !isKnownDrive(file, old.files))) {
            const after = { ...old, files: withDriveFiles(old.files, files) };
            assertPictures(after, isShown);
            changes.push(await this.save(tx, old, after));
          } else if (
            files.some((f) => shown.some((one) => one.driveId === f.driveId))
          )
            changes.push({ id: old.id, before: old, after: old });
        }
        if (changes.length === 0) throw alreadyHere();
        if (changes.some(({ before }) => !before))
          await assertAlbums(tx, spaceId);
        await settleLetters(tx, spaceId);
        await recordEvent(tx, await line(tx, ctx, access, 'pictures-added'));
        return { did: 'pictures-added', albums: changes, shown };
      })
      .catch(rethrowKnown);
    return this.changed(ctx, access, change);
  }

  async rename(
    ctx: RequestContext,
    spaceId: string,
    albumId: string,
    { name }: RenameAlbumInput,
  ): Promise<PictureAlbumDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const [before, after] = await this.prisma.$transaction(async (tx) => {
      const old = await findAlbum(tx, spaceId, albumId);
      if (old.name === name) return [old, old];
      const row = await tx.pictureAlbum.update({
        where: { id: albumId },
        data: { name },
      });
      return [old, read(row)];
    });
    if (before !== after) this.publish(ctx, access);
    const album = toAlbumDto(after);
    const isShown = await shownIn(this.prisma, spaceId);
    return { ...album, files: album.files.filter(isShown) };
  }

  async remove(
    ctx: RequestContext,
    spaceId: string,
    albumId: string,
  ): Promise<PicturesChangedDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const before = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const album = await findAlbum(tx, spaceId, albumId);
      await tx.pictureAlbum.delete({ where: { id: albumId } });
      await settleLetters(tx, spaceId);
      await recordEvent(tx, await line(tx, ctx, access, 'pictures-removed'));
      return album;
    });
    return this.changed(ctx, access, {
      did: 'pictures-removed',
      albums: [{ id: albumId, before, after: null }],
    });
  }

  /** Out of an album of single pictures. What is in a folder can only go in Google Drive. */
  async removePicture(
    ctx: RequestContext,
    spaceId: string,
    albumId: string,
    { driveId }: RemovePictureInput,
  ): Promise<PicturesChangedDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const change = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const album = await findAlbum(tx, spaceId, albumId);
      const files = album.files.filter((file) => file.driveId !== driveId);
      if (files.length === album.files.length)
        throw notFound(because('picture/gone'));
      const after = files.length > 0 ? { ...album, files } : null;
      if (after) await this.save(tx, album, after);
      else await tx.pictureAlbum.delete({ where: { id: albumId } });
      await settleLetters(tx, spaceId);
      await recordEvent(tx, await line(tx, ctx, access, 'pictures-removed'));
      return { id: albumId, before: album, after };
    });
    return this.changed(ctx, access, {
      did: 'pictures-removed',
      albums: [change],
    });
  }

  /** One picture off every album and list of the show, or back. What is in a folder stays in Google Drive. */
  async hide(
    ctx: RequestContext,
    spaceId: string,
    { driveId, isHidden }: HidePictureInput,
  ): Promise<void> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const isChanged = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const isNew = isHidden
        ? await hide(tx, spaceId, [{ driveId, copyOf: null }])
        : (await unhide(tx, spaceId, [driveId])).length > 0;
      if (!isNew) return false;
      await settleLetters(tx, spaceId);
      const kind = isHidden ? 'pictures-removed' : 'pictures-added';
      const event = await line(tx, ctx, access, kind);
      // Bringing it back is an undo.
      await recordEvent(tx, isHidden ? event : { ...event, isUndo: true });
      return true;
    });
    if (!isChanged) return;
    this.publish(ctx, access);
    this.news.tell(access.space, ctx.clientId);
    if (isHidden) this.looks.look(access.space, 'changed');
  }

  /** For whoever made the change, while they run the show. What came after it stays. */
  async undoChange(
    ctx: RequestContext,
    spaceId: string,
    { undoId }: UndoInput,
  ): Promise<void> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const isBack = await this.undo.use(
      'pictures',
      undoSubject(access),
      undoId,
      ({ did, albums, shown = [] }) =>
        this.prisma
          .$transaction(async (tx) => {
            await lockSpace(tx, spaceId);
            const there = await albumsOf(tx, spaceId);
            const isHidden = await hide(tx, spaceId, shown);
            const isShown = await shownIn(tx, spaceId);
            let isDifferent = false;
            let isCreated = false;
            for (const { id, before, after } of albums) {
              const now = there.find((album) => album.id === id) ?? null;
              const then = takeBack(before, after, now);
              if (then && then.files.length > (now?.files.length ?? 0))
                assertPictures(then, isShown);
              if (!then && now) {
                await assertUnsorted(tx, id);
                await tx.pictureAlbum.delete({ where: { id } });
              } else if (then && !now) {
                // The same id and day: links in the chat work again, and it stands at its old place.
                await tx.pictureAlbum.create({
                  data: { ...then, files: asJson(then.files) },
                });
                isCreated = true;
              } else if (then && now && !isSame(then, now)) {
                await this.save(tx, now, then);
              } else continue;
              isDifferent = true;
            }
            if (!isDifferent && !isHidden) return false;
            if (isCreated) await assertAlbums(tx, spaceId);
            await settleLetters(tx, spaceId);
            const kind =
              did === 'pictures-added' ? 'pictures-removed' : 'pictures-added';
            const event = await line(tx, ctx, access, kind);
            await recordEvent(tx, { ...event, isUndo: true });
            return true;
          })
          .catch(rethrowKnown),
    );
    if (!isBack) return;
    this.publish(ctx, access);
    this.looks.look(access.space, 'changed');
  }

  /** What to show for an album that is a folder. Google is only ever asked about the folder of an album that is here. */
  async files(
    userId: string,
    spaceId: string,
    albumId: string,
  ): Promise<FolderViewDto> {
    await this.access.space(userId, spaceId);
    const { folder } = toAlbumDto(
      await findAlbum(this.prisma, spaceId, albumId),
    );
    if (!folder) throw notFound(because('album/gone'));
    const view = await this.folders.view(folder);
    if (view.show !== 'pictures') return view;
    const isShown = await shownIn(this.prisma, spaceId);
    return { ...view, files: view.files.filter(isShown) };
  }

  private async save(
    tx: Tx,
    before: StoredAlbum,
    after: StoredAlbum,
  ): Promise<Change> {
    await tx.pictureAlbum.update({
      where: { id: before.id },
      data: { folderKey: after.folderKey, files: asJson(after.files) },
    });
    return { id: before.id, before, after };
  }

  /** After the commit. */
  private async changed(
    ctx: RequestContext,
    access: SpaceAccess,
    change: UndoData['pictures'],
  ): Promise<PicturesChangedDto> {
    this.publish(ctx, access);
    // What people sort may have changed with it.
    this.looks.look(access.space, 'changed');
    const { undoId } = this.undo.keep(
      'pictures',
      undoSubject(access),
      access.member.id,
      change,
    );
    const albums = change.albums
      .flatMap(({ after }) => after ?? [])
      .sort(byNewest);
    return {
      albums: await shownOf(this.prisma, access.space.id, albums),
      undoId,
    };
  }

  private publish(ctx: RequestContext, { space }: SpaceAccess): void {
    this.hub.publish({
      workspaceId: space.workspaceId,
      spaceId: space.id,
      entity: 'pictures',
      action: 'changed',
      origin: ctx.clientId,
    });
  }
}

const read = (row: PictureAlbum): StoredAlbum => ({
  ...row,
  files: parseDriveRefs(row.files),
});

const toAlbumDto = (album: StoredAlbum): PictureAlbumDto => ({
  id: album.id,
  name: album.name,
  createdAt: album.createdAt.toISOString(),
  folder: album.folderId
    ? { driveId: album.folderId, resourceKey: album.folderKey }
    : null,
  files: album.files,
});

/** Newest first, as in the page. */
async function albumsOf(db: Db, spaceId: string): Promise<StoredAlbum[]> {
  const rows = await db.pictureAlbum.findMany({ where: { spaceId } });
  return rows.map(read).sort(byNewest);
}
const byNewest = (a: StoredAlbum, b: StoredAlbum): number =>
  b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1);

/** As the pages see them. An album is not there when every picture of it was taken off, one by one. */
async function shownOf(
  db: Db,
  spaceId: string,
  albums: StoredAlbum[],
): Promise<PictureAlbumDto[]> {
  const isShown = await shownIn(db, spaceId);
  return albums
    .map(toAlbumDto)
    .map((album) => ({ ...album, files: album.files.filter(isShown) }))
    .filter((album) => album.folder || album.files.length > 0);
}

/** Always by the show as well: an album of another one is not there. */
async function findAlbum(
  db: Db,
  spaceId: string,
  id: string,
): Promise<StoredAlbum> {
  const row = await db.pictureAlbum.findFirst({ where: { id, spaceId } });
  if (!row) throw notFound(because('album/gone'));
  return read(row);
}

const isSame = (a: StoredAlbum, b: StoredAlbum): boolean =>
  a.folderKey === b.folderKey &&
  JSON.stringify(a.files) === JSON.stringify(b.files);

// What an admin has hidden takes no room: they could not see what to remove for it.
const assertPictures = (
  { files }: StoredAlbum,
  isShown: (file: DriveRef) => boolean,
): void => {
  const max = LIMITS.picturesPerAlbum;
  const why = because('picture/max', { max });
  assertRoom(files.filter(isShown).length, max, why);
};
async function assertAlbums(tx: Tx, spaceId: string): Promise<void> {
  const albums = await shownOf(tx, spaceId, await albumsOf(tx, spaceId));
  const max = LIMITS.albumsPerShow;
  assertRoom(albums.length, max, because('album/max', { max }));
}

/** An undo asks nothing, so it does not take away what others have done meanwhile. Removing the album asks, and can be undone. */
async function assertUnsorted(tx: Tx, albumId: string): Promise<void> {
  const portions = await tx.picturePortion.findMany({
    where: { albumId },
    select: { letters: true },
  });
  if (portions.some(({ letters }) => hasAnswers(letters)))
    throw new AppError(409, 'unavailable', because('album/sorted'));
}

const alreadyHere = () =>
  new AppError(409, 'conflict/duplicate', because('picture/known'));
/** The same folder twice in one show: two people pasted it at the same moment, or it is back already. */
function rethrowKnown(error: unknown): never {
  throw (error as { code?: unknown } | null)?.code === 'P2002'
    ? alreadyHere()
    : error;
}

/** Only the admin who made the change can take it back. */
const undoSubject = ({ space, member }: SpaceAccess): UndoSubject => ({
  workspaceId: space.workspaceId,
  spaceId: space.id,
  memberId: member.id,
});

/** No name of an album and no number: what people typed stays out of the history. */
async function line(
  tx: Tx,
  ctx: RequestContext,
  { space }: SpaceAccess,
  kind: UndoData['pictures']['did'],
): Promise<ClubEventInput> {
  const { name } = await tx.space.findUniqueOrThrow({
    where: { id: space.id },
    select: { name: true },
  });
  return {
    workspaceId: space.workspaceId,
    kind,
    actor: ctx.viewer,
    subject: name,
    spaceId: space.id,
  };
}
