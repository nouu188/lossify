import { Inject, Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import { AppError, forbidden, notFound } from '../../common/app-error';
import { recordEvent } from '../../common/club-history';
import { countFromNow } from '../../common/data-cleanup';
import { lockClub, lockUser } from '../../common/db-locks';
import { asJson } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import { toMembershipDto } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { logSecurity } from '../../common/security-log';
import { textsFor } from '../../common/texts';
import { UndoMemory } from '../../common/undo-memory';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import type { CreateWorkspaceInput, MembershipDto } from '../../contracts/api';
import { DAY } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import { RealtimeHub } from '../realtime/realtime.hub';

/** Clubs that people start in the app, and how one ends. */
@Injectable()
export class ClubsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** For somebody without a club, who becomes its first admin. Lossify AI needs `yarn club:ai` first. */
  async start(
    ctx: RequestContext,
    input: CreateWorkspaceInput,
  ): Promise<MembershipDto> {
    if (this.env.CLUB_SIGN_UP !== 'open') {
      throw forbidden(because('club/closed'));
    }
    const { userId, email } = ctx.viewer;
    const { member, workspace } = await this.prisma.$transaction(async (tx) => {
      // Read in here, so that two requests at the same moment do not make two clubs.
      await lockUser(tx, userId);
      if ((await tx.member.count({ where: { userId } })) > 0) {
        throw new AppError(
          409,
          'workspace/already-in',
          because('club/already-in'),
        );
      }
      await this.assertServerHasRoom(tx);
      const founder = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { language: true },
      });
      const texts = textsFor(input.language ?? founder.language);
      const { members, ...workspace } = await tx.workspace.create({
        data: {
          name: input.name,
          timezone: input.timezone,
          parts: asJson(texts.firstParts),
          members: {
            create: {
              userId,
              email,
              role: 'admin',
              capabilities: asJson([]),
              joinedAt: new Date(),
            },
          },
        },
        include: { members: true },
      });
      await recordEvent(tx, {
        workspaceId: workspace.id,
        kind: 'club-started',
        actor: ctx.viewer,
      });
      return { member: members[0], workspace };
    });
    logSecurity('club-started', {
      userId,
      targetId: workspace.id,
      traceId: ctx.traceId,
    });
    return toMembershipDto(this.prisma, member, workspace);
  }

  /**
   * Only for the last person in it: nobody else may lose their shows. Whoever was invited by email and never
   * signed in has nothing to lose. Everything of the club goes with it.
   */
  async remove(ctx: RequestContext, workspaceId: string): Promise<void> {
    const { userId } = ctx.viewer;
    const { member } = await this.access.workspaceAdmin(userId, workspaceId);
    await this.prisma.$transaction(async (tx) => {
      // Counted in here: whoever joins at the same moment is seen now, or finds no club any more.
      await lockClub(tx, workspaceId);
      const people = await tx.member.findMany({
        where: { workspaceId, userId: { not: null } },
        select: { id: true },
      });
      if (!people.some((p) => p.id === member.id)) throw notFound();
      if (people.length > 1) {
        throw new AppError(
          409,
          'workspace/not-empty',
          because('club/not-empty'),
        );
      }
      await tx.workspace.delete({ where: { id: workspaceId } });
      await countFromNow(tx, userId);
    });
    this.undo.forget({ workspaceId });
    this.hub.publish({
      workspaceId,
      entity: 'workspace',
      action: 'deleted',
      origin: ctx.clientId,
    });
    this.hub.disconnectMember(member.id);
    logSecurity('club-deleted', {
      userId,
      targetId: workspaceId,
      traceId: ctx.traceId,
    });
  }

  /** Against floods. The answers do not say anything about other clubs. */
  private async assertServerHasRoom(tx: Tx): Promise<void> {
    assertRoom(
      (await tx.workspace.count()) + 1,
      this.env.CLUBS_MAX,
      because('club/no-room'),
    );
    const recent = await tx.workspace.count({
      where: { createdAt: { gt: new Date(Date.now() - DAY) } },
    });
    assertRoom(
      recent + 1,
      this.env.CLUBS_PER_DAY,
      because('club/no-more-today'),
    );
  }
}
