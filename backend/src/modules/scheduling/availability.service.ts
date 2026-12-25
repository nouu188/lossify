import { Injectable } from '@nestjs/common';
import { AccessService } from '../../common/access.service';
import { fieldError, validation } from '../../common/app-error';
import { withFormerMembers } from '../../common/data-cleanup';
import { lockMember } from '../../common/db-locks';
import { assertRoom } from '../../common/limits';
import { memberName } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import { LIMITS } from '../../contracts/api';
import {
  applyChange,
  blocksToWrite,
  mergeIntervals,
} from '../../contracts/logic';
import type { FreeTimeChange, Interval } from '../../contracts/logic';
import { why } from '../../contracts/problems';
import type {
  AgreeFreeTimeInput,
  ChangeFreeTimeInput,
  FreeTimeDto,
  PutBackFreeTimeResultDto,
  RangeQuery,
  SlotDto,
  SpaceAvailabilityDto,
  TimeRangeDto,
  UndoInput,
  WriterDto,
} from '../../contracts/api';
import { RealtimeHub } from '../realtime/realtime.hub';
import {
  blocksSince,
  difference,
  loadHelp,
  noteFreeTime,
  readHelp,
  startOfToday,
  tooManyFreeTimes,
  toInterval,
} from './free-time-help';
import { clubRehearsals } from './rehearsals.service';

/** Old blocks are kept, but not without end: a script could add blocks that are over a second later. */
const SLOTS_EVER = 10 * LIMITS.slotsPerPerson;

const toSlotDto = (s: {
  id: string;
  startsAt: Date;
  endsAt: Date;
}): SlotDto => ({
  id: s.id,
  startsAt: s.startsAt.toISOString(),
  endsAt: s.endsAt.toISOString(),
});

const parseRange = (r: TimeRangeDto): Interval => ({
  start: Date.parse(r.startsAt),
  end: Date.parse(r.endsAt),
});

