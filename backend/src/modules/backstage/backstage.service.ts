import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  AppError,
  fieldError,
  notFound,
  validation,
} from '../../common/app-error';
import { BackgroundJobs } from '../../common/background-jobs';
import { lockSpace } from '../../common/db-locks';
import { parseCover } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import type { RequestContext } from '../../common/request-context';
import { logSecurity } from '../../common/security-log';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import type {
  AddBackstageParsed,
  AddedBackstageDto,
  BackstageDto,
  BackstagePictureDto,
} from '../../contracts/api';
import { BACKSTAGE } from '../../contracts/constants';
import {
  DAY,
  MINUTE,
  isOverForAdmins,
  isSamePlace,
  pictureDay,
  zonedParts,
} from '../../contracts/logic';
import { because, why } from '../../contracts/problems';
import { DatabaseUnavailable } from '../../database/online/unavailable';
import { PrismaService } from '../../database/prisma.service';
import type {
  BackstagePicture,
  Prisma,
  Space,
} from '../../generated/prisma/client';
import { RealtimeHub } from '../realtime/realtime.hub';
import {
  daysAgo,
  isStageTime,
  isInTime,
  isThere,
  showsAll,
  whyNotAdd,
} from './backstage-rules';
import { cleanJpeg } from './jpeg';
import { PictureBudget } from './picture-budget';
import { PictureStore } from './picture-store';
import type { PictureSize } from './picture-store';
import { zip } from './zip';

/** News about new pictures: at most one line in this time and show, however many send. */
export const NEWS_EVERY = 10_000;
const UNDO = 15 * MINUTE;
/** A phone may still try to send a picture that was deleted. As long as its row is there, it does not come back. */
const MARK_LASTS = 8 * DAY;
/** Out of sight at the end, erased only now: somebody may have typed a wrong date, or the clock was wrong. */
const ERASED_AFTER = 3 * DAY;
const SWEEP_EVERY = 10 * MINUTE;

