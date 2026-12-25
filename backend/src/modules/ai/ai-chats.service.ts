import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { z } from 'zod';
import { AccessService } from '../../common/access.service';
import { notFound } from '../../common/app-error';
import { AI_LIMITS, AI_OUTCOMES, AI_TOOLS } from '../../contracts/ai';
import type {
  AiConversationDto,
  AiHistoryDto,
  AiMessageDto,
  AiReportDto,
  AiReportReason,
  ReportAiMessageInput,
} from '../../contracts/ai';
import { DAY } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { AiConversation, AiProposal } from '../../generated/prisma/client';
import { RealtimeHub } from '../realtime/realtime.hub';
import { AiActiveRuns } from './ai-active-runs';
import { describeError } from './ai-client';
import { toProposalDto } from './ai-proposals.service';

const messagesSchema = z.array(
  z.object({
    id: z.string(),
    role: z.enum(['user', 'assistant']),
    text: z.string(),
    tools: z.array(
      z.object({
        id: z.string(),
        name: z.enum(AI_TOOLS),
        state: z.enum(['running', 'done', 'failed']),
      }),
    ),
    outcome: z.enum(AI_OUTCOMES).nullable(),
    createdAt: z.string(),
  }),
);
/** AiConversation.messages: what the person sees. Suggestions are rows of their own. */
export type StoredMessage = Omit<AiMessageDto, 'proposals'>;
export const parseMessages = (value: unknown): StoredMessage[] =>
  messagesSchema.parse(value);

/** AiRun.userId is only there for the daily and monthly limits, and no month is longer. */
const LIMIT_DAYS = 35;

const WITH_PROPOSALS = {
  proposals: { orderBy: { createdAt: 'asc' } },
} as const;

/** The stored chats of one person, what they reported, and how long all of it is kept. */
@Injectable()
export class AiChatsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('Ai');
  private purgeTimer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activeRuns: AiActiveRuns,
    private readonly hub: RealtimeHub,
  ) {}

  async latest(
    userId: string,
    workspaceId: string,
  ): Promise<AiConversationDto | null> {
    const { member } = await this.access.workspace(userId, workspaceId);
    const row = await this.prisma.aiConversation.findFirst({
      where: { memberId: member.id },
      include: WITH_PROPOSALS,
      orderBy: { updatedAt: 'desc' },
    });
    return row ? toConversationDto(row) : null;
  }

  async history(userId: string, workspaceId: string): Promise<AiHistoryDto> {
    const { member } = await this.access.workspace(userId, workspaceId);
    const rows = await this.prisma.aiConversation.findMany({
      where: { memberId: member.id },
      include: WITH_PROPOSALS,
      orderBy: { updatedAt: 'desc' },
    });
    return {
      exportedAt: new Date().toISOString(),
      chats: rows.map(toConversationDto),
    };
  }

  /** Deletes the words for good. What stays are counts; userId keeps them in the limits until purge(). */
  async deleteHistory(userId: string, workspaceId: string): Promise<void> {
    const { member } = await this.access.workspace(userId, workspaceId);
    const memberId = member.id;
    await this.activeRuns.stop(userId);
    await this.prisma.$transaction([
      this.prisma.aiConversation.deleteMany({ where: { memberId } }),
      this.prisma.aiRun.updateMany({
        where: { memberId },
        data: { memberId: null, reportText: null },
      }),
    ]);
  }

  async report(
    userId: string,
    workspaceId: string,
    input: ReportAiMessageInput,
  ): Promise<void> {
    const { member } = await this.access.workspace(userId, workspaceId);
    const chat = await this.prisma.aiConversation.findFirst({
      where: { id: input.conversationId, memberId: member.id },
    });
    const answer = chat
      ? parseMessages(chat.messages).find(
          (m) => m.id === input.messageId && m.role === 'assistant',
        )
      : undefined;
    if (!answer) throw notFound(because('ai/answer-gone'));
    await this.prisma.aiRun.updateMany({
      where: { messageId: answer.id, memberId: member.id },
      data: {
        reportReason: input.reason,
        reportText: input.includeText ? answer.text : null,
      },
    });
    this.hub.publish({ workspaceId, entity: 'workspace', action: 'updated' });
  }

  /** For club admins. Who reported it is not part of the list. */
  async reports(userId: string, workspaceId: string): Promise<AiReportDto[]> {
    await this.access.workspaceAdmin(userId, workspaceId);
    const rows = await this.prisma.aiRun.findMany({
      where: { workspaceId, reportReason: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({
      id: r.id,
      reason: r.reportReason as AiReportReason,
      text: r.reportText,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  onApplicationBootstrap(): void {
    const purge = () => {
      this.purge().catch((error: unknown) =>
        this.log.error(`Purge failed: ${describeError(error)}`),
      );
    };
    purge();
    this.purgeTimer = setInterval(purge, DAY).unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.purgeTimer);
  }

  /** Suggestions of a chat go with it. */
  async purge(now = Date.now()): Promise<void> {
    const before = (days: number) => ({ lt: new Date(now - days * DAY) });
    await this.prisma.$transaction([
      this.prisma.aiConversation.deleteMany({
        where: { updatedAt: before(AI_LIMITS.chatDays) },
      }),
      this.prisma.aiProposal.deleteMany({
        where: { status: 'pending', expiresAt: { lt: new Date(now) } },
      }),
      this.prisma.aiRun.updateMany({
        where: { createdAt: before(LIMIT_DAYS), userId: { not: null } },
        data: { userId: null },
      }),
      this.prisma.aiRun.deleteMany({
        where: { createdAt: before(AI_LIMITS.auditDays) },
      }),
    ]);
  }
}

function toConversationDto(
  row: AiConversation & { proposals: AiProposal[] },
): AiConversationDto {
  return {
    id: row.id,
    messages: parseMessages(row.messages).map((message) => ({
      ...message,
      proposals: row.proposals
        .filter((p) => p.messageId === message.id)
        .map(toProposalDto),
    })),
  };
}
