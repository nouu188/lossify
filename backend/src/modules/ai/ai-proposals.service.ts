import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AccessService } from '../../common/access.service';
import { AppError, notFound } from '../../common/app-error';
import { asJson, parseLineup } from '../../common/json-columns';
import { SONG_INCLUDE, toSongDto } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { AI_LIMITS } from '../../contracts/ai';
import type { AiProposalDto, AiProposalKind } from '../../contracts/ai';
import {
  createRehearsalSchema,
  createSongSchema,
  idSchema,
  moveSongSchema,
  updateSongSchema,
} from '../../contracts/api';
import type { LineupSection, UpdateSongInput } from '../../contracts/api';
import { LogicError, MINUTE, isFinalized } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import type { Because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Db } from '../../database/prisma.service';
import type { AiProposal } from '../../generated/prisma/client';
import { LineupService } from '../lineup/lineup.service';
import { SongsService } from '../lineup/songs.service';
import { RehearsalsService } from '../scheduling/rehearsals.service';

const songEdit = { songId: idSchema, version: z.number().int() };

/** AiProposal.args: exactly what applying does, plus the state of the show it was made for. */
const changeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('song'), input: createSongSchema }),
  z.object({
    kind: z.literal('move'),
    lineup: z.string(),
    input: moveSongSchema,
  }),
  z.object({
    kind: z.literal('part'),
    ...songEdit,
    parts: updateSongSchema.shape.parts,
  }),
  z.object({
    kind: z.literal('key'),
    ...songEdit,
    tone: updateSongSchema.shape.tone,
    toneChange: updateSongSchema.shape.toneChange,
  }),
  z.object({ kind: z.literal('rehearsal'), input: createRehearsalSchema }),
]);
export type ProposalChange = z.infer<typeof changeSchema>;

export type ProposalPreview = Pick<
  AiProposalDto,
  'title' | 'changes' | 'warnings'
>;

/** Equal as long as nobody touched the running order. */
export const lineupMark = (lineup: LineupSection[]): string =>
  createHash('sha256').update(JSON.stringify(lineup)).digest('hex');

export function toProposalDto(row: AiProposal): AiProposalDto {
  const expired = row.status === 'pending' && row.expiresAt <= new Date();
  return {
    id: row.id,
    kind: row.kind as AiProposalKind,
    spaceId: row.spaceId,
    ...(row.preview as unknown as ProposalPreview),
    status: expired ? 'expired' : (row.status as AiProposalDto['status']),
    expiresAt: row.expiresAt.toISOString(),
  };
}

const closed = (why: Because) => new AppError(409, 'ai/proposal-closed', why);

const CLOSED_BECAUSE: Record<AiProposalDto['status'], Because> = {
  pending: because('ai/applying'),
  applied: because('ai/applied'),
  discarded: because('ai/closed'),
  expired: because('ai/expired', { wait: AI_LIMITS.proposalMinutes }),
};

/**
 * Suggestions of the AI. It only fills in the row; a person applies it later, with their own permissions,
 * through the same service method as every other screen.
 */
