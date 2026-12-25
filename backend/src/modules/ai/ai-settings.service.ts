import { Inject, Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { WorkspaceAccess } from '../../common/access.service';
import { AppError } from '../../common/app-error';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { AI_CONSENT_VERSION } from '../../contracts/ai';
import type {
  AiOutcome,
  AiStatusDto,
  UpdateMyAiInput,
} from '../../contracts/ai';
import { todayYmd, zonedToInstant } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { AiConsent } from '../../generated/prisma/client';
import { AiActiveRuns } from './ai-active-runs';
import { AI_CLIENT } from './ai-client';
import type { AiClient } from './ai-client';

/** Nobody can use up the month for the rest of the club. */
const SHARE_PER_PERSON = 0.2;

/** Who may use the AI and how much: server key, `yarn club:ai`, club switch, personal agreement, daily and monthly limits. */
@Injectable()
export class AiSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activeRuns: AiActiveRuns,
    @Inject(ENV) private readonly env: Env,
    @Inject(AI_CLIENT) private readonly client: AiClient,
  ) {}

  async status(userId: string, workspaceId: string): Promise<AiStatusDto> {
    const access = await this.access.workspace(userId, workspaceId);
    const consent = await this.consent(access.member.id);
    const { aiExcluded } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { aiExcluded: true },
    });
    const configured = this.client !== null && access.workspace.aiAllowed;
    return {
      configured,
      enabled: access.workspace.aiEnabled,
      consentedAt: consent?.grantedAt.toISOString() ?? null,
      excluded: aiExcluded,
      model: configured ? this.env.AI_MODEL : null,
      messagesLeftToday: await this.messagesLeft(access),
    };
  }

  async updateMine(
    userId: string,
    workspaceId: string,
    input: UpdateMyAiInput,
  ): Promise<AiStatusDto> {
    const { member } = await this.access.workspace(userId, workspaceId);
    await this.prisma.$transaction(async (tx) => {
      if (input.excluded !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: { aiExcluded: input.excluded },
        });
      }
      const open = { memberId: member.id, withdrawnAt: null };
      if (input.consent === false) {
        await tx.aiConsent.updateMany({
          where: open,
          data: { withdrawnAt: new Date() },
        });
      }
      if (input.consent === true) {
        const current = { ...open, textVersion: AI_CONSENT_VERSION };
        if ((await tx.aiConsent.count({ where: current })) === 0) {
          await tx.aiConsent.create({
            data: { memberId: member.id, textVersion: AI_CONSENT_VERSION },
          });
        }
      }
    });
    if (input.consent === false) await this.activeRuns.stop(userId);
    return this.status(userId, workspaceId);
  }

  /** Everything that must be true before a word goes to the model. */
  async assertMayRun(access: WorkspaceAccess): Promise<void> {
    if (!this.client) {
      throw new AppError(503, 'ai/unavailable', because('ai/not-on-server'));
    }
    if (!access.workspace.aiAllowed) {
      throw new AppError(403, 'ai/unavailable', because('ai/not-for-club'));
    }
    if (!access.workspace.aiEnabled) {
      throw new AppError(403, 'ai/unavailable', because('ai/off'));
    }
    if (!(await this.consent(access.member.id))) {
      throw new AppError(403, 'ai/consent-required', because('ai/consent'));
    }
    if ((await this.messagesLeft(access)) === 0) {
      throw new AppError(
        429,
        'ai/limit-reached',
        because('ai/max-today', { max: this.env.AI_DAILY_MESSAGES }),
      );
    }
    const budget = this.env.AI_MONTHLY_TOKENS;
    if ((await this.tokensThisMonth()) >= budget) {
      throw new AppError(503, 'ai/unavailable', because('ai/budget'));
    }
    const { userId } = access.member;
    const own = await this.tokensThisMonth({ userId });
    if (own >= budget * SHARE_PER_PERSON) {
      const nextMonth = startOfMonth(1).getTime();
      throw new AppError(
        429,
        'ai/limit-reached',
        because('ai/share', {
          from: todayYmd(access.workspace.timezone, nextMonth),
        }),
      );
    }
  }

  /** Counted by account: leaving, joining again or deleting the history gives nothing back. */
  async messagesLeft({ workspace, member }: WorkspaceAccess): Promise<number> {
    const day = todayYmd(workspace.timezone);
    const sent = await this.prisma.aiRun.count({
      where: {
        userId: member.userId,
        createdAt: { gte: zonedToInstant(day, '00:00', workspace.timezone) },
        // The provider was full or out of credit: not the person's message to lose.
        outcome: { notIn: ['busy', 'spend-limit'] satisfies AiOutcome[] },
      },
    });
    return Math.max(0, this.env.AI_DAILY_MESSAGES - sent);
  }

  /** How much of the server's allowance for this month one club has used, 0 to 1. */
  async shareOfMonth(workspaceId: string): Promise<number> {
    const used = await this.tokensThisMonth({ workspaceId });
    return Math.min(1, used / this.env.AI_MONTHLY_TOKENS);
  }

  /** The agreement to the current text, unless it was withdrawn. */
  private consent(memberId: string): Promise<AiConsent | null> {
    return this.prisma.aiConsent.findFirst({
      where: { memberId, textVersion: AI_CONSENT_VERSION, withdrawnAt: null },
    });
  }

  /** Of the whole server, one person or one club. Tokens read from the cache are not counted. */
  private async tokensThisMonth(
    by: { userId?: string | null; workspaceId?: string } = {},
  ): Promise<number> {
    const { _sum } = await this.prisma.aiRun.aggregate({
      where: { ...by, createdAt: { gte: startOfMonth() } },
      _sum: { inputTokens: true, outputTokens: true },
    });
    return (_sum.inputTokens ?? 0) + (_sum.outputTokens ?? 0);
  }
}

/** Of this calendar month in UTC, or of a later one. */
function startOfMonth(ahead = 0): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + ahead, 1));
}
