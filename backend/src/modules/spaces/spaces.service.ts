import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  AppError,
  fieldError,
  forbidden,
  staleVersion,
} from '../../common/app-error';
import { endAiChats } from '../../common/ai-chats';
import { recordEvent, showChanges } from '../../common/club-history';
import { loadSpaceSummaries, toSpaceDto } from '../../common/mappers';
import { lockSpace } from '../../common/db-locks';
import { moveGear } from '../../common/gear-store';
import { asJson, parseCover } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import type { RequestContext } from '../../common/request-context';
import { logSecurity } from '../../common/security-log';
import { UndoMemory } from '../../common/undo-memory';
import { PrismaService } from '../../database/prisma.service';
import type { Db, Tx } from '../../database/prisma.service';
import type { Space } from '../../generated/prisma/client';
import { LIMITS } from '../../contracts/api';
import {
  coverForShow,
  isOverForAdmins,
  sameName,
  todayYmd,
  zonedToInstant,
} from '../../contracts/logic';
import type {
  CreateSpaceInput,
  SpaceDto,
  SpaceSummaryDto,
  UpdateSpaceInput,
} from '../../contracts/api';
import { because, why } from '../../contracts/problems';
import { textsFor } from '../../common/texts';
import { RealtimeHub } from '../realtime/realtime.hub';

export function duplicateShowName(name: string): AppError {
  return new AppError(
    409,
    'space/duplicate-name',
    because('show/same-name', { name }),
    {
      errors: [fieldError('body.name', why('show/name-taken'))],
    },
  );
}

const isUniqueViolation = (e: unknown): boolean =>
  (e as { code?: unknown } | null)?.code === 'P2002';

