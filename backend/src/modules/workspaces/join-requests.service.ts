import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import { recordEvent, uncountEvent } from '../../common/club-history';
import { lockClub } from '../../common/db-locks';
import { noteJoined, takePlace } from '../../common/invitations';
import { isGone, markRequests, partsOfClub } from '../../common/join-requests';
import { asJson, parseStringArray } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import type { RequestContext } from '../../common/request-context';
import { LIMITS } from '../../contracts/api';
import type {
  AnsweredRequestsDto,
  AnswerRequestsInput,
  AskToJoinInput,
  JoinPreviewDto,
  JoinRequestDto,
} from '../../contracts/api';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import type { JoinRequest, User } from '../../generated/prisma/client';
import { RealtimeHub } from '../realtime/realtime.hub';
import { publishJoined } from './publish-member';
import { WorkspacesService, unknownLink } from './workspaces.service';

const LONGEST_WAIT_FIRST = [
  { createdAt: 'asc' as const },
  { id: 'asc' as const },
];

/** Somebody asks to join a club, and its admins answer. Before their yes a request gives no right in the club. */
@Injectable()
export class JoinRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly workspaces: WorkspacesService,
  ) {}

  /** Refused only when there is no room. In every other case the answer shows how things are now, written or not. */
  async ask(
    ctx: RequestContext,
    code: string,
    input: AskToJoinInput,
  ): Promise<JoinPreviewDto> {
    const { userId, email } = ctx.viewer;
    const askedIn = await this.prisma.$transaction(async (tx) => {
      const club = await tx.workspace.findUnique({ where: { askCode: code } });
      if (!club) throw unknownLink();
      const workspaceId = club.id;
      await lockClub(tx, workspaceId);
      // Or the club keeps a place for their address.
      const isIn = await tx.member.count({
        where: { workspaceId, OR: [{ userId }, { email }] },
      });
      if (!club.askOpen || isIn > 0) return null;

      const mine = { workspaceId_userId: { workspaceId, userId } };
      const before = await tx.joinRequest.findUnique({ where: mine });
      const parts = parseStringArray(club.parts);
      const said = {
        capabilities: asJson(partsOfClub(input.capabilities, parts)),
        note: input.note,
      };
      if (before?.declinedAt === null) {
        await tx.joinRequest.update({ where: mine, data: said });
        return workspaceId;
      }
      if (before && !isGone(before, club.timezone)) return null;
      await assertRoomToAsk(tx, workspaceId, userId);
      // A new row, so that nothing an admin still does with the old one reaches it.
      if (before) await tx.joinRequest.delete({ where: mine });
      await tx.joinRequest.create({ data: { workspaceId, userId, ...said } });
      return workspaceId;
    });
    if (askedIn) this.publishChanged(ctx, askedIn);
    return this.workspaces.preview(code, ctx.viewer);
  }

  /** Whoever has been answered or has withdrawn already gets the same answer, and nothing changes. */
  async withdraw(ctx: RequestContext, id: string): Promise<void> {
    const mine = { id, userId: ctx.viewer.userId, declinedAt: null };
    const request = await this.prisma.$transaction(async (tx) => {
      const waiting = await tx.joinRequest.findFirst({ where: mine });
      if (waiting) await tx.joinRequest.delete({ where: { id } });
      return waiting;
    });
    if (request) this.publishChanged(ctx, request.workspaceId);
  }

  /** Club admins only: nobody else learns who asks. */
  async list(userId: string, workspaceId: string): Promise<JoinRequestDto[]> {
    await this.access.workspaceAdmin(userId, workspaceId);
    const rows = await this.prisma.joinRequest.findMany({
      where: { workspaceId, declinedAt: null },
      include: { user: true },
      orderBy: LONGEST_WAIT_FIRST,
    });
    if (rows.length === 0) return [];
    const people = await this.prisma.user.findMany({
      where: { memberships: { some: { workspaceId } } },
      select: { name: true },
    });
    const removals = await this.prisma.clubEvent.findMany({
      where: {
        workspaceId,
        kind: 'member-removed',
        subjectId: { in: rows.map((r) => r.userId) },
      },
      select: { subjectId: true },
    });
    const marks = markRequests(
      rows.map(({ userId, user }) => ({ userId, name: user.name })),
      people.map((p) => p.name),
      new Set(removals.flatMap((r) => r.subjectId ?? [])),
    );
    return rows.map(({ user, ...row }) => ({
      id: row.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
      capabilities: parseStringArray(row.capabilities),
      note: row.note,
      createdAt: row.createdAt.toISOString(),
      mark: marks.get(row.userId) ?? null,
    }));
  }

  /** Answers exactly the people the admin saw. Who has withdrawn or was answered meanwhile is left out. */
  async answer(
    ctx: RequestContext,
    workspaceId: string,
    { ids, answer }: AnswerRequestsInput,
  ): Promise<AnsweredRequestsDto> {
    await this.access.workspaceAdmin(ctx.viewer.userId, workspaceId);
    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockClub(tx, workspaceId);
      const rows = await tx.joinRequest.findMany({
        where: {
          workspaceId,
          id: { in: ids },
          declinedAt: answer === 'wait' ? { not: null } : null,
        },
        include: { user: true },
        orderBy: LONGEST_WAIT_FIRST,
      });
      const answered = rows.map((r) => r.id);
      if (rows.length === 0) return { answered, joined: [] };
      if (answer === 'accept') {
        const joined = await this.accept(tx, ctx, workspaceId, rows);
        return { answered, joined };
      }
      await tx.joinRequest.updateMany({
        where: { id: { in: answered } },
        data: { declinedAt: answer === 'decline' ? new Date() : null },
      });
      const line = {
        workspaceId,
        kind: 'requests-declined',
        actor: ctx.viewer,
        count: rows.length,
      } as const;
      const [{ declinedAt }] = rows;
      if (declinedAt) await uncountEvent(tx, line, declinedAt);
      else await recordEvent(tx, line);
      return { answered, joined: [] };
    });

    const memberIds = outcome.joined.map((m) => m.id);
    const shows = outcome.joined.flatMap((m) => m.shows);
    if (memberIds.length > 0)
      publishJoined(this.hub, ctx, workspaceId, memberIds, shows);
    if (outcome.answered.length > 0) this.publishChanged(ctx, workspaceId);
    return { ids: outcome.answered, memberIds };
  }

  /** All of them, or nobody when the club has no room for all. */
  private async accept(
    tx: Tx,
    { viewer: admin }: RequestContext,
    workspaceId: string,
    rows: (JoinRequest & { user: User })[],
  ): Promise<{ id: string; shows: { spaceId: string }[] }[]> {
    // Somebody may have invited them by email since. That place, with its shows and parts, is theirs then.
    const places = await tx.member.findMany({
      where: {
        workspaceId,
        userId: null,
        email: { in: rows.map((r) => r.user.email) },
      },
      select: { id: true, email: true },
    });
    const members = await tx.member.count({ where: { workspaceId } });
    assertRoom(
      members + rows.length - places.length,
      LIMITS.membersPerClub,
      because('club/max-people', { max: LIMITS.membersPerClub }),
    );

    const joined: { id: string; shows: { spaceId: string }[] }[] = [];
    for (const { userId, user, capabilities, createdAt: askedAt } of rows) {
      const person = { userId, name: user.name };
      const place = places.find((p) => p.email === user.email);
      if (place) {
        const { id, spaces } = await takePlace(
          tx,
          person,
          place.id,
          'request',
          admin,
        );
        // What they chose themselves is worth more than what somebody chose for them.
        const chose = parseStringArray(capabilities).length > 0 && {
          capabilities: asJson(capabilities),
          partsById: null,
          partsByName: null,
          partsCorrected: false,
        };
        await tx.member.update({
          where: { id },
          data: { askedAt, ...chose },
        });
        joined.push({ id, shows: spaces });
        continue;
      }
      const { id } = await tx.member.create({
        data: {
          workspaceId,
          userId,
          email: user.email,
          role: 'member',
          capabilities: asJson(capabilities),
          askedAt,
          joinedAt: new Date(),
        },
      });
      await noteJoined(tx, workspaceId, person, 'request', admin);
      joined.push({ id, shows: [] });
    }
    return joined;
  }

  private publishChanged(ctx: RequestContext, workspaceId: string): void {
    this.hub.publish({
      workspaceId,
      entity: 'join-requests',
      action: 'changed',
      origin: ctx.clientId,
    });
  }
}

async function assertRoomToAsk(
  tx: Tx,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const own = await tx.joinRequest.count({
    where: { userId, declinedAt: null },
  });
  assertRoom(
    own + 1,
    LIMITS.joinRequestsPerPerson,
    because('request/max-open', { max: LIMITS.joinRequestsPerPerson }),
  );
  const inClub = await tx.joinRequest.count({
    where: { workspaceId, declinedAt: null },
  });
  assertRoom(
    inClub + 1,
    LIMITS.joinRequestsWaiting,
    because('request/club-busy', { max: LIMITS.joinRequestsWaiting }),
  );
}