/** What a change of free time starts from. */
interface Writing {
  /** Member who makes it. */
  callerId: string;
  /** The person's blocks, without those that ended before today. */
  prev: Interval[];
  today: number;
  now: number;
}

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly realtime: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  /** The person's slots intersecting the range, ascending, and what others changed in all of their free time. */
  async slots(
    userId: string,
    workspaceId: string,
    memberId: string,
    range: RangeQuery,
  ): Promise<FreeTimeDto> {
    const { workspace } = await this.access.freeTimeOf(
      userId,
      workspaceId,
      memberId,
    );
    const rows = await this.prisma.availabilitySlot.findMany({
      where: {
        memberId,
        startsAt: { lt: new Date(range.to) },
        endsAt: { gt: new Date(range.from) },
      },
      orderBy: { startsAt: 'asc' },
    });
    const help = await loadHelp(this.prisma, [memberId], workspace.timezone);
    return { slots: rows.map(toSlotDto), help: help.get(memberId) ?? null };
  }

  /**
   * Hours that go and hours that come, all of them or none: free time that only half of a change reached would be lost
   * without anybody noticing.
   */
  change(
    userId: string,
    workspaceId: string,
    memberId: string,
    input: ChangeFreeTimeInput,
    req: RequestContext,
  ): Promise<void> {
    const change = {
      add: input.add.map(parseRange),
      remove: input.remove.map(parseRange),
    };
    return this.write(userId, workspaceId, memberId, req, async (tx, from) => {
      const over = (['remove', 'add'] as const).flatMap((list) =>
        change[list].flatMap(({ end }, i) =>
          end <= from.now
            ? [fieldError(`body.${list}.${i}.endsAt`, why('time/past'))]
            : [],
        ),
      );
      if (over.length > 0) throw validation(over, 'slot/in-past');
      return {
        own: await this.apply(tx, memberId, change),
        result: undefined,
      };
    });
  }

  /** Everything that others changed goes, and what the person has said themselves stays. Can be undone. */
  async putBack(
    userId: string,
    workspaceId: string,
    memberId: string,
    req: RequestContext,
  ): Promise<PutBackFreeTimeResultDto> {
    const { callerId, ...undone } = await this.write(
      userId,
      workspaceId,
      memberId,
      req,
      async (tx, { callerId, prev, today, now }) => {
        const help = await readHelp(tx, memberId);
        const open = difference(help?.before ?? prev, prev, today, now);
        const back = { add: open.removed, remove: open.added };
        const own = await this.apply(tx, memberId, back);
        const writers = help?.writers ?? [];
        return { own, result: { callerId, writers, ...open } };
      },
    );
    const subject = { workspaceId, memberId };
    return this.undo.keep('put-back-free-time', subject, callerId, undone);
  }

  /**
   * Undoes putBack: the changes are there again as what they were, with the names of those who made them. As an ordinary
   * change they would become the word of the person, or the help of whoever pressed Undo.
   */
  async restore(
    userId: string,
    workspaceId: string,
    memberId: string,
    { undoId }: UndoInput,
    req: RequestContext,
  ): Promise<void> {
    await this.access.freeTimeOf(userId, workspaceId, memberId);
    await this.undo.use(
      'put-back-free-time',
      { workspaceId, memberId },
      undoId,
      ({ writers, added, removed }) =>
        this.write(userId, workspaceId, memberId, req, async (tx) => {
          const again = { add: added, remove: removed };
          const own = await this.apply(tx, memberId, again);
          const by = await namesNow(tx, writers);
          return { own, by, result: undefined };
        }),
    );
  }

  /** The caller's own yes to what others changed. A change that they have not seen yet stays, and so does the note about it. */
  async agree(
    userId: string,
    workspaceId: string,
    { at }: AgreeFreeTimeInput,
    req: RequestContext,
  ): Promise<void> {
    const { member } = await this.access.workspace(userId, workspaceId);
    const { count } = await this.prisma.freeTimeHelp.deleteMany({
      where: { memberId: member.id, at: new Date(at) },
    });
    if (count > 0) await this.publishChanged(workspaceId, member.id, req);
  }

  /**
   * For planning: when every show member is free, and when a rehearsal of another show needs them. An admin of a show that
   * is over has nothing to plan (403).
   */
  async spaceSlots(
    userId: string,
    spaceId: string,
    range: RangeQuery,
  ): Promise<SpaceAvailabilityDto> {
    const { space, workspace } = await this.access.planner(userId, spaceId);
    const memberships = await this.prisma.spaceMember.findMany({
      where: { spaceId },
      include: { member: { include: { user: true } } },
    });
    const memberIds = memberships.map((m) => m.memberId);
    const rows = await this.prisma.availabilitySlot.findMany({
      where: {
        memberId: { in: memberIds },
        startsAt: { lt: new Date(range.to) },
        endsAt: { gt: new Date(range.from) },
      },
      orderBy: { startsAt: 'asc' },
    });
    const byMember = new Map<string, SlotDto[]>();
    for (const row of rows) {
      const list = byMember.get(row.memberId) ?? [];
      list.push(toSlotDto(row));
      byMember.set(row.memberId, list);
    }
    const help = await loadHelp(this.prisma, memberIds, workspace.timezone);
    const elsewhere = new Map<string, Interval[]>(
      memberIds.map((id) => [id, []]),
    );
    const planned = await clubRehearsals(
      this.prisma,
      space.workspaceId,
      { start: Date.parse(range.from), end: Date.parse(range.to) },
      spaceId,
    );
    for (const rehearsal of planned)
      for (const id of rehearsal.calledMemberIds)
        elsewhere.get(id)?.push(rehearsal);
    const busy = (memberId: string) =>
      mergeIntervals(elsewhere.get(memberId) ?? []).map((i) => ({
        startsAt: new Date(i.start).toISOString(),
        endsAt: new Date(i.end).toISOString(),
      }));
    const members = memberships
      .map((m) => ({
        memberId: m.memberId,
        name: memberName(m.member),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      .map((m) => ({
        memberId: m.memberId,
        slots: byMember.get(m.memberId) ?? [],
        busy: busy(m.memberId),
        help: help.get(m.memberId) ?? null,
      }));
    return { members };
  }

  /**
   * Every change of somebody's free time, their own or for them. `change` also says which hours the request names, and `by`
   * if it is not the caller's. The right is read in the same transaction, or somebody who has just left the club could still
   * be noted as a helper.
   */
  private async write<T>(
    userId: string,
    workspaceId: string,
    memberId: string,
    req: RequestContext,
    change: (
      tx: Tx,
      from: Writing,
    ) => Promise<{ own: Interval[]; result: T; by?: WriterDto[] }>,
  ): Promise<T> {
    const result = await this.prisma.$transaction(async (tx) => {
      const { member, workspace } = await this.access.freeTimeOf(
        userId,
        workspaceId,
        memberId,
        tx,
      );
      await lockMember(tx, memberId);
      const now = Date.now();
      const today = startOfToday(workspace.timezone, now);
      const prev = await blocksSince(tx, memberId, today);
      const caller =
        memberId === member.id
          ? []
          : [{ memberId: member.id, name: req.viewer.name }];
      const {
        own,
        result,
        by = caller,
      } = await change(tx, { callerId: member.id, prev, today, now });
      await noteFreeTime(tx, memberId, {
        by,
        prev,
        next: await blocksSince(tx, memberId, today),
        own,
        today,
        now,
      });
      return result;
    });
    await this.publishChanged(workspaceId, memberId, req);
    return result;
  }

  /** Writes a change into the person's blocks and answers with the hours it names. */
  private async apply(
    tx: Tx,
    memberId: string,
    change: FreeTimeChange,
  ): Promise<Interval[]> {
    const named = [...change.remove, ...change.add];
    if (named.length === 0) return named;
    // Blocks that only touch as well: what is added beside them becomes one block with them.
    const near = await tx.availabilitySlot.findMany({
      where: {
        memberId,
        startsAt: { lte: new Date(Math.max(...named.map((i) => i.end))) },
        endsAt: { gte: new Date(Math.min(...named.map((i) => i.start))) },
      },
    });
    const blocks = near.map((slot) => ({ id: slot.id, ...toInterval(slot) }));
    const { gone, come } = blocksToWrite(blocks, applyChange(blocks, change));
    await tx.availabilitySlot.deleteMany({
      where: { id: { in: gone.map(({ id }) => id) } },
    });
    await tx.availabilitySlot.createMany({
      data: come.map(({ start, end }) => ({
        memberId,
        startsAt: new Date(start),
        endsAt: new Date(end),
      })),
    });
    // An hour out of the middle of a block makes two of one.
    if (come.length > gone.length) await this.assertRoomForSlots(tx, memberId);
    return named;
  }

  private async assertRoomForSlots(tx: Tx, memberId: string): Promise<void> {
    const ahead = await tx.availabilitySlot.count({
      where: { memberId, endsAt: { gt: new Date() } },
    });
    assertRoom(ahead, LIMITS.slotsPerPerson, tooManyFreeTimes);
    const ever = await tx.availabilitySlot.count({ where: { memberId } });
    assertRoom(ever, SLOTS_EVER, tooManyFreeTimes);
  }

  private async publishChanged(
    workspaceId: string,
    memberId: string,
    req: RequestContext,
  ): Promise<void> {
    const shows = await this.prisma.spaceMember.findMany({
      where: { memberId },
      select: { spaceId: true },
    });
    this.realtime.publish({
      workspaceId,
      entity: 'availability',
      action: 'changed',
      ids: [memberId],
      showIds: shows.map((s) => s.spaceId),
      origin: req.clientId,
    });
  }
}

/** Helpers may have left the club since these were noted. */
async function namesNow(tx: Tx, writers: WriterDto[]): Promise<WriterDto[]> {
  const ids = writers.flatMap((w) => w.memberId ?? []);
  const here = await tx.member.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
  return withFormerMembers(writers, (id) => !here.some((m) => m.id === id));
}