@Injectable()
export class BackstageService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  /** Shows that had news a moment ago, and whether there is more to tell. */
  private readonly news = new Map<
    string,
    { timer: NodeJS.Timeout; more: boolean }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly files: PictureStore,
    private readonly budget: PictureBudget,
    private readonly jobs: BackgroundJobs,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    this.jobs.every(SWEEP_EVERY, 'Clearing backstage pictures', () =>
      this.sweep(),
    );
  }

  onModuleDestroy(): void {
    for (const { timer } of this.news.values()) clearTimeout(timer);
  }

  async list(userId: string, spaceId: string): Promise<BackstageDto> {
    const access = await this.access.space(userId, spaceId);
    const now = Date.now();
    const { space, workspace } = access;
    const rows = await this.prisma.backstagePicture.findMany({
      where: { spaceId, ...isThere(now) },
      include: { member: { include: { user: true } } },
      orderBy: [{ takenAt: 'asc' }, { id: 'asc' }],
    });
    const show = space.eventAt.getTime();
    const paused = await this.budget.paused(now);
    const mayAdd =
      this.env.PICTURES_MAX_MB > 0 &&
      paused?.what !== 'all' &&
      !whyNotAdd(access, now);
    const last = await this.lastShowHere(access);
    return {
      pictures: rows.map(toDto),
      names: Object.fromEntries(
        rows.flatMap(({ member }) =>
          member ? [[member.id, member.user?.name ?? '']] : [],
        ),
      ),
      mayAdd,
      paused,
      wantsStage:
        mayAdd &&
        access.canManage &&
        isStageTime(space.eventAt, now, workspace.timezone) &&
        !rows.some(
          (row) =>
            row.isKept &&
            pictureDay(row.takenAt, workspace.timezone) ===
              pictureDay(now, workspace.timezone),
        ),
      endsAt: new Date(
        Math.min(
          show + BACKSTAGE.daysAfter * DAY,
          now + BACKSTAGE.mostDays * DAY,
        ),
      ).toISOString(),
      keptUntil: new Date(show + BACKSTAGE.keptDaysAfter * DAY).toISOString(),
      before: last && {
        show: last.name,
        cover: parseCover(last.cover, last.id),
        pictures: (
          await this.prisma.backstagePicture.findMany({
            where: { spaceId: last.id, ...isThere(now), isKept: true },
            orderBy: [{ takenAt: 'asc' }, { id: 'asc' }],
          })
        ).map((row) => ({ ...toDto(row), by: null })),
      },
    };
  }

  /** The id comes from the device: sending the same picture again, because the answer got lost, changes nothing. */
  async add(
    ctx: RequestContext,
    spaceId: string,
    id: string,
    input: AddBackstageParsed,
    sent: Partial<Record<PictureSize, Buffer>>,
  ): Promise<AddedBackstageDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const known = await this.known(id, access);
    if (known) return { isThere: known.removedAt === null };
    const refusal = whyNotAdd(access, Date.now());
    if (refusal) throw refusal;
    await this.budget.assertOpen('small');
    const picture = sent.picture && cleanJpeg(sent.picture);
    const small =
      sent.small &&
      sent.small.length <= BACKSTAGE.smallBytes &&
      cleanJpeg(sent.small);
    if (!picture || !small)
      throw validation([
        fieldError(
          picture ? 'body.small' : 'body.picture',
          why('backstage/not-a-picture'),
        ),
      ]);
    const bytes = picture.bytes.length + small.bytes.length;
    if (!(await this.files.hasRoom(bytes))) throw noRoom();

    const fileId = randomUUID();
    await this.files.write(fileId, {
      picture: picture.bytes,
      small: small.bytes,
    });
    try {
      await this.prisma.$transaction(async (tx) => {
        await lockSpace(tx, spaceId);
        const now = Date.now();
        // Again: they may have been taken out of the show while the files were written.
        const { userId } = ctx.viewer;
        const access = await this.access.space(userId, spaceId, tx);
        const refusal = whyNotAdd(access, now);
        if (refusal) throw refusal;
        assertRoom(
          (await addedToday(tx, access, now)) + 1,
          BACKSTAGE.perDay,
          because('backstage/max-day', { max: BACKSTAGE.perDay }),
        );
        await assertRoomInShow(tx, spaceId, now);
        const used = async (where: Prisma.BackstagePictureWhereInput) =>
          (
            await tx.backstagePicture.aggregate({
              where,
              _sum: { bytes: true },
            })
          )._sum.bytes ?? 0;
        const ofClub = await used({
          space: { workspaceId: access.workspace.id },
        });
        if (
          ofClub + bytes > BACKSTAGE.clubBytes ||
          (await used({})) + bytes > this.env.PICTURES_MAX_MB * 1_000_000
        )
          throw noRoom();
        await tx.backstagePicture.create({
          data: {
            id,
            fileId,
            spaceId,
            memberId: access.member.id,
            note: input.note,
            width: picture.width,
            height: picture.height,
            bytes,
            takenAt: between(
              access.space.createdAt.getTime(),
              input.takenAt ? Date.parse(input.takenAt) : now,
              now,
            ),
            // Whoever may not keep it, or not any more, has still taken a picture.
            isKept:
              input.isKept &&
              access.canManage &&
              (await keptOf(tx, spaceId)) < BACKSTAGE.keptPerShow,
          },
        });
      });
    } catch (error) {
      const isAway = error instanceof DatabaseUnavailable;
      // While nobody knows whether the row is there, its files stay. The clean-up takes them if it is not.
      if (!(isAway && error.maybeSaved))
        await this.files.remove(fileId).catch(() => {});
      // The same picture twice at the same moment, or deleted while it was on its way: the other one won.
      const now = await this.known(id, access).catch((later: unknown) => {
        throw later instanceof DatabaseUnavailable ? error : later;
      });
      if (!now) throw error;
      if (now.fileId !== fileId) return { isThere: now.removedAt === null };
    }
    this.tellSoon(access);
    return { isThere: true };
  }

  /** The name of its files, if this person can see the picture now. */
  async fileOf(userId: string, spaceId: string, id: string): Promise<string> {
    const access = await this.access.space(userId, spaceId);
    const now = Date.now();
    const row =
      (await this.prisma.backstagePicture.findFirst({
        where: { id, spaceId, ...isThere(now) },
      })) ?? (await this.keptBefore(access, id, now));
    if (!row) throw notFound();
    return row.fileId;
  }

  async read(fileId: string, size: PictureSize): Promise<Buffer> {
    await this.budget.assertOpen(size);
    const bytes = await this.files.read(fileId, size);
    if (!bytes) throw notFound();
    return bytes;
  }

  /** An admin of the show keeps it longer than the others. */
  async keep(
    ctx: RequestContext,
    spaceId: string,
    id: string,
    isKept: boolean,
  ): Promise<void> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const isChanged = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const now = Date.now();
      const row = await tx.backstagePicture.findFirst({
        where: { id, spaceId, ...isThere(now) },
      });
      if (!row) throw notFound();
      if (row.isKept === isKept) return false;
      if (isKept) await assertRoomToKeep(tx, spaceId);
      // It would be gone at once, without a question and without a way back.
      else if (!showsAll(access.space, row, now))
        throw new AppError(409, 'limit/reached', because('backstage/ended'));
      await tx.backstagePicture.update({ where: { id }, data: { isKept } });
      return true;
    });
    if (isChanged) this.tell(access, ctx.clientId);
  }

  /**
   * Everybody in the show can delete any picture here: whoever is in one asks nobody. Nobody can open it from now on;
   * the files go a quarter of an hour later. Nobody is told who did it; the security log knows.
   * An id that is not here yet can be one that is still on its way from this person: then a mark stays, and it never appears.
   */
  async remove(
    ctx: RequestContext,
    spaceId: string,
    id: string,
  ): Promise<void> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const me = access.member.id;
    const isOwn = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const now = Date.now();
      const row = await tx.backstagePicture.findUnique({ where: { id } });
      if (!row) {
        // Without room for a mark there is none for the picture either.
        if ((await addedToday(tx, access, now)) < BACKSTAGE.perDay)
          await tx.backstagePicture.create({
            data: {
              id,
              fileId: randomUUID(),
              spaceId,
              memberId: me,
              width: 0,
              height: 0,
              bytes: 0,
              takenAt: new Date(now),
              removedAt: new Date(now),
            },
          });
        return null;
      }
      if (row.spaceId !== spaceId) throw notFound();
      if (row.removedAt) {
        // Two people want it gone, so neither brings it back alone.
        if (row.removedById && row.removedById !== me)
          await tx.backstagePicture.update({
            where: { id },
            data: { removedById: null },
          });
        return null;
      }
      const isMine = row.memberId === me;
      if (!isMine && !access.canManage) {
        const today = await tx.backstagePicture.count({
          where: {
            removedById: me,
            removedAt: { gt: daysAgo(now, 1) },
            // null: of somebody who has left. "Not me" alone leaves these out in SQL.
            OR: [{ memberId: null }, { memberId: { not: me } }],
          },
        });
        assertRoom(
          today + 1,
          BACKSTAGE.deletedPerDay,
          because('backstage/max-deleted', { max: BACKSTAGE.deletedPerDay }),
        );
      }
      await tx.backstagePicture.update({
        where: { id },
        data: { removedAt: new Date(now), removedById: me },
      });
      return isMine;
    });
    if (isOwn === null) return;
    if (!isOwn)
      logSecurity('picture-deleted', {
        userId: ctx.viewer.userId,
        targetId: id,
        spaceId,
        traceId: ctx.traceId,
      });
    this.tell(access, ctx.clientId);
  }

  /**
   * Only by the person who deleted it, and nobody else did: what somebody else took away, the person who took the
   * picture cannot bring back.
   */
  async restore(
    ctx: RequestContext,
    spaceId: string,
    id: string,
  ): Promise<void> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const now = Date.now();
      const row = await tx.backstagePicture.findFirst({
        where: {
          ...isInTime(now),
          id,
          spaceId,
          bytes: { gt: 0 },
          removedById: access.member.id,
          removedAt: { gt: new Date(now - UNDO) },
        },
      });
      if (!row) throw notFound(because('too-late-to-undo'));
      await assertRoomInShow(tx, spaceId, now);
      if (row.isKept) await assertRoomToKeep(tx, spaceId);
      await tx.backstagePicture.update({
        where: { id },
        data: { removedAt: null, removedById: null },
      });
    });
    this.tell(access, ctx.clientId);
  }

  /** For admins of the show: all its pictures in one file. No names of people in it. */
  async zip(userId: string, spaceId: string): Promise<AsyncGenerator<Buffer>> {
    const access = await this.access.spaceManager(userId, spaceId);
    const rows = await this.prisma.backstagePicture.findMany({
      where: { spaceId, ...isThere(Date.now()) },
      orderBy: [{ takenAt: 'asc' }, { id: 'asc' }],
    });
    if (rows.length === 0) throw notFound();
    // `bytes` counts the small ones too, so this is rather too much.
    await this.budget.assertRoomFor(rows.reduce((sum, r) => sum + r.bytes, 0));
    const { files } = this;
    const { timezone } = access.workspace;
    return zip(
      (async function* () {
        const used = new Set<string>();
        for (const row of rows) {
          const bytes = await files.read(row.fileId, 'picture');
          if (!bytes) continue; // deleted meanwhile
          const { ymd, hm } = zonedParts(row.takenAt, timezone);
          const seconds = row.takenAt.toISOString().slice(17, 19);
          // With its date: the night belongs to the evening before, and stands behind it.
          const name = `${pictureDay(row.takenAt, timezone)}/${ymd}-${hm.replace(':', '-')}-${seconds}`;
          let free = name;
          for (let n = 2; used.has(free); n++) free = `${name}-${n}`;
          used.add(free);
          yield {
            name: `${free}.jpg`,
            at: new Date(`${ymd}T${hm}:${seconds}Z`),
            bytes,
          };
        }
      })(),
    );
  }

  /** Every ten minutes: what has ended, what was deleted, and files that lost their row. */
  async sweep(now = Date.now()): Promise<{ rows: number; files: number }> {
    const table = this.prisma.backstagePicture;
    const over = { removedAt: null, NOT: isInTime(now) };
    // One write for all: the database is locked once and not five times.
    const [, , { count: rows }] = await this.prisma.$transaction([
      table.updateMany({
        where: { ...isThere(now), endedAt: { not: null } },
        data: { endedAt: null },
      }),
      table.updateMany({
        where: { ...over, endedAt: null },
        data: { endedAt: new Date(now) },
      }),
      table.deleteMany({
        where: {
          OR: [
            { ...over, endedAt: { lte: new Date(now - ERASED_AFTER) } },
            { removedAt: { lte: new Date(now - MARK_LASTS) } },
          ],
        },
      }),
      table.updateMany({
        where: { removedAt: { lte: new Date(now - UNDO) }, bytes: { gt: 0 } },
        data: { note: '', bytes: 0 },
      }),
      // It was only for the Undo and for the limit of a day.
      table.updateMany({
        where: {
          removedAt: { lte: daysAgo(now, 1) },
          removedById: { not: null },
        },
        data: { removedById: null },
      }),
    ]);
    const alive = await table.findMany({
      where: { bytes: { gt: 0 } },
      select: { fileId: true },
    });
    const files = await this.files.sweep(
      new Set(alive.map((row) => row.fileId)),
      now,
    );
    return { rows, files };
  }

  /**
   * The last show before this one at the same place of which something was kept. Only for admins of this one, until it is
   * over: they are the next team. Not one that has yet to begin: they may not know of it.
   */
  private async lastShowHere(access: SpaceAccess): Promise<Space | null> {
    const { space, workspace, canManage } = access;
    const [show, now] = [space.eventAt.getTime(), Date.now()];
    if (!canManage || !space.venue || isOverForAdmins(show, now)) return null;
    const earlier = await this.prisma.space.findMany({
      where: {
        workspaceId: workspace.id,
        id: { not: space.id },
        eventAt: { lt: new Date(Math.min(show, now)) },
        backstage: { some: { ...isThere(now), isKept: true } },
      },
      orderBy: [{ eventAt: 'desc' }, { id: 'asc' }],
    });
    return earlier.find(({ venue }) => isSamePlace(venue, space.venue)) ?? null;
  }

  private async keptBefore(
    access: SpaceAccess,
    id: string,
    now: number,
  ): Promise<BackstagePicture | null> {
    const last = await this.lastShowHere(access);
    return (
      last &&
      this.prisma.backstagePicture.findFirst({
        where: { id, spaceId: last.id, ...isThere(now), isKept: true },
      })
    );
  }

  /** The row with this id, also a deleted one. Somebody else's picture answers like one that is not there. */
  private async known(
    id: string,
    access: SpaceAccess,
  ): Promise<BackstagePicture | null> {
    const row = await this.prisma.backstagePicture.findUnique({
      where: { id },
    });
    if (!row) return null;
    if (row.spaceId !== access.space.id || row.memberId !== access.member.id)
      throw notFound();
    return row;
  }

  private tell({ workspace, space }: SpaceAccess, origin?: string): void {
    this.hub.publish({
      workspaceId: workspace.id,
      spaceId: space.id,
      entity: 'backstage',
      action: 'changed',
      origin,
    });
  }

  /** The first picture is told at once, more of them ten seconds later in one line: thirty people send at once. */
  private tellSoon(access: SpaceAccess): void {
    const busy = this.news.get(access.space.id);
    if (busy) {
      busy.more = true;
      return;
    }
    this.tell(access);
    const timer = setTimeout(() => {
      const { more } = this.news.get(access.space.id) ?? {};
      this.news.delete(access.space.id);
      if (more) this.tellSoon(access);
    }, NEWS_EVERY).unref();
    this.news.set(access.space.id, { timer, more: false });
  }
}

