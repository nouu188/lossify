import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  fieldError,
  forbidden,
  notFound,
  staleVersion,
  validation,
} from '../../common/app-error';
import { lockSpace } from '../../common/db-locks';
import { asJson, parseStringArray } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import { REHEARSAL_INCLUDE } from '../../common/mappers';
import type { RehearsalRow } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import type { UndoData, UndoSubject } from '../../common/undo-memory';
import { LIMITS } from '../../contracts/api';
import type {
  AnswerPollInput,
  ChooseAgainInput,
  CreateRehearsalInput,
  PollTimeDto,
  RehearsalPollDto,
  SetTimeInput,
  SetTimeResultDto,
  StartPollInput,
  SuggestTimeInput,
  UndoInput,
  UnsetTimeResultDto,
  UpdatePollInput,
} from '../../contracts/api';
import {
  MINUTE,
  answerDay,
  calledMemberIds,
  endsSameDay,
  todayYmd,
} from '../../contracts/logic';
import { because, why } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Db, Tx } from '../../database/prisma.service';
import { RealtimeHub } from '../realtime/realtime.hub';
import type { PollRow, PollTimeRow } from './poll-loader';
import { byAnswerDay, toPollDto } from './poll-mapper';
import {
  assertNeeded,
  assertPossible,
  assertRoomForPoll,
  assertRoomForTimes,
  closed,
  hasBegun,
  notChoosing,
  timeOf,
  whyNotRemoved,
  whyNotSet,
} from './poll-rules';
import type { Choice } from './poll-rules';
import {
  askAgain,
  keepOnlyWishes,
  saveAnswer,
  takeBackWishes,
  undoSetTime,
} from './poll-writes';
import {
  assertNotDuplicate,
  insertRehearsal,
  moveRehearsal,
} from './rehearsal-writes';
import {
  assertSongsInLineup,
  castOf,
  loadRehearsal,
  loadRehearsalContext,
  loadSpace,
  toRehearsalDtos,
  viewerOf,
  withWarnings,
} from './rehearsals.service';
import type { RehearsalContext } from './rehearsals.service';

