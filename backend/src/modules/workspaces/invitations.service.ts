import { Injectable } from '@nestjs/common';
import { notFound } from '../../common/app-error';
import { deleteMembers } from '../../common/data-cleanup';
import { lockMember } from '../../common/db-locks';
import { takePlace, waitingFor } from '../../common/invitations';
import { toMembershipDto } from '../../common/mappers';
import type { RequestContext, Viewer } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import type { MembershipDto } from '../../contracts/api';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import { RealtimeHub } from '../realtime/realtime.hub';
import { publishGone, publishJoined } from './publish-member';

/** Somebody added this person's address to a club. Only their own yes makes them a member. */
@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /** A second yes, from a double click or another tab, gets the same answer and changes nothing. */
  async accept(ctx: RequestContext, id: string): Promise<MembershipDto> {
    const { viewer } = ctx;
    const { member, shows } = await this.prisma.$transaction(async (tx) => {
      await lockMember(tx, id);
      const mine = await tx.member.findFirst({
        where: { id, userId: viewer.userId },
        include: { workspace: true },
      });
      if (mine) return { member: mine, shows: null };
      await this.waiting(tx, viewer, id);
      const member = await takePlace(tx, viewer, id, 'email');
      return { member, shows: member.spaces };
    });
    if (shows)
      publishJoined(this.hub, ctx, member.workspaceId, [member.id], shows);
    return toMembershipDto(this.prisma, member, member.workspace);
  }

  /**
   * The person leaves the club's list and every show and part they were given. Nobody is told, so the history has no
   * line about it.
   */
  async decline(ctx: RequestContext, id: string): Promise<void> {
    const { workspaceId, left } = await this.prisma.$transaction(async (tx) => {
      await lockMember(tx, id);
      const { workspaceId } = await this.waiting(tx, ctx.viewer, id);
      const left = await deleteMembers(tx, [id]);
      // Made with `yarn club:create` for this person alone: without them nobody could ever open it.
      if ((await tx.member.count({ where: { workspaceId } })) === 0)
        await tx.workspace.delete({ where: { id: workspaceId } });
      return { workspaceId, left };
    });
    this.undo.forget({ memberId: id });
    publishGone(this.hub, ctx, workspaceId, [id], left);
  }

  /** 404 also when the club took the invitation back. */
  private async waiting(tx: Tx, viewer: Viewer, id: string) {
    const invitation = await tx.member.findFirst({
      where: { id, ...waitingFor(viewer) },
      select: { workspaceId: true },
    });
    if (!invitation) throw notFound(because('invite/closed'));
    return invitation;
  }
}