@Injectable()
export class SpacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /** Club admins see every show; others see the ones they are in. Upcoming first (soonest), then past (latest). */
  async list(userId: string, workspaceId: string): Promise<SpaceSummaryDto[]> {
    const access = await this.access.workspace(userId, workspaceId);
    const zone = access.workspace.timezone;
    const todayStart = zonedToInstant(todayYmd(zone), '00:00', zone).getTime();
    const spaces = await this.prisma.space.findMany({
      where: access.isAdmin
        ? { workspaceId }
        : { workspaceId, members: { some: { memberId: access.member.id } } },
    });
    const summaries = await loadSpaceSummaries(this.prisma, spaces, {
      memberId: access.member.id,
      isWorkspaceAdmin: access.isAdmin,
    });
    const upcoming = (s: SpaceSummaryDto) =>
      Date.parse(s.eventAt) >= todayStart;
    return summaries.sort((a, b) => {
      const ua = upcoming(a);
      if (ua !== upcoming(b)) return ua ? -1 : 1;
      const ta = Date.parse(a.eventAt);
      const tb = Date.parse(b.eventAt);
      return ua ? ta - tb : tb - ta;
    });
  }

  async create(
    ctx: RequestContext,
    workspaceId: string,
    input: CreateSpaceInput,
  ): Promise<SpaceDto> {
    const access = await this.access.workspaceAdmin(
      ctx.viewer.userId,
      workspaceId,
    );
    let space: Space;
    try {
      space = await this.prisma.$transaction(async (tx) => {
        await this.assertUniqueName(tx, workspaceId, input.name);
        const others = await tx.space.findMany({
          where: { workspaceId },
          select: { name: true, cover: true },
        });
        assertRoom(
          others.length + 1,
          LIMITS.showsPerClub,
          because('club/max-shows', { max: LIMITS.showsPerClub }),
        );
        const creator = await tx.user.findUniqueOrThrow({
          where: { id: ctx.viewer.userId },
          select: { language: true },
        });
        const texts = textsFor(input.language ?? creator.language);
        const covers = others.map((s) => parseCover(s.cover, s.name));
        const created = await tx.space.create({
          data: {
            workspaceId,
            name: input.name,
            cover: asJson(input.cover ?? coverForShow(input.name, covers)),
            description: input.description,
            venue: input.venue,
            eventAt: new Date(input.eventAt),
            lineup: asJson([
              { id: randomUUID(), name: texts.firstSection, songIds: [] },
            ]),
            members: { create: { memberId: access.member.id, role: 'admin' } },
          },
        });
        await recordEvent(tx, {
          workspaceId,
          kind: 'show-created',
          actor: ctx.viewer,
          subject: created.name,
          spaceId: created.id,
        });
        return created;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicateShowName(input.name);
      throw e;
    }
    this.hub.publish({
      workspaceId,
      spaceId: space.id,
      entity: 'spaces',
      action: 'created',
      ids: [space.id],
      origin: ctx.clientId,
    });
    return this.withSummary(space, access.member.id, true);
  }

  async get(userId: string, spaceId: string): Promise<SpaceDto> {
    const access = await this.access.space(userId, spaceId);
    return this.withSummary(
      access.space,
      access.member.id,
      access.isWorkspaceAdmin,
    );
  }

  /** Details form only (name, date, venue, description, colours). Stale `version` → 409 with the current show. */
  async update(
    ctx: RequestContext,
    spaceId: string,
    input: UpdateSpaceInput,
  ): Promise<SpaceDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    let updated: Space;
    let admins: { memberId: string }[] = [];
    try {
      updated = await this.prisma.$transaction(async (tx) => {
        await lockSpace(tx, spaceId);
        const current = await tx.space.findUniqueOrThrow({
          where: { id: spaceId },
        });
        if (current.version !== input.version) {
          throw await this.stale(tx, current, access);
        }
        const eventAt = new Date(input.eventAt);
        const [wasOver, isOver] = [current.eventAt, eventAt].map((date) =>
          isOverForAdmins(date.getTime(), Date.now()),
        );
        if (wasOver !== isOver) {
          // A new date gives its admins back every right that ended with the show.
          if (wasOver && !access.isWorkspaceAdmin) {
            throw forbidden(because('show/over'));
          }
          admins = await tx.spaceMember.findMany({
            where: { spaceId, role: 'admin' },
            select: { memberId: true },
          });
          if (isOver) {
            await endAiChats(
              tx,
              admins.map((a) => a.memberId),
            );
          }
        }
        await this.assertUniqueName(
          tx,
          current.workspaceId,
          input.name,
          spaceId,
        );
        const result = await tx.space.updateMany({
          where: { id: spaceId, version: input.version },
          data: {
            name: input.name,
            eventAt,
            venue: input.venue,
            description: input.description,
            ...(input.cover ? { cover: asJson(input.cover) } : {}),
            version: { increment: 1 },
          },
        });
        if (result.count === 0) {
          throw await this.stale(tx, current, access);
        }
        const edited = await tx.space.findUniqueOrThrow({
          where: { id: spaceId },
        });
        await moveGear(tx, current, edited, {
          memberId: access.member.id,
          timeZone: access.workspace.timezone,
        });
        const changes = showChanges(current, edited);
        if (changes.length > 0) {
          await recordEvent(tx, {
            workspaceId: edited.workspaceId,
            kind: 'show-changed',
            actor: ctx.viewer,
            subject: edited.name,
            spaceId,
            changes,
          });
        }
        return edited;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicateShowName(input.name);
      throw e;
    }
    this.hub.publish({
      workspaceId: updated.workspaceId,
      spaceId,
      entity: 'spaces',
      action: 'updated',
      ids: [spaceId],
      origin: ctx.clientId,
    });
    // What an open page hears was decided when it connected.
    for (const { memberId } of admins) this.hub.disconnectMember(memberId);
    return this.withSummary(updated, access.member.id, access.isWorkspaceAdmin);
  }

  /** Club admins only. Cascades songs, rehearsals and people. */
  async remove(ctx: RequestContext, spaceId: string): Promise<void> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    if (!access.isWorkspaceAdmin) {
      throw forbidden(because('club/only-admins'));
    }
    const memberIds = await this.prisma.$transaction(async (tx) => {
      const people = await tx.spaceMember.findMany({
        where: { spaceId },
        select: { memberId: true },
      });
      const memberIds = people.map((m) => m.memberId);
      await endAiChats(tx, memberIds);
      const deleted = await tx.space.delete({ where: { id: spaceId } });
      await recordEvent(tx, {
        workspaceId: deleted.workspaceId,
        kind: 'show-deleted',
        actor: ctx.viewer,
        subject: deleted.name,
        spaceId,
      });
      return memberIds;
    });
    this.undo.forget({ spaceId });
    this.hub.publish({
      workspaceId: access.space.workspaceId,
      spaceId,
      entity: 'spaces',
      action: 'deleted',
      ids: [spaceId],
      origin: ctx.clientId,
    });
    for (const id of memberIds) this.hub.disconnectMember(id);
    logSecurity('show-deleted', {
      userId: ctx.viewer.userId,
      targetId: spaceId,
      traceId: ctx.traceId,
    });
  }

  private async withSummary(
    space: Space,
    memberId: string,
    isWorkspaceAdmin: boolean,
  ): Promise<SpaceDto> {
    const [summary] = await loadSpaceSummaries(this.prisma, [space], {
      memberId,
      isWorkspaceAdmin,
    });
    return toSpaceDto(summary, space);
  }

  private async stale(
    tx: Tx,
    space: Space,
    access: SpaceAccess,
  ): Promise<AppError> {
    const current = await tx.space.findUniqueOrThrow({
      where: { id: space.id },
    });
    const [summary] = await loadSpaceSummaries(tx, [current], {
      memberId: access.member.id,
      isWorkspaceAdmin: access.isWorkspaceAdmin,
    });
    return staleVersion(toSpaceDto(summary, current));
  }

  private async assertUniqueName(
    db: Db,
    workspaceId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const others = await db.space.findMany({
      where: { workspaceId, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { name: true },
    });
    if (others.some((s) => sameName(s.name, name))) {
      throw duplicateShowName(name);
    }
  }
}
