import { Injectable } from '@nestjs/common';
import { AccessService, choseParts } from '../../common/access.service';
import { AppError, forbidden, notFound } from '../../common/app-error';
import { endAiChats } from '../../common/ai-chats';
import { recordEvent } from '../../common/club-history';
import {
  countFromNow,
  deleteMembers,
  deleteTakesOutsideShows,
  lowerInvitationsOf,
} from '../../common/data-cleanup';
import type { Lowered } from '../../common/data-cleanup';
import { lockMember } from '../../common/db-locks';
import { keepFromAsking } from '../../common/join-requests';
import { asJson } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import { MEMBER_INCLUDE, toMemberDto } from '../../common/mappers';
import type { MemberRow } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { logSecurity } from '../../common/security-log';
import { UndoMemory } from '../../common/undo-memory';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import type { Member } from '../../generated/prisma/client';
import { LIMITS } from '../../contracts/api';
import { todayYmd, zonedToInstant } from '../../contracts/logic';
import type {
  AddMembersByEmailInput,
  AddMembersResultDto,
  ListedMemberDto,
  MemberDto,
  TakeBackInput,
  TakeBackResultDto,
  UpdateMemberInput,
} from '../../contracts/api';
import { because } from '../../contracts/problems';
import { RealtimeHub } from '../realtime/realtime.hub';
import { publishGone } from './publish-member';
import { turnOffInvite } from './workspaces.service';

/**
 * The columns for the parts of `person`, as they are until now. A list that somebody else wrote says so until the person
 * saves their own, and whether they had chosen the one before it.
 */
export function chosenParts(
  capabilities: string[],
  person: Parameters<typeof choseParts>[0] & { id: string },
  writer: { id: string; name: string },
) {
  const isOwn = writer.id === person.id;
  const isMarked = !isOwn && capabilities.length > 0;
  return {
    capabilities: asJson(capabilities),
    partsById: isMarked ? writer.id : null,
    partsByName: isMarked ? writer.name : null,
    partsCorrected: !isOwn && choseParts(person),
  };
}