@Injectable()
export class AiProposalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly songs: SongsService,
    private readonly lineup: LineupService,
    private readonly rehearsals: RehearsalsService,
  ) {}

  async create(
    answer: { conversationId: string; messageId: string },
    spaceId: string,
    change: ProposalChange,
    preview: ProposalPreview,
  ): Promise<AiProposalDto> {
    const row = await this.prisma.aiProposal.create({
      data: {
        conversationId: answer.conversationId,
        messageId: answer.messageId,
        spaceId,
        kind: change.kind,
        args: asJson(change),
        preview: asJson(preview),
        expiresAt: new Date(Date.now() + AI_LIMITS.proposalMinutes * MINUTE),
      },
    });
    return toProposalDto(row);
  }

  async apply(
    ctx: RequestContext,
    workspaceId: string,
    proposalId: string,
  ): Promise<AiProposalDto> {
    const row = await this.mine(ctx.viewer.userId, workspaceId, proposalId);
    const change = changeSchema.parse(row.args);
    // Before the row is claimed, so that a missing permission leaves the suggestion open.
    if (change.kind === 'song' || change.kind === 'key')
      await this.access.space(ctx.viewer.userId, row.spaceId);
    else await this.access.spaceManager(ctx.viewer.userId, row.spaceId);

    // Two clicks: only one of them finds the row pending.
    const claimed = await this.prisma.aiProposal.updateMany({
      where: { id: row.id, status: 'pending', expiresAt: { gt: new Date() } },
      data: { status: 'applied' },
    });
    if (claimed.count === 0) {
      const now = await this.mine(ctx.viewer.userId, workspaceId, proposalId);
      throw closed(CLOSED_BECAUSE[toProposalDto(now).status]);
    }

    try {
      await this.write(ctx, row.spaceId, change);
    } catch (error) {
      const outdated = isOutdated(error);
      await this.prisma.aiProposal.updateMany({
        where: { id: row.id },
        data: { status: outdated ? 'discarded' : 'pending' },
      });
      await syncRunProposals(this.prisma, row.messageId);
      if (outdated) throw closed(outdatedBecause(error));
      throw error;
    }
    await syncRunProposals(this.prisma, row.messageId);
    return toProposalDto({ ...row, status: 'applied' });
  }

  async discard(
    userId: string,
    workspaceId: string,
    proposalId: string,
  ): Promise<AiProposalDto> {
    const row = await this.mine(userId, workspaceId, proposalId);
    const open = { id: row.id, status: { not: 'applied' } };
    const { count } = await this.prisma.aiProposal.updateMany({
      where: open,
      data: { status: 'discarded' },
    });
    if (count === 0) throw closed(CLOSED_BECAUSE.applied);
    await syncRunProposals(this.prisma, row.messageId);
    return toProposalDto({ ...row, status: 'discarded' });
  }

  private async mine(
    userId: string,
    workspaceId: string,
    proposalId: string,
  ): Promise<AiProposal> {
    const { member } = await this.access.workspace(userId, workspaceId);
    const row = await this.prisma.aiProposal.findFirst({
      where: { id: proposalId, conversation: { memberId: member.id } },
    });
    if (!row) throw notFound(because('ai/suggestion-gone'));
    return row;
  }

  private async write(
    ctx: RequestContext,
    spaceId: string,
    change: ProposalChange,
  ): Promise<void> {
    switch (change.kind) {
      case 'song':
        await this.songs.create(ctx, spaceId, change.input);
        return;
      case 'move': {
        const space = await this.prisma.space.findUniqueOrThrow({
          where: { id: spaceId },
          select: { lineup: true },
        });
        const lineup = parseLineup(space.lineup);
        if (lineupMark(lineup) !== change.lineup) throw new Outdated();
        const { songId, sectionId, index } = change.input;
        if (isFinalized(lineup, songId))
          await this.lineup.move(ctx, spaceId, change.input);
        else
          await this.lineup.finalize(ctx, spaceId, songId, {
            sectionId,
            index,
          });
        return;
      }
      case 'part': {
        const song = await this.currentSong(spaceId, change);
        await this.songs.update(ctx, spaceId, song.id, {
          ...song,
          parts: change.parts,
        });
        return;
      }
      case 'key': {
        const song = await this.currentSong(spaceId, change);
        await this.songs.update(ctx, spaceId, song.id, {
          ...song,
          tone: change.tone,
          toneChange: change.toneChange,
        });
        return;
      }
      case 'rehearsal':
        await this.rehearsals.create(
          ctx.viewer.userId,
          spaceId,
          change.input,
          ctx,
        );
    }
  }

  /**
   * The song as it was when the suggestion was made, ready to be written back with one thing changed.
   * SongsService checks the version again when it writes.
   */
  private async currentSong(
    spaceId: string,
    { songId, version }: { songId: string; version: number },
  ): Promise<UpdateSongInput & { id: string }> {
    const row = await this.prisma.spaceSong.findFirst({
      where: { id: songId, spaceId, version },
      include: SONG_INCLUDE,
    });
    if (!row) throw new Outdated();
    // Without the cover: the one in the dto can be a default that nobody chose.
    return { ...toSongDto(row), cover: undefined };
  }
}

/** The show is no longer the one the suggestion was made for. */
class Outdated extends Error {}

/** The services refuse a change that no longer fits with 404, 409 or 422. 403 and crashes are not that. */
const isOutdated = (error: unknown): boolean =>
  error instanceof Outdated ||
  error instanceof LogicError ||
  (error instanceof AppError && [404, 409, 422].includes(error.status));

function outdatedBecause(error: unknown): Because {
  if (error instanceof AppError) {
    if (error.code === 'song/duplicate') return because('ai/song-exists');
    if (error.code === 'rehearsal/duplicate')
      return because('rehearsal/exists');
    if (error.code === 'limit/reached') return error.because;
  }
  return because('ai/show-changed');
}

/** Copies what the person decided into the audit row, which outlives the suggestion itself. */
export async function syncRunProposals(
  db: Db,
  messageId: string,
): Promise<void> {
  const proposals = await db.aiProposal.findMany({
    where: { messageId },
    select: { kind: true, spaceId: true, status: true },
    orderBy: { createdAt: 'asc' },
  });
  await db.aiRun.updateMany({
    where: { messageId },
    data: { proposals: asJson(proposals) },
  });
}
