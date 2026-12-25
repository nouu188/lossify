import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AccessService } from '../../common/access.service';
import { notFound } from '../../common/app-error';
import { stripSongsFromRehearsals } from '../../common/data-cleanup';
import { lockSpace } from '../../common/db-locks';
import { assertRoom } from '../../common/limits';
import type { RequestContext } from '../../common/request-context';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import { LIMITS } from '../../contracts/api';
import type {
  FinalizeSongInput,
  LineupResultDto,
  LineupSection,
  MoveSongInput,
} from '../../contracts/api';
import {
  LogicError,
  addSection,
  deleteSection,
  insertSong,
  isFinalized,
  moveSection,
  moveSong,
  removeSong,
  renameSection,
} from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { RealtimeHub } from '../realtime/realtime.hub';
import { readLineup, writeLineup } from './lineup-store';

interface Computed {
  lineup: LineupSection[];
  /** Only set by unfinalize: rehearsals the song was taken out of. */
  removedFromRehearsals?: number;
}

/**
 * Lineup order and sections. Every change is an intent ("put song X at section S index i") applied to the
 * current server state inside one locked transaction, so concurrent moves never need a version.
 */
@Injectable()
export class LineupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
  ) {}

  finalize(
    ctx: RequestContext,
    spaceId: string,
    songId: string,
    input: FinalizeSongInput,
  ): Promise<LineupResultDto> {
    return this.mutate(ctx, spaceId, async (tx) => {
      await requireSong(tx, spaceId, songId);
      const lineup = insertSong(
        await readLineup(tx, spaceId),
        songId,
        input.sectionId,
        input.index,
      );
      return { lineup };
    });
  }

  unfinalize(
    ctx: RequestContext,
    spaceId: string,
    songId: string,
  ): Promise<LineupResultDto> {
    return this.mutate(ctx, spaceId, async (tx) => {
      await requireSong(tx, spaceId, songId);
      const current = await readLineup(tx, spaceId);
      if (!isFinalized(current, songId)) {
        throw new LogicError(
          'song/not-finalized',
          because('song/not-in-lineup'),
        );
      }
      const removedFromRehearsals = await stripSongsFromRehearsals(
        tx,
        spaceId,
        [songId],
      );
      return { lineup: removeSong(current, songId), removedFromRehearsals };
    });
  }

  move(
    ctx: RequestContext,
    spaceId: string,
    input: MoveSongInput,
  ): Promise<LineupResultDto> {
    return this.mutate(ctx, spaceId, async (tx) => ({
      lineup: moveSong(
        await readLineup(tx, spaceId),
        input.songId,
        input.sectionId,
        input.index,
      ),
    }));
  }

  createSection(
    ctx: RequestContext,
    spaceId: string,
    name: string,
  ): Promise<LineupResultDto> {
    return this.mutate(ctx, spaceId, async (tx) => {
      const lineup = addSection(
        await readLineup(tx, spaceId),
        randomUUID(),
        name,
      );
      assertRoom(
        lineup.length,
        LIMITS.sectionsPerShow,
        because('section/max', { max: LIMITS.sectionsPerShow }),
      );
      return { lineup };
    });
  }

  renameSection(
    ctx: RequestContext,
    spaceId: string,
    sectionId: string,
    name: string,
  ): Promise<LineupResultDto> {
    return this.mutate(ctx, spaceId, async (tx) => ({
      lineup: renameSection(await readLineup(tx, spaceId), sectionId, name),
    }));
  }

  moveSection(
    ctx: RequestContext,
    spaceId: string,
    sectionId: string,
    index: number,
  ): Promise<LineupResultDto> {
    return this.mutate(ctx, spaceId, async (tx) => ({
      lineup: moveSection(await readLineup(tx, spaceId), sectionId, index),
    }));
  }

  deleteSection(
    ctx: RequestContext,
    spaceId: string,
    sectionId: string,
  ): Promise<LineupResultDto> {
    return this.mutate(ctx, spaceId, async (tx) => ({
      lineup: deleteSection(await readLineup(tx, spaceId), sectionId),
    }));
  }

  /**
   * Manager-only lineup write: check the role, lock the show, compute the next lineup with logic.ts inside
   * the transaction, store it, and publish only after the commit.
   */
  private async mutate(
    ctx: RequestContext,
    spaceId: string,
    compute: (tx: Tx) => Promise<Computed>,
  ): Promise<LineupResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const result = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const computed = await compute(tx);
      await writeLineup(tx, spaceId, computed.lineup);
      return computed;
    });

    const base = {
      workspaceId: access.space.workspaceId,
      spaceId,
      origin: ctx.clientId,
    };
    this.hub.publish({ ...base, entity: 'lineup', action: 'changed' });
    if ((result.removedFromRehearsals ?? 0) > 0) {
      this.hub.publish({ ...base, entity: 'rehearsals', action: 'changed' });
      this.hub.publish({
        ...base,
        entity: 'rehearsal-polls',
        action: 'changed',
      });
    }
    return {
      lineup: result.lineup,
      ...(result.removedFromRehearsals !== undefined
        ? { removedFromRehearsals: result.removedFromRehearsals }
        : {}),
    };
  }
}

/** The song row must exist in this show (404 otherwise). */
async function requireSong(
  tx: Tx,
  spaceId: string,
  songId: string,
): Promise<void> {
  const song = await tx.spaceSong.findFirst({
    where: { id: songId, spaceId },
    select: { id: true },
  });
  if (!song) throw notFound(because('song/not-here'));
}