function logLowered(
  by: { userId: string; traceId: string },
  lowered: Lowered,
): void {
  for (const { memberId: targetId, spaceId } of lowered)
    logSecurity(spaceId ? 'show-role-changed' : 'role-changed', {
      ...by,
      targetId,
      spaceId,
    });
}

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /**
   * Show admins need the names to add people; only club admins see everybody's email. Who is in which show: only for
   * shows that the caller can open anyway.
   */
  async list(userId: string, workspaceId: string): Promise<ListedMemberDto[]> {
    const access = await this.access.memberList(userId, workspaceId);
    const { timezone } = access.workspace;
    const visible = access.isAdmin
      ? {}
      : { members: { some: { memberId: access.member.id } } };
    const rows = await this.prisma.member.findMany({
      where: { workspaceId },
      include: {
        ...MEMBER_INCLUDE,
        spaces: {
          where: {
            space: {
              eventAt: {
                gte: zonedToInstant(todayYmd(timezone), '00:00', timezone),
              },
              ...visible,
            },
          },
          select: { spaceId: true },
        },
      },
    });
    return rows
      .map((m) => ({
        ...toMemberDto(m, {
          showEmail: access.isAdmin || m.id === access.member.id,
        }),
        showIds: m.spaces.map((s) => s.spaceId),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  /**
   * Invites people by email, for everybody who may invite. Addresses that are in the club already are skipped. Never
   * look here whether somebody has an account: the answer, and the time it takes, must not tell.
   */
  async addByEmail(
    ctx: RequestContext,
    workspaceId: string,
    input: AddMembersByEmailInput,
  ): Promise<AddMembersResultDto> {
    const access = await this.access.inviter(ctx.viewer.userId, workspaceId);
    const emails = [...new Set(input.emails)];
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.member.findMany({
        where: { workspaceId, email: { in: emails } },
        select: { email: true, userId: true },
      });
      const known = new Set(existing.map((m) => m.email));
      const toAdd = emails.filter((e) => !known.has(e));
      if (toAdd.length > 0) {
        const members = await tx.member.count({ where: { workspaceId } });
        assertRoom(
          members + toAdd.length,
          LIMITS.membersPerClub,
          because('club/max-people', { max: LIMITS.membersPerClub }),
        );
        // One person who only runs a show cannot fill the club with addresses.
        if (!access.isAdmin) {
          const open = await tx.member.count({
            where: { workspaceId, userId: null, invitedById: access.member.id },
          });
          assertRoom(
            open + toAdd.length,
            LIMITS.openInvitesPerCoordinator,
            because('club/max-invited', {
              max: LIMITS.openInvitesPerCoordinator,
            }),
          );
        }
      }
      const added: MemberRow[] = [];
      for (const email of toAdd)
        added.push(
          await tx.member.create({
            data: {
              workspaceId,
              email,
              role: 'member',
              capabilities: asJson([]),
              invitedById: access.member.id,
            },
            include: MEMBER_INCLUDE,
          }),
        );
      if (added.length > 0) {
        await recordEvent(tx, {
          workspaceId,
          kind: 'members-added',
          actor: ctx.viewer,
          count: added.length,
        });
      }
      const skipped = existing.map(({ email, userId }) => ({
        email,
        reason: userId
          ? ('already-member' as const)
          : ('already-invited' as const),
      }));
      return { added, skipped };
    });

    if (result.added.length > 0) {
      this.hub.publish({
        workspaceId,
        entity: 'members',
        action: 'created',
        ids: result.added.map((m) => m.id),
        origin: ctx.clientId,
      });
    }
    return {
      added: result.added.map((m) =>
        toMemberDto(m, { showEmail: access.isAdmin }),
      ),
      skipped: result.skipped,
    };
  }

  /** Club admins change anyone; a member may change only their own capabilities. Nobody changes their own role. */
  async update(
    ctx: RequestContext,
    workspaceId: string,
    memberId: string,
    input: UpdateMemberInput,
  ): Promise<MemberDto> {
    const access = await this.access.workspace(ctx.viewer.userId, workspaceId);
    const isSelf = access.member.id === memberId;
    if (isSelf) {
      if (input.role !== undefined) {
        throw forbidden(because('club/own-role'));
      }
    } else if (!access.isAdmin) {
      throw forbidden(because('club/only-admins'));
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockMember(tx, memberId);
      const current = await tx.member.findFirst({
        where: { id: memberId, workspaceId },
        include: MEMBER_INCLUDE,
      });
      if (!current) throw notFound();
      if (
        input.role === 'member' &&
        current.role === 'admin' &&
        current.userId
      ) {
        await this.assertNotLastAdmin(tx, workspaceId);
      }
      const updated = await tx.member.update({
        where: { id: memberId },
        data: {
          role: input.role,
          ...(input.capabilities &&
            chosenParts(input.capabilities, current, {
              id: access.member.id,
              name: ctx.viewer.name,
            })),
        },
        include: MEMBER_INCLUDE,
      });
      const roleChanged = updated.role !== current.role;
      if (roleChanged) {
        await recordEvent(tx, {
          workspaceId,
          kind: updated.role === 'admin' ? 'admin-added' : 'admin-removed',
          actor: ctx.viewer,
          person: updated,
        });
      }
      let songSpaces: string[] = [];
      let lowered: Lowered = [];
      if (roleChanged && updated.role === 'member') {
        await endAiChats(tx, [memberId]);
        songSpaces = await deleteTakesOutsideShows(tx, memberId);
        const runs = await tx.spaceMember.findMany({
          where: { memberId, role: 'admin' },
          select: { spaceId: true },
        });
        const stillRun = runs.map((r) => r.spaceId);
        lowered = await lowerInvitationsOf(tx, [memberId], stillRun);
      }
      return { member: updated, roleChanged, songSpaces, lowered };
    });

    this.hub.publish({
      workspaceId,
      entity: 'members',
      action: 'updated',
      ids: [memberId],
      origin: ctx.clientId,
    });
    for (const spaceId of outcome.songSpaces)
      this.hub.publish({
        workspaceId,
        spaceId,
        entity: 'songs',
        action: 'changed',
        origin: ctx.clientId,
      });
    for (const spaceId of new Set(
      outcome.lowered.flatMap((l) => l.spaceId ?? []),
    ))
      this.hub.publish({
        workspaceId,
        spaceId,
        entity: 'space-members',
        action: 'updated',
        origin: ctx.clientId,
      });
    if (outcome.roleChanged) {
      this.hub.disconnectMember(memberId);
      const by = { userId: ctx.viewer.userId, traceId: ctx.traceId };
      const targetId = outcome.member.userId ?? memberId;
      logSecurity('role-changed', { ...by, targetId });
      logLowered(by, outcome.lowered);
    }
    return toMemberDto(outcome.member, { showEmail: true });
  }

  /**
   * Removes a person from the club (admin) or leaves it (self). Strips them from every show's parts.
   * Somebody who is removed knows the invite link, so it stops working; an admin can make a new one. The link for asking
   * to join stays as it is, but they cannot use it for a while. Their open invitations stay, without the role of an admin.
   */
  async remove(
    ctx: RequestContext,
    workspaceId: string,
    memberId: string,
  ): Promise<void> {
    const access = await this.access.workspace(ctx.viewer.userId, workspaceId);
    const isSelf = access.member.id === memberId;
    if (!isSelf && !access.isAdmin) {
      throw forbidden(because('club/only-admins'));
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockMember(tx, memberId);
      const target = await tx.member.findFirst({
        where: { id: memberId, workspaceId },
        include: MEMBER_INCLUDE,
      });
      if (!target) throw notFound();
      if (target.role === 'admin' && target.userId) {
        await this.assertNotLastAdmin(tx, workspaceId);
      }
      const memberIds = [memberId, ...(await this.openInvitesOf(tx, target))];
      const left = await deleteMembers(tx, memberIds);
      if (target.userId) await countFromNow(tx, target.userId);
      await recordEvent(tx, {
        workspaceId,
        actor: ctx.viewer,
        ...(isSelf
          ? { kind: 'member-left' }
          : target.userId
            ? { kind: 'member-removed', person: target }
            : { kind: 'invitations-taken-back', count: 1 }),
      });
      let inviteOff = false;
      if (!isSelf && target.userId) {
        await keepFromAsking(tx, workspaceId, target.userId);
        inviteOff = await turnOffInvite(tx, workspaceId, ctx.viewer);
      }
      return {
        memberIds,
        left,
        inviteOff,
        targetId: target.userId ?? memberId,
      };
    });
    for (const id of outcome.memberIds) this.undo.forget({ memberId: id });

    publishGone(this.hub, ctx, workspaceId, [memberId], outcome.left);
    if (outcome.inviteOff) {
      this.hub.publish({
        workspaceId,
        entity: 'workspace',
        action: 'updated',
        origin: ctx.clientId,
      });
    }
    this.hub.disconnectMember(memberId);
    const facts = { userId: ctx.viewer.userId, traceId: ctx.traceId };
    logSecurity('member-removed', { ...facts, targetId: outcome.targetId });
    logLowered(facts, outcome.left.lowered);
    if (outcome.inviteOff) {
      logSecurity('invite-changed', { ...facts, targetId: workspaceId });
    }
  }

  /** Many invitations at once, after a wrong list or somebody who invited too many. Whoever has joined stays. */
  async takeBackInvitations(
    ctx: RequestContext,
    workspaceId: string,
    { memberIds }: TakeBackInput,
  ): Promise<TakeBackResultDto> {
    const { userId } = ctx.viewer;
    await this.access.workspaceAdmin(userId, workspaceId);
    const { takenBackIds, left } = await this.prisma.$transaction(
      async (tx) => {
        const waiting = await tx.member.findMany({
          where: { workspaceId, id: { in: memberIds }, userId: null },
          select: { id: true },
        });
        const takenBackIds = waiting.map((m) => m.id);
        const left = await deleteMembers(tx, takenBackIds);
        if (takenBackIds.length > 0) {
          await recordEvent(tx, {
            workspaceId,
            kind: 'invitations-taken-back',
            actor: ctx.viewer,
            count: takenBackIds.length,
          });
        }
        return { takenBackIds, left };
      },
    );
    if (takenBackIds.length > 0)
      publishGone(this.hub, ctx, workspaceId, takenBackIds, left);
    for (const targetId of takenBackIds) {
      this.undo.forget({ memberId: targetId });
      logSecurity('member-removed', { userId, targetId, traceId: ctx.traceId });
    }
    return { takenBackIds };
  }

  /** An invite to the address this person signs in with now would let them back in. */
  private async openInvitesOf(tx: Tx, member: Member): Promise<string[]> {
    if (!member.userId) return [];
    const user = await tx.user.findUniqueOrThrow({
      where: { id: member.userId },
      select: { email: true },
    });
    const invites = await tx.member.findMany({
      where: {
        workspaceId: member.workspaceId,
        userId: null,
        email: user.email,
      },
      select: { id: true },
    });
    return invites.map((invite) => invite.id);
  }

  /** Called only for an active admin being removed or demoted; that admin is counted, so <= 1 means they are the last. */
  private async assertNotLastAdmin(tx: Tx, workspaceId: string): Promise<void> {
    const admins = await tx.member.count({
      where: { workspaceId, role: 'admin', userId: { not: null } },
    });
    if (admins <= 1) {
      throw new AppError(
        409,
        'workspace/last-admin',
        because('club/last-admin'),
      );
    }
  }
}
