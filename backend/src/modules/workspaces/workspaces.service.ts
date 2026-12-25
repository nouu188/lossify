import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService, mayInvite } from '../../common/access.service';
import type { WorkspaceAccess } from '../../common/access.service';
import { AppError } from '../../common/app-error';
import { recordEvent } from '../../common/club-history';
import { asJson, parseStringArray } from '../../common/json-columns';
import { noteJoined, takePlace } from '../../common/invitations';
import { toMyJoinRequest } from '../../common/join-requests';
import { assertRoom } from '../../common/limits';
import { memberName, toMembershipDto } from '../../common/mappers';
import type { JoinCard } from '../../common/page-card';
import type { RequestContext, Viewer } from '../../common/request-context';
import { logSecurity } from '../../common/security-log';
import { PrismaService } from '../../database/prisma.service';
import type { Db, Tx } from '../../database/prisma.service';
import type { Workspace } from '../../generated/prisma/client';
import { LIMITS } from '../../contracts/api';
import { DAY } from '../../contracts/logic';
import type {
  InviteDto,
  JoinPreviewDto,
  MembershipDto,
  UpdateWorkspaceInput,
  WorkspaceDto,
} from '../../contracts/api';
import { because } from '../../contracts/problems';
import { RealtimeHub } from '../realtime/realtime.hub';
import { publishJoined } from './publish-member';

const RECENT_LOCATIONS = 10;
const RECENT_REHEARSAL_SCAN = 50;

const iso = (d: Date): string => d.toISOString();

/** Up to `max` distinct locations (case-insensitive), most recent first. */
export function distinctLocations(
  locations: string[],
  max = RECENT_LOCATIONS,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of locations) {
    const location = raw.trim();
    const key = location.toLocaleLowerCase();
    if (!location || seen.has(key)) continue;
    seen.add(key);
    out.push(location);
    if (out.length === max) break;
  }
  return out;
}

