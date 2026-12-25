import { Injectable } from '@nestjs/common';
import { AccessService, isOverFor } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  AppError,
  fieldError,
  forbidden,
  notFound,
  staleVersion,
  validation,
} from '../../common/app-error';
import { putReplyBack } from '../../common/data-cleanup';
import { lockSpace } from '../../common/db-locks';
import { assertRoom } from '../../common/limits';
import {
  asJson,
  parseLineup,
  parseParts,
  parseStringArray,
} from '../../common/json-columns';
import {
  REHEARSAL_INCLUDE,
  rehearsalIncludeFor,
  toRehearsalDto,
} from '../../common/mappers';
import type { RehearsalRow, ShowViewer } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory, isMoved } from '../../common/undo-memory';
import type { UndoData, UndoSubject } from '../../common/undo-memory';
import { PrismaService } from '../../database/prisma.service';
import type { Db, Tx } from '../../database/prisma.service';
import type { RehearsalReply } from '../../generated/prisma/client';
import { LIMITS } from '../../contracts/api';
import {
  calledMemberIds,
  isSameRehearsal,
  lineupSongIds,
  rehearsalWarnings,
} from '../../contracts/logic';
import type { Interval, WarningContext } from '../../contracts/logic';
import type {
  CreateRehearsalInput,
  RehearsalDto,
  RehearsalWarning,
  RehearsalWriteResultDto,
  ReplyRehearsalInput,
  SetReplyResultDto,
  SongPart,
  UndoInput,
  UpdateRehearsalInput,
} from '../../contracts/api';
import { because, why } from '../../contracts/problems';
import { RealtimeHub } from '../realtime/realtime.hub';

/** Parts of every song and the members of every show, used to derive called people. */
export interface CallContext {
  partsBySongId: Record<string, SongPart[]>;
  membersBySpace: Map<string, string[]>;
}

/** `songIds` keeps this small when many shows are asked for; without it, all songs of the shows are read. */
export async function loadCallContext(
  db: Db,
  spaceIds: string[],
  songIds?: string[],
): Promise<CallContext> {
  const partsBySongId: Record<string, SongPart[]> = {};
  const membersBySpace = new Map<string, string[]>();
  if (spaceIds.length === 0) return { partsBySongId, membersBySpace };
  const songs = await db.spaceSong.findMany({
    where: {
      spaceId: { in: spaceIds },
      ...(songIds && { id: { in: songIds } }),
    },
    select: { id: true, parts: true },
  });
  for (const song of songs) {
    partsBySongId[song.id] = parseParts(song.parts);
  }
  const members = await db.spaceMember.findMany({
    where: { spaceId: { in: spaceIds } },
    select: { spaceId: true, memberId: true },
  });
  for (const id of spaceIds) membersBySpace.set(id, []);
  for (const m of members) membersBySpace.get(m.spaceId)?.push(m.memberId);
  return { partsBySongId, membersBySpace };
}

/** Rehearsals of the club (all shows, or all but one) that overlap the range, with the people they call. */
export async function clubRehearsals(
  db: Db,
  workspaceId: string,
  range: Interval,
  exceptSpaceId?: string,
): Promise<WarningContext['others']> {
  const rows = await db.rehearsal.findMany({
    where: {
      space: { workspaceId, id: { not: exceptSpaceId } },
      startsAt: { lt: new Date(range.end) },
      endsAt: { gt: new Date(range.start) },
    },
  });
  const songsOf = new Map(
    rows.map((r) => [r.id, parseStringArray(r.songIds)] as const),
  );
  const ctx = await loadCallContext(
    db,
    [...new Set(rows.map((r) => r.spaceId))],
    [...new Set([...songsOf.values()].flat())],
  );
  return rows.map((r) => ({
    id: r.id,
    spaceId: r.spaceId,
    ...toInterval(r),
    location: r.location,
    calledMemberIds: calledMemberIds(
      { fullCast: r.fullCast, songIds: songsOf.get(r.id) ?? [] },
      ctx.partsBySongId,
      ctx.membersBySpace.get(r.spaceId) ?? [],
    ),
  }));
}

/** DTOs for rehearsal rows of shows this viewer opens; each row's called people come from its own show. */
export function toRehearsalDtos(
  rows: RehearsalRow[],
  ctx: CallContext,
  viewer: ShowViewer,
): RehearsalDto[] {
  return rows.map((r) =>
    toRehearsalDto(
      r,
      ctx.partsBySongId,
      ctx.membersBySpace.get(r.spaceId) ?? [],
      viewer,
    ),
  );
}

