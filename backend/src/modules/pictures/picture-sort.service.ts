import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import { AppError, notFound } from '../../common/app-error';
import { recordEvent } from '../../common/club-history';
import { lockSpace } from '../../common/db-locks';
import {
  asJson,
  NOTHING_LEFT_OUT,
  parseDriveRefs,
  parseLeftOut,
  parseStringArray,
} from '../../common/json-columns';
import type { RequestContext } from '../../common/request-context';
import type {
  ClubEventKind,
  DecidePictureInput,
  EditSortInput,
  NextPortionInput,
  PictureSortDto,
  SaveSortInput,
  SortChoice,
  SortDto,
  SortList,
  SortListDto,
  SortNamesDto,
  SortNextDto,
  SortQuery,
  SortSavedDto,
  SortedPictureDto,
  StartSortParsed,
} from '../../contracts/api';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import type { PictureAlbum } from '../../generated/prisma/client';
import { DriveApi } from './drive-api';
import { SortLooks } from './sort-looks';
import type { Look } from './sort-looks';
import { SortNames } from './sort-names';
import { SortNews } from './sort-news';
import {
  choiceOf,
  countOf,
  decided,
  handedOver,
  helpingIn,
  isHeld,
  isOpen,
  letIn,
  nextPortion,
  withAnswers,
} from './sort-portions';
import type { Counts } from './sort-portions';
import {
  foldersOf,
  FREE,
  placeOf,
  settleLetters,
  sortedAlbums,
  sortRows,
} from './sort-rows';
import type { PortionRow, SortRows } from './sort-rows';

const IN: Record<SortList, readonly SortChoice[]> = {
  chosen: ['choose', 'best'],
  best: ['best'],
  skipped: ['skip'],
};

/**
 * Sorting the pictures of a show together: everybody gets about 40 of them at a time and says yes or no. Nobody learns who
 * said what, and it is stored nowhere.
 */
