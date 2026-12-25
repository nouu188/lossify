import { Injectable } from '@nestjs/common';
import { AccessService, isOverFor } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  fieldError,
  forbidden,
  notFound,
  staleVersion,
  validation,
} from '../../common/app-error';
import { putReplyBack } from '../../common/data-cleanup';
import { lockSpace } from '../../common/db-locks';
import {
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
import type { Prisma, RehearsalReply } from '../../generated/prisma/client';
import { LIMITS } from '../../contracts/api';
import {
  HOUR,
  calledMemberIds,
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
import { loadPolls, namesIn } from './poll-loader';
import type { PollRow } from './poll-loader';
import { otherTimes } from './poll-mapper';
import type { Cast, OwnRehearsal, PollReader } from './poll-mapper';
import { insertRehearsal, moveRehearsal } from './rehearsal-writes';

/** Parts of every song and the members of every show, used to derive called people. */
export interface CallContext {
  partsBySongId: Record<string, SongPart[]>;
  titleOf: Map<string, string>;
  membersBySpace: Map<string, string[]>;
}

/** What a RehearsalDto says besides its own row: who is needed, and which other times are possible. */
export interface RehearsalContext extends CallContext {
  /** By their id, which is that of the rehearsal. */
  polls: Map<string, PollRow>;
  reader: Pick<PollReader, 'own' | 'names' | 'now'>;
}

/** `songIds` keeps this small when many shows are asked for; without it, all songs of the shows are read. */
export async function loadCallContext(
  db: Db,
  spaceIds: string[],
  songIds?: string[],
): Promise<CallContext> {
  const partsBySongId: Record<string, SongPart[]> = {};
  const titleOf = new Map<string, string>();
  const membersBySpace = new Map<string, string[]>();
  if (spaceIds.length === 0) return { partsBySongId, titleOf, membersBySpace };
  const songs = await db.spaceSong.findMany({
    where: {
      spaceId: { in: spaceIds },
      ...(songIds && { id: { in: songIds } }),
    },
    select: { id: true, title: true, parts: true },
  });
  for (const song of songs) {
    partsBySongId[song.id] = parseParts(song.parts);
    titleOf.set(song.id, song.title);
  }
  const members = await db.spaceMember.findMany({
    where: { spaceId: { in: spaceIds } },
    select: { spaceId: true, memberId: true },
  });
  for (const id of spaceIds) membersBySpace.set(id, []);
  for (const m of members) membersBySpace.get(m.spaceId)?.push(m.memberId);
  return { partsBySongId, titleOf, membersBySpace };
}

export const castOf = (ctx: CallContext, spaceId: string): Cast => ({
  partsBySongId: ctx.partsBySongId,
  titleOf: ctx.titleOf,
  memberIds: ctx.membersBySpace.get(spaceId) ?? [],
});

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

/** Rehearsals of the club that need this person around the times of these polls, with the names of their shows. */
export async function ownRehearsals(
  db: Db,
  access: Pick<SpaceAccess, 'workspace' | 'member'>,
  polls: PollRow[],
  now: number,
): Promise<OwnRehearsal[]> {
  const starts = polls
    .flatMap((poll) => poll.times.map((time) => time.startsAt.getTime()))
    .filter((start) => start > now);
  if (starts.length === 0) return [];
  const range = {
    start: Math.min(...starts),
    end: Math.max(...starts) + LIMITS.rehearsalMaxHours * HOUR,
  };
  const planned = await clubRehearsals(db, access.workspace.id, range);
  const own = planned.filter((r) =>
    r.calledMemberIds.includes(access.member.id),
  );
  if (own.length === 0) return [];
  const shows = await db.space.findMany({
    where: { id: { in: own.map((r) => r.spaceId) } },
    select: { id: true, name: true },
  });
  return own.map(({ id, spaceId, start, end }) => ({
    ...{ id, start, end },
    show: shows.find((show) => show.id === spaceId)?.name ?? '',
  }));
}

/** For the rehearsals of one show. `which`: of their polls, those of rehearsals that are set. */
export async function loadRehearsalContext(
  db: Db,
  access: SpaceAccess,
  which: Prisma.RehearsalPollWhereInput = { rehearsalId: { not: null } },
): Promise<RehearsalContext> {
  const spaceId = access.space.id;
  const now = Date.now();
  const polls = await loadPolls(db, { ...which, spaceId });
  return {
    ...(await loadCallContext(db, [spaceId])),
    polls: new Map(polls.map((poll) => [poll.id, poll])),
    reader: {
      own: await ownRehearsals(db, access, polls, now),
      names: await namesIn(db, polls),
      now,
    },
  };
}

/**
 * DTOs for rehearsal rows of shows this viewer opens; each row's called people come from its own show. `runs`: they manage the
 * show, also where `viewer` is cut down to their own answers.
 */
export function toRehearsalDtos(
  rows: RehearsalRow[],
  ctx: RehearsalContext,
  viewer: ShowViewer,
  runs = viewer.canManage,
): RehearsalDto[] {
  return rows.map((r) => {
    const cast = castOf(ctx, r.spaceId);
    return toRehearsalDto(
      r,
      cast.partsBySongId,
      cast.memberIds,
      viewer,
      otherTimes(ctx.polls.get(r.id), r, cast, {
        ...ctx.reader,
        memberId: viewer.memberId,
        canManage: runs,
      }),
    );
  });
}

export const viewerOf = (access: SpaceAccess): ShowViewer => ({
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
export async function loadRehearsal(
  tx: Db,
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
    const access = await this.access.space(userId, spaceId);
    const viewer = viewerOf(access);
    const rows = await this.prisma.rehearsal.findMany({
      where: { spaceId },
      include: rehearsalIncludeFor(viewer),
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    const ctx = await loadRehearsalContext(this.prisma, access);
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
      const space = await loadSpace(tx, spaceId);
      assertSongsInLineup(space.lineup, input.songIds);
      const ctx = await loadRehearsalContext(tx, access);
      const toDto = (row: RehearsalRow) =>
        toRehearsalDtos([row], ctx, viewerOf(access))[0];
      const created = await insertRehearsal(tx, access, input, toDto);
      return withWarnings(tx, access, toDto(created));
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
      const space = await loadSpace(tx, spaceId);
      const existing = await loadRehearsal(tx, spaceId, rehearsalId);
      const ctx = await loadRehearsalContext(tx, access);
      const toDto = (row: RehearsalRow) =>
        toRehearsalDtos([row], ctx, viewerOf(access))[0];
      if (existing.version !== input.version) {
        throw staleVersion(toDto(existing));
      }
      assertSongsInLineup(space.lineup, input.songIds);
      const called = calledMemberIds(
        input,
        ctx.partsBySongId,
        ctx.membersBySpace.get(spaceId) ?? [],
      );
      const updated = await moveRehearsal(
        tx,
        access,
        existing,
        input,
        called,
        toDto,
      );
      // The other times that were possible for it can be gone now.
      const after = await loadRehearsalContext(tx, access);
      const [dto] = toRehearsalDtos([updated], after, viewerOf(access));
      return withWarnings(tx, access, dto);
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
        const ctx = await loadRehearsalContext(tx, access);
        const [rehearsal] = toRehearsalDtos([row], ctx, viewerOf(access));
        return { removed: removed.count > 0, rehearsal };
      },
    );
    // Also when an admin has replaced the answer meanwhile, or a new time was set: only their undo still has the note then.
    this.undo.outdate(replySubject(access, rehearsalId, memberId));
    this.undo.removeNote(rehearsalId, memberId);
    if (removed) this.publishReply(access, rehearsalId, req);
    return rehearsal;
  }

  /**
   * An answer somebody gave by voice, written down by a show admin and marked with their name. Can be undone. Like an answer to a
   * time that is only being chosen, until the show is over.
   */
  async setReply(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    memberId: string,
    input: ReplyRehearsalInput,
    req: RequestContext,
  ): Promise<SetReplyResultDto> {
    const access = await this.access.planner(userId, spaceId);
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
    const access = await this.access.planner(userId, spaceId);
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
    const ctx = await loadRehearsalContext(tx, access);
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
}

export async function loadSpace(tx: Tx, spaceId: string) {
  const space = await tx.space.findUnique({
    where: { id: spaceId },
    select: { lineup: true },
  });
  if (!space) throw notFound();
  return space;
}

/**
 * The saved rehearsal with warnings across the whole club. Never blocking. A time that suits everybody can be set by somebody who
 * does not run the show: for them the free time of the others is not even read.
 */
export async function withWarnings(
  tx: Tx,
  access: SpaceAccess,
  rehearsal: RehearsalDto,
): Promise<RehearsalWriteResultDto> {
  const { space } = access;
  const time = {
    start: Date.parse(rehearsal.startsAt),
    end: Date.parse(rehearsal.endsAt),
  };
  const slots = access.canManage
    ? await tx.availabilitySlot.findMany({
        where: {
          memberId: { in: rehearsal.calledMemberIds },
          startsAt: { lt: new Date(time.end) },
          endsAt: { gt: new Date(time.start) },
        },
        select: { memberId: true, startsAt: true, endsAt: true },
      })
    : [];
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

/**
 * What this person may read of the warnings about a rehearsal. Who is free, and who is needed in a show they cannot open, is
 * only for whoever still plans this one. Whoever does not run it reads nothing about other people.
 */
export async function warningsFor(
  db: Db,
  access: SpaceAccess,
  warnings: RehearsalWarning[],
): Promise<RehearsalWarning[]> {
  if (!access.canManage) return warnings.filter((w) => !('memberIds' in w));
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