/** The link stops working at once. False when there was none. */
export async function turnOffInvite(
  tx: Tx,
  workspaceId: string,
  actor: Viewer,
): Promise<boolean> {
  const { count } = await tx.workspace.updateMany({
    where: { id: workspaceId, inviteCode: { not: null } },
    data: { inviteCode: null, inviteExpiresAt: null, inviteCreatedById: null },
  });
  if (count === 0) return false;
  await recordEvent(tx, { workspaceId, kind: 'invite-off', actor });
  return true;
}

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
  ) {}

  async get(userId: string, workspaceId: string): Promise<WorkspaceDto> {
    const access = await this.access.workspace(userId, workspaceId);
    return this.toDto(access);
  }

  async update(
    ctx: RequestContext,
    workspaceId: string,
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceDto> {
    const access = await this.access.workspaceAdmin(
      ctx.viewer.userId,
      workspaceId,
    );
    if (input.aiEnabled && !access.workspace.aiAllowed) {
      throw new AppError(403, 'ai/unavailable', because('ai/not-for-club-yet'));
    }
    const workspace = await this.prisma.$transaction(async (tx) => {
      const before = await tx.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
      });
      const after = await tx.workspace.update({
        where: { id: workspaceId },
        data: {
          name: input.name,
          parts: input.parts ? asJson(input.parts) : undefined,
          aiEnabled: input.aiEnabled,
          showAdminsInvite: input.showAdminsInvite,
          membersAddPictures: input.membersAddPictures,
        },
      });
      await this.recordChanges(tx, ctx, before, after);
      return after;
    });
    if (workspace.showAdminsInvite === access.workspace.showAdminsInvite) {
      this.publishUpdated(ctx, access);
    } else {
      this.inviteChanged(ctx, access);
    }
    return this.toDto({ ...access, workspace });
  }

  async createInvite(
    ctx: RequestContext,
    workspaceId: string,
  ): Promise<InviteDto> {
    const access = await this.access.workspaceAdmin(
      ctx.viewer.userId,
      workspaceId,
    );
    const code = randomBytes(16).toString('base64url');
    const expiresAt = new Date(Date.now() + LIMITS.inviteTtlDays * DAY);
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
      });
      await tx.workspace.update({
        where: { id: workspaceId },
        data: {
          inviteCode: code,
          inviteExpiresAt: expiresAt,
          inviteCreatedById: access.member.id,
        },
      });
      const replaced = before.inviteCode && !isExpired(before, Date.now());
      await recordEvent(tx, {
        workspaceId,
        kind: replaced ? 'invite-reset' : 'invite-on',
        actor: ctx.viewer,
      });
    });
    this.inviteChanged(ctx, access);
    return { code, expiresAt: iso(expiresAt), expired: false };
  }

  async revokeInvite(ctx: RequestContext, workspaceId: string): Promise<void> {
    const access = await this.access.workspaceAdmin(
      ctx.viewer.userId,
      workspaceId,
    );
    const wasOn = await this.prisma.$transaction((tx) =>
      turnOffInvite(tx, workspaceId, ctx.viewer),
    );
    if (wasOn) this.inviteChanged(ctx, access);
  }

  /** Public preview of either link. Unknown codes, and those of an invite link that is off, are 404 invite/invalid. */
  async preview(code: string, viewer: Viewer | null): Promise<JoinPreviewDto> {
    const { workspace, isAsk } = await this.findByCode(this.prisma, code);
    // While coordinators pass the invite link on, it may have come from one of them. Posts are from the whole club.
    const creatorId =
      isAsk || workspace.showAdminsInvite ? null : workspace.inviteCreatedById;
    const creator = creatorId
      ? await this.prisma.member.findUnique({
          where: { id: creatorId },
          include: { user: true },
        })
      : null;
    const mine = viewer
      ? await this.prisma.member.findFirst({
          where: { workspaceId: workspace.id, userId: viewer.userId },
          select: { id: true },
        })
      : null;
    return {
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      invitedByName: creator ? memberName(creator) : null,
      expired: !isAsk && isExpired(workspace, Date.now()),
      alreadyMember: mine !== null,
      ask: isAsk && !mine ? await this.askPreview(workspace, viewer) : null,
    };
  }

  /** For the picture of the link in a chat. null: it is off or has ended. */
  async cardOf(code: string): Promise<JoinCard | null> {
    const { workspace, isAsk } = await this.findByCode(this.prisma, code);
    const works = isAsk ? workspace.askOpen : !isExpired(workspace, Date.now());
    return works ? { clubName: workspace.name, isAsk } : null;
  }

  /** null for somebody whom the club has invited by email: with this link they just join. */
  private async askPreview(
    workspace: Workspace,
    viewer: Viewer | null,
  ): Promise<JoinPreviewDto['ask']> {
    if (!viewer) return { open: workspace.askOpen, parts: [], request: null };
    const { userId, email } = viewer;
    const workspaceId = workspace.id;
    const places = await this.prisma.member.count({
      where: { workspaceId, email, userId: null },
    });
    if (places > 0) return null;
    const request = await this.prisma.joinRequest.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    return {
      open: workspace.askOpen,
      parts: parseStringArray(workspace.parts),
      request: toMyJoinRequest(request, workspace.timezone),
    };
  }

  /**
   * Joins through an invite link. `created` false = already a member (200), true = 201. The link for asking to join opens
   * only a place that the club keeps for this address, and is unknown (404) for everybody else.
   */
  async join(
    ctx: RequestContext,
    code: string,
  ): Promise<{ created: boolean; membership: MembershipDto }> {
    const viewer = ctx.viewer;
    const outcome = await this.prisma.$transaction(async (tx) => {
      const { workspace, isAsk } = await this.findByCode(tx, code);
      const existing = await tx.member.findFirst({
        where: { workspaceId: workspace.id, userId: viewer.userId },
      });
      if (existing) {
        return { created: false, member: existing, workspace, shows: [] };
      }
      const now = new Date();
      if (!isAsk && isExpired(workspace, now.getTime())) {
        throw new AppError(410, 'invite/expired', because('invite/expired'));
      }
      const pending = await tx.member.findFirst({
        where: { workspaceId: workspace.id, email: viewer.email, userId: null },
      });
      if (pending) {
        const via = isAsk ? 'email' : 'link';
        const member = await takePlace(tx, viewer, pending.id, via);
        return { created: true, member, workspace, shows: member.spaces };
      }
      if (isAsk) throw unknownLink();
      const members = await tx.member.count({
        where: { workspaceId: workspace.id },
      });
      assertRoom(members + 1, LIMITS.membersPerClub, because('club/full'));
      const member = await tx.member.create({
        data: {
          workspaceId: workspace.id,
          userId: viewer.userId,
          email: viewer.email,
          role: 'member',
          capabilities: asJson([]),
          joinedAt: now,
        },
      });
      await noteJoined(tx, workspace.id, viewer, 'link');
      return { created: true, member, workspace, shows: [] };
    });

    if (outcome.created) {
      const { id, workspaceId } = outcome.member;
      publishJoined(this.hub, ctx, workspaceId, [id], outcome.shows);
    }
    return {
      created: outcome.created,
      membership: await toMembershipDto(
        this.prisma,
        outcome.member,
        outcome.workspace,
      ),
    };
  }

  /** One entry for each setting that is really different now. */
  private async recordChanges(
    tx: Tx,
    { viewer: actor }: RequestContext,
    before: Workspace,
    after: Workspace,
  ): Promise<void> {
    const entry = { workspaceId: after.id, actor };
    if (before.name !== after.name) {
      await recordEvent(tx, {
        ...entry,
        kind: 'club-renamed',
        changes: [{ field: 'name', before: before.name, after: after.name }],
      });
    }
    if (JSON.stringify(before.parts) !== JSON.stringify(after.parts)) {
      await recordEvent(tx, { ...entry, kind: 'parts-changed' });
    }
    if (before.showAdminsInvite !== after.showAdminsInvite) {
      const kind = after.showAdminsInvite
        ? 'show-admins-invite-on'
        : 'show-admins-invite-off';
      await recordEvent(tx, { ...entry, kind });
    }
    if (before.membersAddPictures !== after.membersAddPictures) {
      const kind = after.membersAddPictures
        ? 'members-pictures-on'
        : 'members-pictures-off';
      await recordEvent(tx, { ...entry, kind });
    }
    if (before.aiEnabled !== after.aiEnabled) {
      const kind = after.aiEnabled ? 'ai-on' : 'ai-off';
      await recordEvent(tx, { ...entry, kind });
    }
  }

  /** Both kinds of link open /join/:code. `isAsk`: it is the one for asking to join. */
  private async findByCode(
    db: Db,
    code: string,
  ): Promise<{ workspace: Workspace; isAsk: boolean }> {
    const workspace = await db.workspace.findFirst({
      where: { OR: [{ inviteCode: code }, { askCode: code }] },
    });
    if (!workspace) throw unknownLink();
    return { workspace, isAsk: workspace.askCode === code };
  }

  private inviteChanged(ctx: RequestContext, access: WorkspaceAccess): void {
    this.publishUpdated(ctx, access);
    logSecurity('invite-changed', {
      userId: ctx.viewer.userId,
      targetId: access.workspace.id,
      traceId: ctx.traceId,
    });
  }

  private publishUpdated(ctx: RequestContext, access: WorkspaceAccess): void {
    this.hub.publish({
      workspaceId: access.workspace.id,
      entity: 'workspace',
      action: 'updated',
      origin: ctx.clientId,
    });
  }

  private async toDto(access: WorkspaceAccess): Promise<WorkspaceDto> {
    const { workspace, member, isAdmin } = access;
    // Places help to plan rehearsals, so they come only from shows this person plans for.
    const managed = {
      members: { some: { memberId: member.id, role: 'admin' } },
    };
    const rehearsals = await this.prisma.rehearsal.findMany({
      where: {
        space: { workspaceId: workspace.id, ...(isAdmin ? {} : managed) },
      },
      orderBy: { createdAt: 'desc' },
      select: { location: true },
      take: RECENT_REHEARSAL_SCAN,
    });
    return {
      id: workspace.id,
      name: workspace.name,
      timezone: workspace.timezone,
      parts: parseStringArray(workspace.parts),
      recentLocations: distinctLocations(rehearsals.map((r) => r.location)),
      invite: (await mayInvite(this.prisma, member, workspace))
        ? inviteDto(workspace)
        : null,
      ask:
        isAdmin && workspace.askCode
          ? { code: workspace.askCode, open: workspace.askOpen }
          : null,
      showAdminsInvite: workspace.showAdminsInvite,
      membersAddPictures: workspace.membersAddPictures,
    };
  }
}

/** The same for both kinds of link, so that a code never tells which one it is not. */
export const unknownLink = (): AppError =>
  new AppError(404, 'invite/invalid', because('invite/invalid'));

function inviteDto(workspace: Workspace): InviteDto | null {
  if (!workspace.inviteCode) return null;
  return {
    code: workspace.inviteCode,
    expiresAt: iso(workspace.inviteExpiresAt ?? new Date(0)),
    expired: isExpired(workspace, Date.now()),
  };
}

function isExpired(workspace: Workspace, now: number): boolean {
  return (
    !workspace.inviteExpiresAt || workspace.inviteExpiresAt.getTime() <= now
  );
}