@Injectable()
export class PictureSortService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly looks: SortLooks,
    private readonly names: SortNames,
    private readonly news: SortNews,
    private readonly drive: DriveApi,
  ) {}

  async get(
    userId: string,
    spaceId: string,
    { look }: SortQuery,
  ): Promise<SortDto> {
    const { space, member } = await this.access.space(userId, spaceId);
    const rows = await sortRows(this.prisma, spaceId);
    if (rows && look && !rows.sort.stoppedAt) this.looks.look(space, look);
    return this.toDto(rows, member.id);
  }

  async start(
    ctx: RequestContext,
    spaceId: string,
    { albumId, forClub, hint }: StartSortParsed,
  ): Promise<SortDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const { folderId } = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      if (await sortRows(tx, spaceId))
        throw new AppError(409, 'conflict/duplicate', because('sort/exists'));
      const album = await this.sortable(tx, spaceId, albumId);
      const anew = {
        albumIds: [albumId],
        forClub,
        hint,
        leftOut: asJson(NOTHING_LEFT_OUT),
        readIds: asJson([]),
        stoppedAt: null,
        createdAt: new Date(),
      };
      // There can be one whose albums were all removed. What people said about them stays, for an undo of that.
      await tx.pictureSort.upsert({
        where: { spaceId },
        create: { spaceId, ...anew },
        update: anew,
      });
      await settleLetters(tx, spaceId);
      await record(tx, ctx, access, 'sort-started');
      return album;
    });
    await this.readAgain(access, folderId !== null);
    return this.changed(ctx, access);
  }

  async edit(
    ctx: RequestContext,
    spaceId: string,
    input: EditSortInput,
  ): Promise<SortDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const { addAlbumId, dropAlbumId, forClub, hint, isStopped, more } = input;
    const albums = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const rows = await sortRows(tx, spaceId);
      if (!rows) throw sortGone();
      const { sort, portions } = rows;
      if (addAlbumId) await this.sortable(tx, spaceId, addAlbumId);
      const kept = parseStringArray(sort.albumIds).filter(
        (id) => id !== dropAlbumId && id !== addAlbumId,
      );
      const now = await tx.pictureSort.update({
        where: { spaceId },
        data: {
          albumIds: addAlbumId ? [...kept, addAlbumId] : kept,
          // Read for the first time, whatever was there before: nothing of it waits for an admin.
          readIds: parseStringArray(sort.readIds).filter(
            (id) => id !== addAlbumId,
          ),
          forClub,
          hint,
          ...(isStopped !== undefined && {
            stoppedAt: isStopped ? (sort.stoppedAt ?? new Date()) : null,
          }),
        },
      });
      if (isStopped)
        await tx.picturePortion.updateMany({ where: { spaceId }, data: FREE });
      if (more) await letMoreIn(tx, portions);
      if (addAlbumId || dropAlbumId) await settleLetters(tx, spaceId);
      if (forClub && !sort.forClub)
        await record(tx, ctx, access, 'sort-started');
      return sortedAlbums(tx, now);
    });
    if (addAlbumId || dropAlbumId || isStopped === false) {
      const hasFolder = albums.some((album) => album.folderId !== null);
      await this.readAgain(access, hasFolder);
    }
    return this.changed(ctx, access);
  }

  /** Everything that people said goes with it. Pictures that an admin has hidden stay hidden. */
  async remove(ctx: RequestContext, spaceId: string): Promise<void> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      if (!(await sortRows(tx, spaceId))) throw sortGone();
      await tx.pictureSort.delete({ where: { spaceId } });
      await record(tx, ctx, access, 'sort-removed');
    });
    this.looks.forget(spaceId);
    this.news.tell(access.space, ctx.clientId);
  }

  async list(
    userId: string,
    spaceId: string,
    only: SortList,
  ): Promise<SortListDto> {
    const { pictures } = await this.listed(userId, spaceId, only);
    return { pictures };
  }

  /** What the files of a list are called in Drive. Pasted pictures have no name here. */
  async namesOf(
    userId: string,
    spaceId: string,
    only: SortList,
  ): Promise<SortNamesDto> {
    const { sort, pictures } = await this.listed(userId, spaceId, only);
    const folders = foldersOf(await sortedAlbums(this.prisma, sort));
    const names = await this.names.of(folders);
    return {
      names:
        names &&
        pictures.flatMap(({ driveId }) => {
          const name = names.get(driveId);
          return name ? [{ driveId, name }] : [];
        }),
    };
  }

  /** An admin's word on one picture. It stays, whatever whoever sorts it says after that. */
  async decide(
    userId: string,
    spaceId: string,
    { driveId, answer }: DecidePictureInput,
  ): Promise<void> {
    const access = await this.access.spaceManager(userId, spaceId);
    await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const rows = await sortRows(tx, spaceId);
      if (!rows) throw sortGone();
      const place = await placeOf(tx, rows, driveId);
      if (!place) throw notFound(because('picture/gone'));
      const { id, at } = place;
      const letters = decided(place.letters, at, answer);
      await tx.picturePortion.update({ where: { id }, data: { letters } });
    });
    this.news.tellProgress(access.space);
  }

  /** The pictures that this person looks through now: the same ones until they are done or have been still for too long. */
  async next(
    userId: string,
    spaceId: string,
    { after }: NextPortionInput,
  ): Promise<SortNextDto> {
    const { space, member, inShow } = await this.access.pictureHelper(
      userId,
      spaceId,
    );
    const look = this.looks.look(space);
    const answer = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const rows = await sortRows(tx, spaceId);
      if (!rows) throw goneFor(inShow);
      const { sort, portions } = rows;
      const { pictures, seen } = countOf(portions);
      const about = {
        showName: space.name,
        inShow,
        hint: sort.hint,
        pictures,
        left: pictures - seen,
      };
      const now = Date.now();
      // Of a folder that is closed no picture would load.
      const offered = portions.filter((p) => !look.closed.has(p.albumId));
      const one = sort.stoppedAt
        ? null
        : nextPortion(offered, member.id, now, after);
      // Nobody stays written down for longer than they have it.
      await tx.picturePortion.updateMany({
        where: {
          spaceId,
          takenById: member.id,
          ...(one && { id: { not: one.id } }),
        },
        data: FREE,
      });
      if (!one) {
        const state = stateOf(rows, look);
        return { ...about, state: state === 'open' ? 'busy' : state } as const;
      }
      const isMine = one.takenById === member.id && isHeld(one, now);
      const row = await tx.picturePortion.update({
        where: { id: one.id },
        data: isMine
          ? {}
          : {
              takenById: member.id,
              takenAt: new Date(now),
              answeredAt: null,
              letters: handedOver(one.letters),
            },
      });
      return {
        ...about,
        state: 'portion',
        id: row.id,
        portion: parseDriveRefs(row.pictures).flatMap((ref, at) => {
          const letter = row.letters[at];
          const choice = choiceOf(letter);
          return isOpen(letter) || choice
            ? [{ ...ref, at, answer: choice }]
            : [];
        }),
      } as const;
    });
    this.news.tellProgress(space);
    return answer;
  }

  /** Also after an admin has ended it, so that nobody's last answers are lost. */
  async save(
    userId: string,
    spaceId: string,
    portionId: string,
    { answers }: SaveSortInput,
  ): Promise<SortSavedDto> {
    const { space, member, inShow } = await this.access.pictureHelper(
      userId,
      spaceId,
    );
    const saved = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const rows = await sortRows(tx, spaceId);
      if (!rows) throw goneFor(inShow);
      const one = rows.portions.find((portion) => portion.id === portionId);
      if (!one) throw notFound(because('album/gone'));
      const now = Date.now();
      const isYours = one.takenById === member.id && isHeld(one, now);
      one.letters = withAnswers(one.letters, answers, isYours);
      await tx.picturePortion.update({
        where: { id: portionId },
        data: {
          letters: one.letters,
          ...(isYours && { answeredAt: new Date(now) }),
        },
      });
      const { pictures, seen } = countOf(rows.portions);
      return { left: pictures - seen, isYours };
    });
    this.news.tellProgress(space);
    return saved;
  }

  /** One of the lists, in the order of the evening. What was skipped is only for admins. */
  private async listed(userId: string, spaceId: string, only: SortList) {
    await (only === 'skipped'
      ? this.access.spaceManager(userId, spaceId)
      : this.access.space(userId, spaceId));
    const rows = await sortRows(this.prisma, spaceId);
    if (!rows) throw sortGone();
    const portions = await this.prisma.picturePortion.findMany({
      where: { spaceId, albumId: { in: rows.albumIds } },
      select: { letters: true, pictures: true },
      orderBy: { position: 'asc' },
    });
    const pictures = portions.flatMap(({ letters, pictures: refs }) =>
      parseDriveRefs(refs).flatMap((ref, at): SortedPictureDto[] => {
        const answer = choiceOf(letters[at]);
        return answer && IN[only].includes(answer) ? [{ ...ref, answer }] : [];
      }),
    );
    return { sort: rows.sort, pictures };
  }

  private async sortable(
    tx: Tx,
    spaceId: string,
    albumId: string,
  ): Promise<PictureAlbum> {
    const album = await tx.pictureAlbum.findFirst({
      where: { id: albumId, spaceId },
    });
    if (!album) throw notFound(because('album/gone'));
    if (album.folderId && !this.drive.isOn)
      throw new AppError(409, 'unavailable', because('sort/needs-key'));
    return album;
  }

  /** After the commit. Pasted pictures are there with the answer. For Google nobody waits: it can take minutes. */
  private async readAgain(
    { space }: SpaceAccess,
    hasFolder: boolean,
  ): Promise<void> {
    const isBusy = !!this.looks.of(space.id)?.running;
    const { running } = this.looks.look(space, 'changed');
    if (!hasFolder && !isBusy) await running;
  }

  private async changed(
    ctx: RequestContext,
    { space, member }: SpaceAccess,
  ): Promise<SortDto> {
    this.news.tell(space, ctx.clientId);
    return this.toDto(await sortRows(this.prisma, space.id), member.id);
  }

  private toDto(rows: SortRows | null, readerId: string): SortDto {
    if (!rows) return { sort: null };
    const { sort, albumIds, portions } = rows;
    const now = Date.now();
    const mine = portions.find(
      (portion) => portion.takenById === readerId && isHeld(portion, now),
    );
    const look = this.looks.of(sort.spaceId);
    const closed = albumIds.filter((id) => look?.closed.has(id));
    const trouble = (): PictureSortDto['trouble'] => {
      if (closed.length > 0) return { kind: 'closed', albumIds: closed };
      return look?.trouble ? { kind: look.trouble, albumIds: [] } : null;
    };
    return {
      sort: {
        state: stateOf(rows, look),
        found: look?.found ?? 0,
        ...countOf(portions),
        helping: helpingIn(portions, now),
        yours: (mine && [...mine.letters].filter(isOpen).length) || null,
        leftOut: parseLeftOut(sort.leftOut),
        trouble: trouble(),
        forClub: sort.forClub,
        hint: sort.hint,
        albumIds,
      },
    };
  }
}