/** Choosing the time of a rehearsal together: of one without a time yet, or other times for one that is set. */
@Injectable()
export class RehearsalPollsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly realtime: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /** Those of the show without a rehearsal. Of one that is set: RehearsalDto.again. */
  async list(userId: string, spaceId: string): Promise<RehearsalPollDto[]> {
    const access = await this.access.space(userId, spaceId);
    const ctx = await loadRehearsalContext(this.prisma, access, {
      rehearsalId: null,
    });
    return [...ctx.polls.values()]
      .flatMap((poll) => toDto(poll, null, ctx, access) ?? [])
      .sort(byAnswerDay);
  }

  async start(
    userId: string,
    spaceId: string,
    { times, ...facts }: StartPollInput,
    req: RequestContext,
  ): Promise<RehearsalPollDto> {
    const access = await this.access.spaceManager(userId, spaceId);
    const { dto, isNew } = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const space = await loadSpace(tx, spaceId);
      assertSongsInLineup(space.lineup, facts.songIds);
      const ctx = await loadRehearsalContext(tx, access, { rehearsalId: null });
      const polls = [...ctx.polls.values()];
      const same = polls.find((poll) =>
        isSamePoll(poll, facts, times, ctx.reader.now),
      );
      if (same) {
        const { dto } = await this.open(tx, access, same.id);
        return { dto, isNew: false };
      }
      assertRoomForPoll(polls.length + 1);
      const { id } = await tx.rehearsalPoll.create({
        data: {
          ...facts,
          spaceId,
          state: 'open',
          songIds: asJson(facts.songIds),
        },
      });
      const choice: Choice = {
        id,
        rehearsal: null,
        minutes: facts.minutes,
        called: calledFor(ctx, spaceId, facts),
        times: [],
        answerBy: '',
      };
      const pathOf = (i: number) => `body.times.${i}`;
      await this.addTimes(tx, access, choice, times, pathOf);
      const { dto } = await this.open(tx, access, id);
      return { dto, isNew: true };
    });
    if (isNew)
      this.publish(access, req, 'rehearsal-polls', 'created', [dto.id]);
    return dto;
  }

  /** Of one without a time yet. */
  async update(
    userId: string,
    spaceId: string,
    pollId: string,
    { addTimes, removeTimeIds, version, ...facts }: UpdatePollInput,
    req: RequestContext,
  ): Promise<RehearsalPollDto> {
    const access = await this.access.spaceManager(userId, spaceId);
    const saved = await this.prisma.$transaction(async (tx) => {
      const { row, dto, ctx } = await this.withoutTime(tx, access, pollId);
      if (row.version !== version) throw staleVersion(dto);
      const space = await loadSpace(tx, spaceId);
      assertSongsInLineup(space.lineup, facts.songIds);
      const isLonger = facts.minutes > row.minutes;
      const { timezone } = access.workspace;
      const fits = (time: PollTimeDto) =>
        removeTimeIds.includes(time.id) ||
        endsSameDay(Date.parse(time.startsAt), facts.minutes, timezone);
      if (isLonger && !dto.times.every(fits))
        throw validation([
          fieldError('body.minutes', why('poll/past-midnight')),
        ]);

      await tx.rehearsalPoll.update({
        where: { id: pollId },
        data: {
          ...facts,
          // Longer than people were once asked about: it still says so.
          minutesBefore:
            facts.minutes > (row.minutesBefore ?? Infinity)
              ? row.minutesBefore
              : null,
          songIds: asJson(facts.songIds),
          version: { increment: 1 },
        },
      });
      const choice: Choice = {
        id: pollId,
        rehearsal: null,
        minutes: facts.minutes,
        called: calledFor(ctx, spaceId, facts),
        times: onList(row, dto),
        answerBy: row.answerBy,
      };
      await this.changeTimes(tx, access, choice, addTimes, removeTimeIds);
      if (isLonger) await askAgain(tx, pollId, access.member.id, row.minutes);
      return (await this.open(tx, access, pollId)).dto;
    });
    this.publish(access, req, 'rehearsal-polls', 'updated', [pollId]);
    return saved;
  }

  /** Of one without a time yet. */
  async cancel(
    userId: string,
    spaceId: string,
    pollId: string,
    req: RequestContext,
  ): Promise<void> {
    const access = await this.access.spaceManager(userId, spaceId);
    await this.prisma.$transaction(async (tx) => {
      await this.withoutTime(tx, access, pollId);
      await tx.rehearsalPoll.delete({ where: { id: pollId } });
    });
    this.publish(access, req, 'rehearsal-polls', 'deleted', [pollId]);
  }

  /** The caller's own answers, or those that somebody gave to a show admin by voice. */
  async answer(
    userId: string,
    spaceId: string,
    pollId: string,
    memberId: string,
    { answers }: AnswerPollInput,
    req: RequestContext,
  ): Promise<RehearsalPollDto> {
    const access = await this.access.space(userId, spaceId);
    const isOwn = memberId === access.member.id;
    if (!isOwn) await this.access.planner(userId, spaceId);
    const writer = isOwn
      ? null
      : { memberId: access.member.id, name: req.viewer.name };
    const saved = await this.prisma.$transaction(async (tx) => {
      const { row, dto, ctx } = await this.openForAll(tx, access, pollId);
      if (!dto.calledMemberIds.includes(memberId))
        throw forbidden(
          isOwn
            ? because('rehearsal/you-not-called')
            : because('rehearsal/not-called'),
        );
      for (const { timeId } of answers) {
        timeOf(dto, timeId);
        const said = row.times
          .find((time) => time.id === timeId)
          ?.answers.find((a) => a.memberId === memberId);
        if (!isOwn && said?.setByName === null) {
          const name = ctx.reader.names.get(memberId) ?? '';
          throw forbidden(because('poll/own-word', { name }));
        }
      }
      for (const { timeId, reply } of answers)
        await saveAnswer(tx, timeId, memberId, reply, writer);
      return this.open(tx, access, pollId);
    });
    this.publishChange(access, req, saved.rehearsal, pollId);
    return saved.dto;
  }

  /** One more time for everybody to answer. */
  async suggest(
    userId: string,
    spaceId: string,
    pollId: string,
    { startsAt }: SuggestTimeInput,
    req: RequestContext,
  ): Promise<RehearsalPollDto> {
    const access = await this.access.space(userId, spaceId);
    const saved = await this.prisma.$transaction(async (tx) => {
      const poll = await this.openForAll(tx, access, pollId);
      const { row, dto, rehearsal } = poll;
      if (!access.canManage) assertNeeded(dto.calledMemberIds, access);
      const choice: Choice = {
        id: pollId,
        rehearsal,
        minutes: dto.minutes,
        called: dto.calledMemberIds,
        times: onList(row, dto),
        answerBy: row.answerBy,
      };
      await this.addTimes(tx, access, choice, [startsAt], () => STARTS_AT);
      return this.open(tx, access, pollId);
    });
    this.publishChange(access, req, saved.rehearsal, pollId);
    return saved.dto;
  }

  /** While somebody only suggests another time for a rehearsal that is set, this takes back the caller's own suggestion. */
  async removeTime(
    userId: string,
    spaceId: string,
    pollId: string,
    timeId: string,
    req: RequestContext,
  ): Promise<void> {
    const access = await this.access.space(userId, spaceId);
    const rehearsal = await this.prisma.$transaction(async (tx) => {
      const poll = await this.open(tx, access, pollId);
      const { row, dto, rehearsal } = poll;
      if (dto.state === 'kept') throw notChoosing(poll, access);
      const time = timeOf(dto, timeId);
      if (!time.canRemove) throw forbidden(whyNotRemoved(dto, time, access));
      if (dto.state === 'open')
        await tx.pollTime.delete({ where: { id: timeId } });
      else {
        const wished = row.times.filter(({ id }) => id === timeId);
        await takeBackWishes(tx, wished, access.member.id);
        await tx.rehearsalPoll.deleteMany({
          where: { id: pollId, times: { none: {} } },
        });
      }
      return rehearsal;
    });
    this.publishChange(access, req, rehearsal, pollId);
  }

  /** The rehearsal is at this time now, and what people said about it are their answers. */
  async set(
    userId: string,
    spaceId: string,
    pollId: string,
    input: SetTimeInput,
    req: RequestContext,
  ): Promise<SetTimeResultDto> {
    const access = await this.access.space(userId, spaceId);
    const { result, kept } = await this.prisma.$transaction(async (tx) => {
      const poll = await this.open(tx, access, pollId);
      const { row, dto, rehearsal, ctx } = poll;
      if (dto.state === 'kept') throw notChoosing(poll, access);
      if (dto.version !== input.version) throw staleVersion(dto);
      const time = timeOf(dto, input.timeId);
      if (!time.canSet) throw forbidden(whyNotSet(dto, time, access));
      const location = dto.location || input.location;
      if (!location)
        throw validation([
          fieldError('body.location', why('rehearsal/no-place')),
        ]);

      const { calledMemberIds } = dto;
      const facts: CreateRehearsalInput = {
        startsAt: time.startsAt,
        endsAt: time.endsAt,
        location,
        note: dto.note,
        fullCast: dto.fullCast,
        songIds: dto.songIds,
      };
      const toDto = (row: RehearsalRow) =>
        toRehearsalDtos([row], ctx, viewerOf(access))[0];
      await tx.rehearsalPoll.delete({ where: { id: pollId } });
      if (rehearsal)
        await moveRehearsal(
          tx,
          access,
          rehearsal,
          facts,
          calledMemberIds,
          toDto,
        );
      else
        await insertRehearsal(tx, access, facts, toDto, {
          id: pollId,
          version: row.version + 1,
          changedAt: new Date(),
        });
      const said = row.times.find(({ id }) => id === time.id)?.answers ?? [];
      for (const { memberId, reply, setById, setByName } of said) {
        if (!calledMemberIds.includes(memberId)) continue;
        const answer = { reply, note: '', setById, setByName };
        await tx.rehearsalReply.upsert({
          where: { rehearsalId_memberId: { rehearsalId: pollId, memberId } },
          create: { rehearsalId: pollId, memberId, ...answer },
          update: answer,
        });
      }

      const after = await loadRehearsal(tx, spaceId, pollId);
      const newCtx = await loadRehearsalContext(tx, access);
      const [saved] = toRehearsalDtos([after], newCtx, viewerOf(access));
      const kept: UndoData['set-time'] = {
        poll: row,
        before: rehearsal,
        timeId: time.id,
        after,
        asAdmin: access.canManage,
      };
      return { result: await withWarnings(tx, access, saved), kept };
    });

    const { poll, before } = kept;
    this.publish(access, req, 'rehearsals', before ? 'updated' : 'created', [
      pollId,
    ]);
    if (!before)
      this.publish(access, req, 'rehearsal-polls', 'deleted', [pollId]);
    return {
      ...result,
      ...this.undo.keep(
        'set-time',
        undoSubject(access, pollId),
        access.member.id,
        kept,
        peopleIn(poll, before),
      ),
    };
  }

  /** The rehearsal stays at the time it has. */
  async keep(
    userId: string,
    spaceId: string,
    pollId: string,
    req: RequestContext,
  ): Promise<void> {
    const access = await this.access.spaceManager(userId, spaceId);
    const isNew = await this.prisma.$transaction(async (tx) => {
      const { row, rehearsal, ctx } = await this.read(tx, access, pollId);
      if (!rehearsal) throw notFound(because('rehearsal/not-here'));
      if (!row || hasBegun(rehearsal)) throw closed(rehearsal, ctx, access);
      if (row.state === 'kept') return false;
      if (row.state === 'open') await keepOnlyWishes(tx, row.times);
      await tx.rehearsalPoll.update({
        where: { id: pollId },
        data: { state: 'kept', answerBy: '' },
      });
      return true;
    });
    if (isNew) this.publish(access, req, 'rehearsals', 'updated', [pollId]);
  }

  /** Everybody needed is asked about other times. The rehearsal keeps its own until one of them is set. */
  async chooseAgain(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    input: ChooseAgainInput,
    req: RequestContext,
  ): Promise<RehearsalPollDto> {
    const access = await this.access.spaceManager(userId, spaceId);
    const saved = await this.prisma.$transaction(async (tx) => {
      const poll = await this.ofRehearsal(tx, access, rehearsalId);
      const { row, dto, rehearsal, ctx } = poll;
      if (rehearsal.version !== input.version)
        throw staleVersion(
          toRehearsalDtos([rehearsal], ctx, viewerOf(access))[0],
        );
      const isOpen = row?.state === 'open';
      const times = row && dto ? onList(row, dto) : [];
      await tx.rehearsalPoll.upsert({
        where: { id: rehearsalId },
        create: newPollOf(rehearsal, 'open'),
        update: { state: 'open' },
      });
      // A wish that nobody has any more was a time for nobody. It does not become one for everybody.
      if (!isOpen)
        await tx.pollTime.deleteMany({
          where: {
            pollId: rehearsalId,
            id: { notIn: times.map((time) => time.id) },
          },
        });
      const answerBy = isOpen ? row.answerBy : '';
      const choice = { ...poll.choice, times, answerBy };
      const { addTimes, removeTimeIds } = input;
      await this.changeTimes(tx, access, choice, addTimes, removeTimeIds);
      await tx.rehearsal.update({
        where: { id: rehearsalId },
        data: { version: { increment: 1 }, updatedById: access.member.id },
      });
      return (await this.open(tx, access, rehearsalId)).dto;
    });
    this.publish(access, req, 'rehearsals', 'updated', [rehearsalId]);
    return saved;
  }

  /** Another time for a rehearsal that is set, by somebody for whom this one does not work. */
  async suggestOther(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    { startsAt }: SuggestTimeInput,
    req: RequestContext,
  ): Promise<RehearsalPollDto> {
    const access = await this.access.space(userId, spaceId);
    const saved = await this.prisma.$transaction(async (tx) => {
      const poll = await this.ofRehearsal(tx, access, rehearsalId);
      const { row, dto, rehearsal, choice } = poll;
      assertNeeded(choice.called, access);
      if (row?.state === 'open') {
        const times = dto ? onList(row, dto) : [];
        const open = { ...choice, times, answerBy: row.answerBy };
        await this.addTimes(tx, access, open, [startsAt], () => STARTS_AT);
      } else {
        const mine = rehearsal.replies.find(
          (r) => r.memberId === access.member.id,
        );
        if (mine?.reply !== 'late' && mine?.reply !== 'no')
          throw forbidden(because('poll/answer-first'));
        if (row?.state === 'kept') throw forbidden(because('poll/decided'));
        assertPossible(access, choice, [startsAt], () => STARTS_AT);
        await this.wish(tx, access, choice, row, new Date(startsAt));
      }
      return (await this.open(tx, access, rehearsalId)).dto;
    });
    this.publish(access, req, 'rehearsals', 'updated', [rehearsalId]);
    return saved;
  }

  /** Undoes `set`, for whoever did it. */
  async unset(
    userId: string,
    spaceId: string,
    rehearsalId: string,
    { undoId }: UndoInput,
    req: RequestContext,
  ): Promise<UnsetTimeResultDto> {
    const access = await this.access.space(userId, spaceId);
    const { poll, hadTime } = await this.undo.use(
      'set-time',
      undoSubject(access, rehearsalId),
      undoId,
      (kept) =>
        this.prisma.$transaction(async (tx) => {
          await lockSpace(tx, spaceId);
          if (kept.asAdmin && !access.canManage)
            throw forbidden(because('show/only-admins'));
          const now = await loadRehearsal(tx, spaceId, rehearsalId);
          const ctx = await loadRehearsalContext(tx, access);
          const toDto = (row: RehearsalRow) =>
            toRehearsalDtos([row], ctx, viewerOf(access))[0];
          const { before, after } = kept;
          if (
            now.version !== after.version ||
            ctx.polls.has(rehearsalId) ||
            hasBegun(now) ||
            (before && hasBegun(before))
          )
            throw staleVersion(toDto(now));
          if (before) {
            // Somebody may have planned another one for the time that was free again.
            const { startsAt, endsAt } = before;
            await assertNotDuplicate(tx, { ...now, startsAt, endsAt }, toDto);
          } else {
            const where = { spaceId, rehearsalId: null };
            assertRoomForPoll((await tx.rehearsalPoll.count({ where })) + 1);
          }
          await undoSetTime(tx, kept, now, access.member.id);
          const { dto } = await this.read(tx, access, rehearsalId);
          return { poll: dto, hadTime: before !== null };
        }),
    );
    this.publish(access, req, 'rehearsals', hadTime ? 'updated' : 'deleted', [
      rehearsalId,
    ]);
    if (!hadTime)
      this.publish(access, req, 'rehearsal-polls', 'created', [rehearsalId]);
    return { poll };
  }

  /** Whatever is there of a poll and its rehearsal. `dto`: what this person reads of it, null = nothing. */
  private async read(db: Db, access: SpaceAccess, pollId: string) {
    const rehearsal = await db.rehearsal.findFirst({
      where: { id: pollId, spaceId: access.space.id },
      include: REHEARSAL_INCLUDE,
    });
    const ctx = await loadRehearsalContext(db, access, {});
    const row = ctx.polls.get(pollId) ?? null;
    const dto = row && toDto(row, rehearsal, ctx, access);
    return { row, dto, rehearsal, ctx };
  }

  /**
   * A poll that this person reads something of. 404 when it and its rehearsal are gone, 409 with the rehearsal when only that is
   * left: a time was set, or it has begun.
   */
  private async open(tx: Tx, access: SpaceAccess, pollId: string) {
    await lockSpace(tx, access.space.id);
    const { row, dto, rehearsal, ctx } = await this.read(tx, access, pollId);
    if (row && dto) return { row, dto, rehearsal, ctx };
    if (rehearsal) throw closed(rehearsal, ctx, access);
    throw notFound(because('rehearsal/not-here'));
  }

  /** One that everybody needed is asked about. */
  private async openForAll(tx: Tx, access: SpaceAccess, pollId: string) {
    const poll = await this.open(tx, access, pollId);
    if (poll.dto.state !== 'open') throw notChoosing(poll, access);
    return poll;
  }

  /** One that is about a rehearsal without a time. */
  private async withoutTime(tx: Tx, access: SpaceAccess, pollId: string) {
    const poll = await this.open(tx, access, pollId);
    if (poll.rehearsal) throw closed(poll.rehearsal, poll.ctx, access);
    return poll;
  }

  /** A rehearsal that is set and has not begun, with the poll about it if there is one. */
  private async ofRehearsal(tx: Tx, access: SpaceAccess, id: string) {
    await lockSpace(tx, access.space.id);
    const { rehearsal, ...poll } = await this.read(tx, access, id);
    if (!rehearsal) throw notFound(because('rehearsal/not-here'));
    if (hasBegun(rehearsal)) throw closed(rehearsal, poll.ctx, access);
    const { startsAt, endsAt, spaceId, fullCast } = rehearsal;
    const songIds = parseStringArray(rehearsal.songIds);
    const choice: Choice = {
      id,
      rehearsal,
      minutes: (endsAt.getTime() - startsAt.getTime()) / MINUTE,
      called: calledFor(poll.ctx, spaceId, { fullCast, songIds }),
      times: [],
      answerBy: '',
    };
    return { ...poll, rehearsal, choice };
  }

  /** What is not named stays: somebody may have suggested it meanwhile. */
  private async changeTimes(
    tx: Tx,
    access: SpaceAccess,
    choice: Choice,
    addTimes: string[],
    removeTimeIds: string[],
  ): Promise<void> {
    // Taken off and added in one go: it stays, with its answers.
    const isAdded = ({ startsAt }: PollTimeRow) =>
      addTimes.some((at) => Date.parse(at) === startsAt.getTime());
    const times = choice.times.filter(
      (time) => !removeTimeIds.includes(time.id) || isAdded(time),
    );
    if (times.length + addTimes.length === 0)
      throw validation([
        fieldError(
          'body.addTimes',
          why(choice.times.length === 0 ? 'poll/none' : 'poll/last-time'),
        ),
      ]);
    await tx.pollTime.deleteMany({
      where: {
        pollId: choice.id,
        id: { in: removeTimeIds, notIn: times.map((time) => time.id) },
      },
    });
    const pathOf = (i: number) => `body.addTimes.${i}`;
    await this.addTimes(tx, access, { ...choice, times }, addTimes, pathOf);
  }

  /** Whoever adds a time can come then, if they are needed. For one that is on the list already that is all. */
  private async addTimes(
    tx: Tx,
    access: SpaceAccess,
    choice: Choice,
    starts: string[],
    pathOf: (index: number) => string,
  ): Promise<void> {
    assertPossible(access, choice, starts, pathOf);
    const { id, times, called } = choice;
    const memberId = access.member.id;
    const isNeeded = called.includes(memberId);
    const added: Date[] = [];
    for (const start of starts.map((at) => new Date(at))) {
      const there = times.find(
        (time) => time.startsAt.getTime() === start.getTime(),
      );
      if (!there) added.push(start);
      else if (isNeeded) await saveAnswer(tx, there.id, memberId, 'yes');
    }
    assertRoomForTimes(access, times, added.length);
    for (const startsAt of added)
      await tx.pollTime.create({
        data: {
          pollId: id,
          startsAt,
          suggestedById: access.canManage ? null : memberId,
          ...(isNeeded && { answers: { create: { memberId, reply: 'yes' } } }),
        },
      });

    // People need time to answer a new one too, when the day to answer by is over or there was nothing left to answer.
    const now = Date.now();
    const { timezone } = access.workspace;
    const isLate = times.length === 0 || choice.answerBy < todayYmd(timezone);
    if (choice.answerBy !== '' && !(isLate && added.length > 0)) return;
    const all = [...times.map((time) => time.startsAt), ...added];
    await tx.rehearsalPoll.update({
      where: { id },
      data: {
        answerBy: answerDay(
          all.map((start) => start.getTime()),
          now,
          timezone,
        ),
      },
    });
  }

  /** One wish each: another one takes the place of the first. The same time as somebody else's is a second name. */
  private async wish(
    tx: Tx,
    access: SpaceAccess,
    { id, rehearsal, called }: Choice,
    row: PollRow | null,
    startsAt: Date,
  ): Promise<void> {
    const memberId = access.member.id;
    const times = row?.times ?? [];
    const there = times.find(
      (time) => time.startsAt.getTime() === startsAt.getTime(),
    );
    await takeBackWishes(
      tx,
      times.filter((time) => time !== there),
      memberId,
    );
    if (there) {
      if (!there.answers.some((answer) => answer.reply === 'yes'))
        await tx.pollTime.update({
          where: { id: there.id },
          data: { suggestedById: memberId },
        });
      await saveAnswer(tx, there.id, memberId, 'yes');
      return;
    }
    if (rehearsal && !row)
      await tx.rehearsalPoll.create({ data: newPollOf(rehearsal, 'asked') });
    const others = await tx.pollTime.count({
      where: {
        pollId: id,
        startsAt: { gt: new Date() },
        answers: { some: { reply: 'yes', memberId: { in: called } } },
      },
    });
    assertRoom(others + 1, LIMITS.suggestionsPerPoll, because('poll/full'));
    await tx.pollTime.create({
      data: {
        pollId: id,
        startsAt,
        suggestedById: memberId,
        answers: { create: { memberId, reply: 'yes' } },
      },
    });
  }

  /** Other times for a rehearsal that is set travel with it. */
  private publishChange(
    access: SpaceAccess,
    req: RequestContext,
    rehearsal: RehearsalRow | null,
    pollId: string,
  ): void {
    const entity = rehearsal ? 'rehearsals' : 'rehearsal-polls';
    this.publish(access, req, entity, 'updated', [pollId]);
  }

  private publish(
    access: SpaceAccess,
    req: RequestContext,
    entity: 'rehearsals' | 'rehearsal-polls',
    action: 'created' | 'updated' | 'deleted',
    ids: string[],
  ): void {
    this.realtime.publish({
      workspaceId: access.workspace.id,
      spaceId: access.space.id,
      entity,
      action,
      ids,
      origin: req.clientId,
    });
  }
}