/** What this person added in 24 hours, also what was deleted since. */
const addedToday = (
  tx: Prisma.TransactionClient,
  { member }: SpaceAccess,
  now: number,
): Promise<number> =>
  tx.backstagePicture.count({
    where: { memberId: member.id, createdAt: { gt: daysAgo(now, 1) } },
  });

const keptOf = (
  tx: Prisma.TransactionClient,
  spaceId: string,
): Promise<number> =>
  tx.backstagePicture.count({
    where: { spaceId, isKept: true, removedAt: null },
  });

async function assertRoomInShow(
  tx: Prisma.TransactionClient,
  spaceId: string,
  now: number,
): Promise<void> {
  const here = await tx.backstagePicture.count({
    where: { spaceId, ...isThere(now) },
  });
  const why = because('backstage/max', { max: BACKSTAGE.perShow });
  assertRoom(here + 1, BACKSTAGE.perShow, why);
}

async function assertRoomToKeep(
  tx: Prisma.TransactionClient,
  spaceId: string,
): Promise<void> {
  const why = because('backstage/max-kept', { max: BACKSTAGE.keptPerShow });
  assertRoom((await keptOf(tx, spaceId)) + 1, BACKSTAGE.keptPerShow, why);
}

const noRoom = () =>
  new AppError(409, 'limit/reached', because('backstage/no-room'));

const between = (min: number, at: number, max: number) =>
  new Date(Math.max(min, Math.min(at, max)));

const toDto = (row: BackstagePicture): BackstagePictureDto => ({
  id: row.id,
  by: row.memberId,
  note: row.note,
  width: row.width,
  height: row.height,
  takenAt: row.takenAt.toISOString(),
  addedAt: row.createdAt.toISOString(),
  isKept: row.isKept,
});