const viewerOf = (access: SpaceAccess): ShowViewer => ({
  memberId: access.member.id,
  canManage: access.canManage,
});

const replySubject = (
  access: SpaceAccess,
  rehearsalId: string,
  memberId: string,
): UndoSubject => ({
  workspaceId: access.workspace.id,
  spaceId: access.space.id,
  memberId,
  rehearsalId,
});

const replyOf = (row: RehearsalRow, memberId: string): RehearsalReply | null =>
  row.replies.find((r) => r.memberId === memberId) ?? null;

/** 404 with its reason: whoever may see the show can tell a rehearsal that is gone from a show that is gone. */
async function loadRehearsal(
  tx: Tx,
  spaceId: string,
  rehearsalId: string,
): Promise<RehearsalRow> {
  const row = await tx.rehearsal.findFirst({
    where: { id: rehearsalId, spaceId },
    include: REHEARSAL_INCLUDE,
  });
  if (!row) throw notFound(because('rehearsal/not-here'));
  return row;
}

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const toInterval = (r: { startsAt: Date; endsAt: Date }) => ({
  start: r.startsAt.getTime(),
  end: r.endsAt.getTime(),
});

/** The columns that a create and an update both write. */
const toColumns = (input: CreateRehearsalInput) => ({
  startsAt: new Date(input.startsAt),
  endsAt: new Date(input.endsAt),
  location: input.location,
  note: input.note,
  fullCast: input.fullCast,
  songIds: asJson(input.songIds),
});

