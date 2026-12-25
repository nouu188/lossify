import { Inject, Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { WorkspaceAccess } from '../../common/access.service';
import { parseParts, parseStringArray } from '../../common/json-columns';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import type { HomeBackstageDto } from '../../contracts/api';
import {
  DAY,
  partsOfMember,
  pictureDay,
  picturesOnHome,
} from '../../contracts/logic';
import type { PictureEvent } from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import { isStageTime, isThere, whyNotAdd } from './backstage-rules';
import { PictureBudget } from './picture-budget';

/** The row "Hậu trường" on Home: which show, if any, and its newest pictures. */
@Injectable()
export class BackstageHome {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly budget: PictureBudget,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async onHome(
    userId: string,
    { member, workspace }: WorkspaceAccess,
  ): Promise<HomeBackstageDto | null> {
    const now = Date.now();
    const zone = workspace.timezone;
    const place = picturesOnHome(
      await this.eventsAround(workspace.id, member.id, now),
      now,
      zone,
    );
    if (!place) return null;
    const { spaceId, isNow } = place;
    const access = await this.access.space(userId, spaceId);
    const there = { spaceId, ...isThere(now) };
    const newest = await this.prisma.backstagePicture.findMany({
      where: there,
      select: { id: true, createdAt: true, memberId: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    const count = await this.prisma.backstagePicture.count({ where: there });
    const paused = await this.budget.paused(now);
    const mayAdd =
      this.env.PICTURES_MAX_MB > 0 &&
      paused?.what !== 'all' &&
      !whyNotAdd(access, now);
    if (newest.length === 0 && !(isNow && mayAdd)) return null;
    const wanted =
      mayAdd &&
      access.canManage &&
      isStageTime(access.space.eventAt, now, zone);
    const kept = wanted
      ? await this.prisma.backstagePicture.findMany({
          where: {
            ...there,
            isKept: true,
            takenAt: { gt: new Date(now - DAY) },
          },
          select: { takenAt: true },
        })
      : [];
    const isToday = (at: Date) =>
      pictureDay(at, zone) === pictureDay(now, zone);
    return {
      spaceId,
      isNow,
      mayAdd,
      wantsStage: wanted && !kept.some(({ takenAt }) => isToday(takenAt)),
      count,
      paused,
      pictures: newest.reverse().map((row) => ({
        id: row.id,
        addedAt: row.createdAt.toISOString(),
        isOwn: row.memberId === member.id,
      })),
    };
  }

  /** The evenings, and the rehearsals that call this person, from yesterday to today. */
  private async eventsAround(
    workspaceId: string,
    memberId: string,
    now: number,
  ): Promise<PictureEvent[]> {
    const near = { gt: new Date(now - 3 * DAY), lt: new Date(now + DAY) };
    // Not the shows that Home lists: a show leaves them 24 hours after it began, its pictures are still news that evening.
    const mineToo = { workspaceId, members: { some: { memberId } } };
    const [shows, rehearsals] = await Promise.all([
      this.prisma.space.findMany({
        where: { ...mineToo, eventAt: near },
        select: { id: true, eventAt: true },
      }),
      this.prisma.rehearsal.findMany({
        where: { space: mineToo, startsAt: near },
        select: {
          spaceId: true,
          startsAt: true,
          endsAt: true,
          fullCast: true,
          songIds: true,
        },
      }),
    ]);
    const called = rehearsals.map((r) => ({
      ...r,
      songs: parseStringArray(r.songIds),
    }));
    const songs = await this.prisma.spaceSong.findMany({
      where: {
        id: { in: called.flatMap((r) => (r.fullCast ? [] : r.songs)) },
      },
      select: { id: true, parts: true },
    });
    const mine = new Set(
      songs
        .filter((s) => partsOfMember(parseParts(s.parts), memberId).length > 0)
        .map((s) => s.id),
    );
    return [
      ...shows.map((s) => ({ spaceId: s.id, startsAt: s.eventAt.getTime() })),
      ...called
        .filter((r) => r.fullCast || r.songs.some((id) => mine.has(id)))
        .map((r) => ({
          spaceId: r.spaceId,
          startsAt: r.startsAt.getTime(),
          endsAt: r.endsAt.getTime(),
        })),
    ];
  }
}
