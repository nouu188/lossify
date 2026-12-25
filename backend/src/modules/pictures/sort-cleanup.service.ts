import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { BackgroundJobs } from '../../common/background-jobs';
import { parseStringArray } from '../../common/json-columns';
import { MINUTE } from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import { SortLooks } from './sort-looks';
import { LEASE_MS } from './sort-portions';
import { FREE } from './sort-rows';

const FORGET_EVERY = 10 * MINUTE;

/** Forgets who looked at which pictures, and what no undo can bring back any more. */
@Injectable()
export class SortCleanupService implements OnApplicationBootstrap {
  constructor(
    private readonly prisma: PrismaService,
    private readonly looks: SortLooks,
    private readonly jobs: BackgroundJobs,
  ) {}

  onApplicationBootstrap(): void {
    this.jobs.every(
      FORGET_EVERY,
      'Forgetting who sorted pictures',
      () => this.forgetPeople(),
      async () => {
        await this.forgetAlbums();
        await this.forgetPeople();
      },
    );
  }

  /** In all shows: whose half hour is over does not stay written down. */
  async forgetPeople(now = Date.now()): Promise<void> {
    this.looks.forgetOldWalks();
    const before = new Date(now - LEASE_MS);
    await this.prisma.picturePortion.updateMany({
      where: {
        OR: [
          { answeredAt: { lt: before } },
          { answeredAt: null, takenAt: { lt: before } },
        ],
      },
      data: FREE,
    });
  }

  /**
   * Only at the start: nothing can be undone then, so an album that is not there does not come back. A sorting without any
   * goes too.
   */
  async forgetAlbums(): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const albums = await tx.pictureAlbum.findMany({ select: { id: true } });
      const there = new Set(albums.map((album) => album.id));
      const portions = await tx.picturePortion.findMany({
        select: { albumId: true },
        distinct: ['albumId'],
      });
      const gone = portions
        .map((portion) => portion.albumId)
        .filter((id) => !there.has(id));
      await tx.picturePortion.deleteMany({ where: { albumId: { in: gone } } });
      const sorts = await tx.pictureSort.findMany();
      const empty = sorts
        .filter(
          ({ albumIds }) =>
            !parseStringArray(albumIds).some((id) => there.has(id)),
        )
        .map((sort) => sort.spaceId);
      await tx.pictureSort.deleteMany({ where: { spaceId: { in: empty } } });
    });
  }
}