@Injectable()
export class RehearsalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly realtime: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /** Any viewer of the show (404 otherwise). */
  async list(userId: string, spaceId: string): Promise<RehearsalDto[]> {
    const viewer = viewerOf(await this.access.space(userId, spaceId));
    const rows = await this.prisma.rehearsal.findMany({
      where: { spaceId },
      include: rehearsalIncludeFor(viewer),
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    const ctx = await loadCallContext(this.prisma, [spaceId]);
    return toRehearsalDtos(rows, ctx, viewer);
  }

  async create(
    userId: string,
    spaceId: string,
    input: CreateRehearsalInput,
    req: RequestContext,
  ): Promise<RehearsalWriteResultDto> {
    const access = await this.access.spaceManager(userId, spaceId);
    const result = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const space = await this.loadSpace(tx, spaceId);
      assertSongsInLineup(space.lineup, input.songIds);
      const ctx = await loadCallContext(tx, [spaceId]);
      const toDto = (row: RehearsalRow) =>
        toRehearsalDtos([row], ctx, viewerOf(access))[0];
      await this.assertNotDuplicate(tx, spaceId, null, input, toDto);
      const planned = await tx.rehearsal.count({ where: { spaceId } });
      assertRoom(
        planned + 1,
        LIMITS.rehearsalsPerShow,
        because('rehearsal/max', { max: LIMITS.rehearsalsPerShow }),
      );

      const created = await tx.rehearsal.create({
        data: {
          spaceId,
          ...toColumns(input),
          updatedById: access.member.id,
        },
        include: REHEARSAL_INCLUDE,
      });
      return this.withWarnings(tx, access, toDto(created));
    });

    this.realtime.publish({
      workspaceId: access.workspace.id,
      spaceId,
      entity: 'rehearsals',
      action: 'created',
      ids: [result.rehearsal.id],
      origin: req.clientId,
    });
    return result;
  }

  async update(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    input: UpdateRehearsalInput,
    req: RequestContext,
  ): Promise<RehearsalWriteResultDto> {
    const access = await this.access.spaceManager(userId, spaceId);
    const result = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const space = await this.loadSpace(tx, spaceId);
      const existing = await loadRehearsal(tx, spaceId, rehearsalId);
      const ctx = await loadCallContext(tx, [spaceId]);
      const toDto = (row: RehearsalRow) =>
        toRehearsalDtos([row], ctx, viewerOf(access))[0];
      if (existing.version !== input.version) {
        throw staleVersion(toDto(existing));
      }
      assertSongsInLineup(space.lineup, input.songIds);
      await this.assertNotDuplicate(tx, spaceId, rehearsalId, input, toDto);

      const now = Date.now();
      const columns = toColumns(input);
      // "Changed · was …": remember the old time and place when a rehearsal still ahead moves.
      const moved = isMoved(existing, columns);
      const tracksChange = moved && existing.startsAt.getTime() > now;
      // A yes to Tuesday is not a yes to Thursday: everyone answers again. Whoever moves it knows the new time, so
      // their yes stays while they are called. When it is over, nobody can answer again: a correction keeps the answers.
      if (moved && columns.endsAt.getTime() > now) {
        const memberId = access.member.id;
        const isCalled = calledMemberIds(
          input,
          ctx.partsBySongId,
          ctx.membersBySpace.get(spaceId) ?? [],
        ).includes(memberId);
        await tx.rehearsalReply.deleteMany({
          where: {
            rehearsalId,
            ...(isCalled && { NOT: { memberId, reply: 'yes' } }),
          },
        });
      }

      const updated = await tx.rehearsal.update({
        where: { id: rehearsalId },
        data: {
          ...columns,
          ...(tracksChange
            ? {
                previous: asJson({
                  startsAt: existing.startsAt.toISOString(),
                  endsAt: existing.endsAt.toISOString(),
                  location: existing.location,
                }),
                changedAt: new Date(now),
              }
            : {}),
          updatedById: access.member.id,
          version: { increment: 1 },
        },
        include: REHEARSAL_INCLUDE,
      });
      return this.withWarnings(tx, access, toDto(updated));
    });

    this.realtime.publish({
      workspaceId: access.workspace.id,
      spaceId,
      entity: 'rehearsals',
      action: 'updated',
      ids: [rehearsalId],
      origin: req.clientId,
    });
    return result;
  }

  /** The caller's own answer. */
  async reply(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    input: ReplyRehearsalInput,
    req: RequestContext,
  ): Promise<RehearsalDto> {
    const access = await this.access.space(userId, spaceId);
    const memberId = access.member.id;
    const saved = await this.prisma.$transaction((tx) =>
      this.writeReply(tx, access, rehearsalId, memberId, input, req),
    );
    this.undo.outdate(replySubject(access, rehearsalId, memberId));
    this.publishReply(access, rehearsalId, req);
    return saved.rehearsal;
  }

  /**
   * The caller's own note goes, the answer stays. A reason can be about somebody's health, so they can take it back at any
   * time: also when the rehearsal is over or does not need them any more.
   */
  async removeNote(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    req: RequestContext,
  ): Promise<RehearsalDto> {
    const access = await this.access.space(userId, spaceId);
    const memberId = access.member.id;
    const { removed, rehearsal } = await this.prisma.$transaction(
      async (tx) => {
        const removed = await tx.rehearsalReply.updateMany({
          where: {
            rehearsalId,
            rehearsal: { spaceId },
            memberId,
            NOT: { note: '' },
          },
          data: { note: '' },
        });
        const row = await loadRehearsal(tx, spaceId, rehearsalId);
        const ctx = await loadCallContext(tx, [spaceId]);
        const [rehearsal] = toRehearsalDtos([row], ctx, viewerOf(access));
        return { removed: removed.count > 0, rehearsal };
      },
    );
    // Also when an admin has replaced the answer meanwhile: only their undo still has the note then.
    this.undo.outdate(replySubject(access, rehearsalId, memberId));
    if (removed) this.publishReply(access, rehearsalId, req);
    return rehearsal;
  }

  /** An answer somebody gave by voice, written down by a show admin and marked with their name. Can be undone. */
  async setReply(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    memberId: string,
    input: ReplyRehearsalInput,
    req: RequestContext,
  ): Promise<SetReplyResultDto> {
    const access = await this.access.spaceManager(userId, spaceId);
    const { rehearsal, ...replaced } = await this.prisma.$transaction((tx) =>
      this.writeReply(tx, access, rehearsalId, memberId, input, req),
    );
    this.publishReply(access, rehearsalId, req);
    const subject = replySubject(access, rehearsalId, memberId);
    if (memberId === access.member.id) this.undo.outdate(subject);
    return {
      rehearsal,
      ...this.undo.keep(
        'replaced-reply',
        subject,
        access.member.id,
        replaced.undo,
      ),
    };
  }

  /** Undoes setReply, unless somebody has answered again or the rehearsal has moved since. */
  async restoreReply(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    memberId: string,
    { undoId }: UndoInput,
    req: RequestContext,
  ): Promise<RehearsalDto> {
    const access = await this.access.spaceManager(userId, spaceId);
    const subject = replySubject(access, rehearsalId, memberId);
    const rehearsal = await this.undo.use(
      'replaced-reply',
      subject,
      undoId,
      ({ before, writtenAt, rehearsal: then }) =>
        this.prisma.$transaction(async (tx) => {
          const open = await this.openForReply(
            tx,
            access,
            rehearsalId,
            memberId,
          );
          const now = open.reply;
          // The caller may have added a time to "late" since. Everybody else's word is newer.
          const saidBy = now?.setByName == null ? memberId : now.setById;
          const isMine = now !== null && saidBy === access.member.id;
          const isUntouched =
            isMine || now?.updatedAt.getTime() === writtenAt?.getTime();
          if (!isUntouched || isMoved(open.row, then))
            throw staleVersion(open.toDto(open.row));
          if (before) await putReplyBack(tx, before);
          else {
            await tx.rehearsalReply.deleteMany({
              where: { rehearsalId, memberId },
            });
          }
          return open.toDto(await open.reload());
        }),
    );
    this.publishReply(access, rehearsalId, req);
    return rehearsal;
  }

  async remove(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    req: RequestContext,
  ): Promise<void> {
    const access = await this.access.spaceManager(userId, spaceId);
    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.rehearsal.deleteMany({
        where: { id: rehearsalId, spaceId },
      });
      if (deleted.count === 0) throw notFound(because('rehearsal/not-here'));
    });
    this.realtime.publish({
      workspaceId: access.workspace.id,
      spaceId,
      entity: 'rehearsals',
      action: 'deleted',
      ids: [rehearsalId],
      origin: req.clientId,
    });
  }

  /** Only people who are called answer, and only while the rehearsal is not over. */
  private async openForReply(
    tx: Tx,
    access: SpaceAccess,
    rehearsalId: string,
    memberId: string,
  ) {
    const spaceId = access.space.id;
    const reload = () => loadRehearsal(tx, spaceId, rehearsalId);
    const row = await reload();
    const ctx = await loadCallContext(tx, [spaceId]);
    const toDto = (row: RehearsalRow) =>
      toRehearsalDtos([row], ctx, viewerOf(access))[0];
    if (!toDto(row).calledMemberIds.includes(memberId)) {
      throw forbidden(
        memberId === access.member.id
          ? because('rehearsal/you-not-called')
          : because('rehearsal/not-called'),
      );
    }
    if (row.endsAt.getTime() < Date.now())
      throw forbidden(because('rehearsal/over'));
    return { row, reply: replyOf(row, memberId), reload, toDto };
  }

  /** Writes one person's answer, their own or for somebody else, and says what is needed to undo it. */
  private async writeReply(
    tx: Tx,
    access: SpaceAccess,
    rehearsalId: string,
    memberId: string,
    input: ReplyRehearsalInput,
    req: RequestContext,
  ): Promise<{ rehearsal: RehearsalDto; undo: UndoData['replaced-reply'] }> {
    const open = await this.openForReply(tx, access, rehearsalId, memberId);
    const { row, reply: before } = open;
    // What the page showed. One that was open before it sent this is not checked.
    const shown = {
      startsAt: new Date(input.startsAt ?? row.startsAt),
      endsAt: new Date(input.endsAt ?? row.endsAt),
      location: input.location ?? row.location,
    };
    if (isMoved(row, shown))
      throw staleVersion(open.toDto(row), because('rehearsal/moved'));
    const isOwn = memberId === access.member.id;
    if (!isOwn && input.reply === null)
      throw validation([fieldError('body.reply', why('answer/not-yours'))]);
    // Nobody writes down somebody else's reason. "Late" may say until when.
    const note = isOwn || input.reply === 'late' ? input.note : '';
    if (!isOwn && note !== '' && !CLOCK_TIME.test(note))
      throw validation([fieldError('body.note', why('answer/only-time'))]);
    // The same answer adds nothing to what the person said themselves, so their own words stay.
    const saidAlready =
      !isOwn &&
      before?.setByName === null &&
      before.reply === input.reply &&
      note === '';
    if (input.reply === null) {
      await tx.rehearsalReply.deleteMany({ where: { rehearsalId, memberId } });
    } else if (!saidAlready) {
      const answer = {
        reply: input.reply,
        note,
        setById: isOwn ? null : access.member.id,
        setByName: isOwn ? null : req.viewer.name,
      };
      await tx.rehearsalReply.upsert({
        where: { rehearsalId_memberId: { rehearsalId, memberId } },
        create: { rehearsalId, memberId, ...answer },
        update: answer,
      });
    }
    const after = await open.reload();
    return {
      rehearsal: open.toDto(after),
      undo: {
        before,
        writtenAt: replyOf(after, memberId)?.updatedAt ?? null,
        rehearsal: shown,
      },
    };
  }

  private publishReply(
    access: SpaceAccess,
    rehearsalId: string,
    req: RequestContext,
  ): void {
    this.realtime.publish({
      workspaceId: access.workspace.id,
      spaceId: access.space.id,
      entity: 'rehearsals',
      action: 'updated',
      ids: [rehearsalId],
      origin: req.clientId,
    });
  }

  private async loadSpace(tx: Tx, spaceId: string) {
    const space = await tx.space.findUnique({
      where: { id: spaceId },
      select: { lineup: true },
    });
    if (!space) throw notFound();
    return space;
  }

  /** Same time, place, songs and cast flag as another rehearsal of this show → 409 with that rehearsal. */
  private async assertNotDuplicate(
    tx: Tx,
    spaceId: string,
    selfId: string | null,
    input: CreateRehearsalInput,
    toDto: (row: RehearsalRow) => RehearsalDto,
  ): Promise<void> {
    const candidate = {
      ...input,
      start: Date.parse(input.startsAt),
      end: Date.parse(input.endsAt),
    };
    const rows = await tx.rehearsal.findMany({
      where: { spaceId, ...(selfId ? { id: { not: selfId } } : {}) },
      include: REHEARSAL_INCLUDE,
    });
    const dup = rows.find((r) =>
      isSameRehearsal(
        {
          ...toInterval(r),
          location: r.location,
          fullCast: r.fullCast,
          songIds: parseStringArray(r.songIds),
        },
        candidate,
      ),
    );
    if (dup) {
      throw new AppError(
        409,
        'rehearsal/duplicate',
        because('rehearsal/exists'),
        { existing: toDto(dup) },
      );
    }
  }

  /** The saved rehearsal with warnings across the whole club. Never blocking. */
  private async withWarnings(
    tx: Tx,
    access: SpaceAccess,
    rehearsal: RehearsalDto,
  ): Promise<RehearsalWriteResultDto> {
    const { space } = access;
    const time = {
      start: Date.parse(rehearsal.startsAt),
      end: Date.parse(rehearsal.endsAt),
    };
    const slots = await tx.availabilitySlot.findMany({
      where: {
        memberId: { in: rehearsal.calledMemberIds },
        startsAt: { lt: new Date(time.end) },
        endsAt: { gt: new Date(time.start) },
      },
      select: { memberId: true, startsAt: true, endsAt: true },
    });
    const slotsByMember: Record<string, Interval[]> = {};
    for (const s of slots) {
      (slotsByMember[s.memberId] ??= []).push(toInterval(s));
    }

    const warnings = rehearsalWarnings(
      { ...rehearsal, ...time },
      {
        others: await clubRehearsals(tx, space.workspaceId, time),
        slotsByMember,
        now: Date.now(),
        showAt: space.eventAt.getTime(),
      },
    );
    return { rehearsal, warnings: await warningsFor(tx, access, warnings) };
  }
}