/** The same answer for the page of the show and for the sorting page. What was seen decides, not whether Google is being asked. */
function stateOf(
  { sort, albumIds, portions }: SortRows,
  look: Look | undefined,
): PictureSortDto['state'] {
  if (sort.stoppedAt) return 'stopped';
  const { pictures, seen }: Counts = countOf(portions);
  if (seen < pictures) {
    const isLeft = (portion: PortionRow) =>
      !look?.closed.has(portion.albumId) && [...portion.letters].some(isOpen);
    return portions.some(isLeft) ? 'open' : 'closed';
  }
  const read = parseStringArray(sort.readIds);
  const isRead = albumIds.every((id) => read.includes(id));
  if (pictures > 0 && isRead) return 'done';
  if (look?.running) return 'reading';
  if (look?.trouble) return 'google';
  if (look && look.closed.size > 0) return 'closed';
  return isRead ? 'empty' : 'reading';
}

async function letMoreIn(tx: Tx, portions: PortionRow[]): Promise<void> {
  for (const { id, letters } of portions)
    if (letIn(letters) !== letters)
      await tx.picturePortion.update({
        where: { id },
        data: { letters: letIn(letters) },
      });
}

const sortGone = () => notFound(because('sort/gone'));
/** Somebody from outside learns only that there is nothing for them. */
const goneFor = (inShow: boolean) => (inShow ? sortGone() : notFound());

const record = (
  tx: Tx,
  ctx: RequestContext,
  { space }: SpaceAccess,
  kind: ClubEventKind,
): Promise<void> =>
  recordEvent(tx, {
    workspaceId: space.workspaceId,
    kind,
    actor: ctx.viewer,
    subject: space.name,
    spaceId: space.id,
  });