/** Where a refusal points to when only one time is sent. */
const STARTS_AT = 'body.startsAt';

const undoSubject = (
  access: SpaceAccess,
  rehearsalId: string,
): UndoSubject => ({
  workspaceId: access.workspace.id,
  spaceId: access.space.id,
  memberId: access.member.id,
  rehearsalId,
});

const toDto = (
  poll: PollRow,
  rehearsal: RehearsalRow | null,
  ctx: RehearsalContext,
  access: SpaceAccess,
) =>
  toPollDto(poll, rehearsal, castOf(ctx, poll.spaceId), {
    ...ctx.reader,
    ...viewerOf(access),
  });

const calledFor = (
  ctx: RehearsalContext,
  spaceId: string,
  facts: { fullCast: boolean; songIds: string[] },
): string[] => {
  const cast = castOf(ctx, spaceId);
  return calledMemberIds(facts, cast.partsBySongId, cast.memberIds);
};

/** The rows of the times that the dto has. */
const onList = (row: PollRow, dto: RehearsalPollDto): PollTimeRow[] =>
  row.times.filter(({ id }) => dto.times.some((time) => time.id === id));

/** Its songs, place and length are those of the rehearsal. */
const newPollOf = ({ id, spaceId }: RehearsalRow, state: 'open' | 'asked') => ({
  id,
  spaceId,
  rehearsalId: id,
  state,
  songIds: asJson([]),
});

/** A repeated tap: the same songs, people, length and times from whoever runs it. */
function isSamePoll(
  poll: PollRow,
  facts: Pick<StartPollInput, 'minutes' | 'fullCast' | 'songIds'>,
  starts: string[],
  now: number,
): boolean {
  const alike = (a: (string | number)[], b: (string | number)[]) =>
    [...a].sort().join() === [...b].sort().join();
  const ours = poll.times
    .filter((time) => time.suggestedById === null)
    .map((time) => time.startsAt.getTime())
    .filter((start) => start > now);
  return (
    poll.minutes === facts.minutes &&
    poll.fullCast === facts.fullCast &&
    alike(parseStringArray(poll.songIds), facts.songIds) &&
    alike(
      ours,
      starts.map((at) => Date.parse(at)),
    )
  );
}

/** Everybody whose words or names an undo holds. */
function peopleIn(poll: PollRow, rehearsal: RehearsalRow | null): string[] {
  const said = [
    ...poll.times.flatMap((time) => time.answers),
    ...(rehearsal?.replies ?? []),
  ].flatMap(({ memberId, setById }) => [memberId, setById]);
  const suggested = poll.times.map((time) => time.suggestedById);
  return [...new Set([...said, ...suggested])].filter((id) => id !== null);
}