/**
 * What this person may read of the warnings about a rehearsal. Who is free, and who is needed in a show they cannot open, is
 * only for whoever still plans this one.
 */
export async function warningsFor(
  db: Db,
  access: SpaceAccess,
  warnings: RehearsalWarning[],
): Promise<RehearsalWarning[]> {
  const theirs = await db.spaceMember.findMany({
    where: { memberId: access.member.id },
    select: { spaceId: true },
  });
  const canOpen = (spaceId: string | null) =>
    access.isWorkspaceAdmin || theirs.some((s) => s.spaceId === spaceId);
  const isOver = isOverFor(access);
  return warnings.flatMap((w) => {
    if (w.type === 'not-free') return isOver ? [] : w;
    if (w.type !== 'double-booked' || canOpen(w.spaceId)) return w;
    return isOver ? [] : { ...w, spaceId: null };
  });
}

/** Every song of the run order must be in this show's lineup. */
export function assertSongsInLineup(
  lineupJson: unknown,
  songIds: string[],
): void {
  const inLineup = new Set(lineupSongIds(parseLineup(lineupJson)));
  const errors = songIds.flatMap((id, i) =>
    inLineup.has(id)
      ? []
      : [fieldError(`body.songIds.${i}`, why('song/not-in-this-lineup'))],
  );
  if (errors.length > 0) throw validation(errors);
}
