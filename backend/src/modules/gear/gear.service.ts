import { Injectable } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { AccessService } from '../../common/access.service';
import type { SpaceAccess } from '../../common/access.service';
import {
  AppError,
  fieldError,
  forbidden,
  notFound,
  staleVersion,
  validation,
} from '../../common/app-error';
import { lockSpace } from '../../common/db-locks';
import {
  findThing,
  loadList,
  rowOf,
  showDayOf,
  toGearDto,
} from '../../common/gear-list';
import type {
  GearList,
  GearRow,
  GearThing,
  StoredList,
} from '../../common/gear-list';
import {
  nothingAbout,
  saveGear,
  saysNothing,
  whoCanComeBack,
} from '../../common/gear-store';
import type { GearDecision } from '../../common/gear-store';
import { assertRoom } from '../../common/limits';
import { memberName } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { UndoMemory } from '../../common/undo-memory';
import type {
  GearRowChange,
  GearTime,
  UndoSubject,
} from '../../common/undo-memory';
import { LIMITS } from '../../contracts/api';
import type {
  AddGearInput,
  ChangeGearInput,
  GearAnswer,
  GearAnswerInput,
  GearDto,
  GearPeopleInput,
  GearTimeInput,
  GearWriteResultDto,
  UndoInput,
} from '../../contracts/api';
import {
  bringDay,
  gearKey,
  normalizeText,
  todayYmd,
} from '../../contracts/logic';
import { because, why } from '../../contracts/problems';
import type { Because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import type { Space } from '../../generated/prisma/client';
import { RealtimeHub } from '../realtime/realtime.hub';

/** One thing: what is stored about it, and what is to be. null = nothing. */
interface Step {
  key: string;
  row: GearRow | null;
  next: GearDecision | null;
}

/** Who brings what to one show. Its admins decide, everybody answers for themselves, and the list is there for all of them. */
@Injectable()
export class GearService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
    private readonly undo: UndoMemory,
  ) {}

  async list(userId: string, spaceId: string): Promise<GearDto> {
    const access = await this.access.space(userId, spaceId);
    const { list } = await loadList(this.prisma, spaceId);
    return toGearDto(list, viewerOf(access));
  }

  async add(
    ctx: RequestContext,
    spaceId: string,
    { name }: AddGearInput,
  ): Promise<GearWriteResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    return this.write(ctx, access, (_tx, { list, rows }) => {
      const there = findThing(list, name);
      if (there) throw conflict(because('gear/on-list', { thing: there.name }));
      // Something may be stored about it: it was taken off, or no song needs it any more.
      const words = normalizeText(name);
      const off = list.off.find((other) => normalizeText(other) === words);
      const key = gearKey(name);
      const row = off
        ? rowOf(rows, off)
        : (rows.find((other) => other.key === key) ?? null);
      const isNeeded = off !== undefined && !list.isOver;
      return [decide({ name, row }, { isAdded: !isNeeded, isOff: false })];
    });
  }

  /** When everything has to be there. */
  async setTime(
    ctx: RequestContext,
    spaceId: string,
    { bringBy, seen }: GearTimeInput,
  ): Promise<GearWriteResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const gearBy = bringBy === null ? null : new Date(bringBy);
    return this.writeTime(ctx, access, (show) => {
      const { space, timeZone, list } = show;
      assertDay(show, seen, access);
      const shown = seen.bringBy === null ? null : new Date(seen.bringBy);
      if (list.bringBy?.getTime() !== shown?.getTime())
        throw staleVersion(toGearDto(list, viewerOf(access)));
      const wrong = (reason: 'gear/after-start' | 'time/past') =>
        validation([fieldError('body.bringBy', why(reason))]);
      if (gearBy && gearBy >= space.eventAt) throw wrong('gear/after-start');
      // From its day on the list is there to be ticked, so a wrong month would end the planning.
      const isPast = gearBy && showDayOf(gearBy, timeZone) < todayYmd(timeZone);
      if (isPast && !list.isOver) throw wrong('time/past');
      return { gearBy, gearByFor: gearBy && list.showDay };
    });
  }

  async change(
    ctx: RequestContext,
    spaceId: string,
    { thing: name, seen, note, atVenue, isHere }: ChangeGearInput,
  ): Promise<GearWriteResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const what = (show: StoredList): Step => {
      const thing = onList(show.list, name);
      if (note !== undefined) return decide(thing, { note });
      if (isHere !== undefined) {
        if (isHere && isTooEarly(show))
          throw conflict(because('gear/not-yet', { thing: thing.name }));
        return decide(thing, { hereOn: isHere ? show.list.showDay : null });
      }
      assertSeen(show, thing, seen, access);
      if (atVenue === false) return decide(thing, { atVenue: null });
      if (atVenue)
        return decide(thing, { atVenue: show.space.venue, bringers: [] });
      return decide(
        thing,
        thing.setlist && { isOff: true, isAdded: false, bringers: [] },
      );
    };
    return this.write(
      ctx,
      access,
      (_tx, show) => [what(show)],
      // One more tap takes a tick away again.
      isHere === undefined,
    );
  }

  /**
   * Whoever stays keeps their answer. Whoever taps their own name has said yes. With one tap for many things they have not
   * looked at each of them, so they are asked like the others.
   */
  async choose(
    ctx: RequestContext,
    spaceId: string,
    { choices }: GearPeopleInput,
  ): Promise<GearWriteResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const own = choices.length === 1 ? 'yes' : null;
    return this.write(ctx, access, async (tx, show) => {
      const { list } = show;
      const inShow = await peopleOf(tx, spaceId);
      const errors = choices.flatMap(({ memberIds }, i) =>
        memberIds.flatMap((id, j) =>
          inShow.has(id)
            ? []
            : fieldError(
                `body.choices.${i}.memberIds.${j}`,
                why('person/not-in-show'),
              ),
        ),
      );
      if (errors.length > 0) throw validation(errors, 'member/not-in-space');

      const now = Date.now();
      const chosen = new Set<GearThing>();
      return choices.map(({ thing: name, memberIds, seen }) => {
        const thing = onList(list, name);
        // Twice in one request: the first choice has changed what the second one saw.
        if (chosen.has(thing))
          throw staleVersion(toGearDto(list, viewerOf(access)));
        chosen.add(thing);
        assertSeen(show, thing, seen, access);
        const there = thing.row?.bringers ?? [];
        const staying = there.filter((p) => memberIds.includes(p.memberId));
        const joining = memberIds
          .filter((id) => !staying.some((p) => p.memberId === id))
          .map((id, i) => ({
            ...said(id, id === access.member.id ? own : null, list.showDay),
            // In the order they were chosen.
            createdAt: new Date(now + i),
          }));
        return decide(thing, {
          bringers: [...staying, ...joining],
          ...(memberIds.length > 0 && { atVenue: null }),
        });
      });
    });
  }

  /** The caller's own answer, or an open thing that they take. */
  async answer(
    ctx: RequestContext,
    spaceId: string,
    { thing: name, answer, eventAt }: GearAnswerInput,
  ): Promise<GearWriteResultDto> {
    const access = await this.access.space(ctx.viewer.userId, spaceId);
    const memberId = access.member.id;
    return this.write(
      ctx,
      access,
      async (tx, show) => {
        const { list } = show;
        // In here, or somebody who is being taken out of the show at this moment would stand on its list.
        if (!(await peopleOf(tx, spaceId)).has(memberId))
          throw forbidden(because('gear/not-in-show'));
        if (list.isOver) throw forbidden(because('gear/over'));
        assertDay(show, { eventAt }, access);
        const thing = onList(list, name);
        if (!thing.bringers.some((p) => p.memberId === memberId)) {
          if (answer === 'no')
            throw conflict(because('gear/not-asked', { thing: thing.name }));
          await assertOpen(tx, thing);
        }
        return [answered(thing, said(memberId, answer, list.showDay))];
      },
      false,
    );
  }

  /** What somebody said by voice, marked with the name of the admin who writes it down. */
  async writeDown(
    ctx: RequestContext,
    spaceId: string,
    memberId: string,
    { thing: name, answer, eventAt }: GearAnswerInput,
  ): Promise<GearWriteResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    const isOwn = memberId === access.member.id;
    const by = isOwn
      ? undefined
      : { setById: access.member.id, setByName: ctx.viewer.name };
    return this.write(ctx, access, (_tx, show) => {
      const { list } = show;
      assertDay(show, { eventAt }, access);
      const thing = onList(list, name);
      const person = thing.bringers.find((p) => p.memberId === memberId);
      if (!person)
        throw conflict(because('gear/not-theirs', { thing: thing.name }));
      // The same answer adds nothing to what the person said themselves.
      if (person.answer === answer && person.setBy === null) return [];
      const word = { ...said(memberId, answer, list.showDay), ...by };
      return [answered(thing, word)];
    });
  }

  /** For whoever made the change: every thing as it was, or none if one of them has been changed since. */
  async undoChange(
    ctx: RequestContext,
    spaceId: string,
    { undoId }: UndoInput,
  ): Promise<GearWriteResultDto> {
    const access = await this.access.spaceManager(ctx.viewer.userId, spaceId);
    return this.undo.use('gear', undoSubject(access), undoId, (change) => {
      if ('time' in change) return this.undoTime(ctx, access, change.time);
      return this.write(
        ctx,
        access,
        async (tx, show) => {
          const steps: Step[] = [];
          for (const { key, before, after } of change.rows) {
            const row =
              show.rows.find((r) =>
                after ? r.id === after.id : r.key === key,
              ) ?? null;
            if (row?.version !== after?.version)
              throw staleVersion(toGearDto(show.list, viewerOf(access)));
            const next = before && {
              ...before,
              bringers: await whoCanComeBack(tx, spaceId, before.bringers),
            };
            steps.push({ key, row, next });
          }
          return steps;
        },
        false,
      );
    });
  }

  private undoTime(
    ctx: RequestContext,
    access: SpaceAccess,
    { before, after }: { before: GearTime; after: GearTime },
  ): Promise<GearWriteResultDto> {
    const bringBack = ({ space, list }: StoredList) => {
      if (!isDeepStrictEqual(timeOf(space), after))
        throw staleVersion(toGearDto(list, viewerOf(access)));
      return before;
    };
    return this.writeTime(ctx, access, bringBack, false);
  }

  private async writeTime(
    ctx: RequestContext,
    access: SpaceAccess,
    decide: (show: StoredList) => GearTime,
    canUndo = true,
  ): Promise<GearWriteResultDto> {
    const spaceId = access.space.id;
    const { list, time } = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const show = await loadList(tx, spaceId);
      const after = decide(show);
      await tx.space.update({ where: { id: spaceId }, data: after });
      const { list } = await loadList(tx, spaceId);
      return { list, time: { before: timeOf(show.space), after } };
    });
    this.publish(ctx, access);
    const gear = toGearDto(list, viewerOf(access));
    if (!canUndo) return { gear, undoId: null };
    const subject = undoSubject(access);
    return {
      gear,
      ...this.undo.keep('gear', subject, access.member.id, { time }),
    };
  }

  /** Every change of the list. `steps` says what is to be; what is so already is not written. */
  private async write(
    ctx: RequestContext,
    access: SpaceAccess,
    steps: (tx: Tx, show: StoredList) => Step[] | Promise<Step[]>,
    canUndo = true,
  ): Promise<GearWriteResultDto> {
    const spaceId = access.space.id;
    const { list, rows } = await this.prisma.$transaction(async (tx) => {
      await lockSpace(tx, spaceId);
      const before = await loadList(tx, spaceId);
      const rows: GearRowChange[] = [];
      for (const { key, row, next } of await steps(tx, before)) {
        if (isDeepStrictEqual(row, next)) continue;
        const saved = await saveGear(tx, spaceId, row, next);
        const after = saved && { id: saved.id, version: saved.version };
        rows.push({ key, before: row, after });
      }
      if (rows.length === 0) return { list: before.list, rows };
      // Calendar apps read from it that the entry about the gear is another one now.
      await tx.space.update({
        where: { id: spaceId },
        data: { updatedAt: new Date() },
      });
      const after = await loadList(tx, spaceId);
      assertSize(before, after);
      return { list: after.list, rows };
    });
    const gear = toGearDto(list, viewerOf(access));
    if (rows.length === 0) return { gear, undoId: null };
    this.publish(ctx, access);
    if (!canUndo) return { gear, undoId: null };
    const people = rows.flatMap(({ before }) => before?.bringers ?? []);
    return {
      gear,
      ...this.undo.keep(
        'gear',
        undoSubject(access),
        access.member.id,
        { rows },
        people.map((person) => person.memberId),
      ),
    };
  }

  private publish(ctx: RequestContext, { space }: SpaceAccess): void {
    this.hub.publish({
      workspaceId: space.workspaceId,
      spaceId: space.id,
      entity: 'gear',
      action: 'changed',
      origin: ctx.clientId,
    });
  }
}

const peopleOf = async (tx: Tx, spaceId: string): Promise<Set<string>> => {
  const people = await tx.spaceMember.findMany({
    where: { spaceId },
    select: { memberId: true },
  });
  return new Set(people.map(({ memberId }) => memberId));
};

/** `more` changes what is stored about the thing, null deletes it. What says nothing any more is not kept either. */
function decide(
  { name, row }: Pick<GearThing, 'name' | 'row'>,
  more: Partial<GearDecision> | null,
): Step {
  const next = { ...(row ?? nothingAbout(name)), ...more };
  return { key: next.key, row, next: more && !saysNothing(next) ? next : null };
}

const said = (
  memberId: string,
  answer: GearAnswer | null,
  showDay: string,
): GearDecision['bringers'][number] => ({
  memberId,
  answer,
  answerFor: answer && showDay,
  setById: null,
  setByName: null,
});

/** Somebody who takes an open thing takes the place of whoever has said no. */
function answered(
  thing: GearThing,
  word: GearDecision['bringers'][number],
): Step {
  const there = thing.row?.bringers ?? [];
  if (there.some((p) => p.memberId === word.memberId))
    return decide(thing, {
      bringers: there.map((p) =>
        p.memberId === word.memberId ? { ...p, ...word } : p,
      ),
    });
  const staying = there.filter((p) =>
    thing.bringers.some((q) => q.memberId === p.memberId && q.answer !== 'no'),
  );
  return decide(thing, { atVenue: null, bringers: [...staying, word] });
}

function onList(list: GearList, name: string): GearThing {
  const thing = findThing(list, name);
  if (!thing) throw notFound(because('gear/gone', { thing: name }));
  return thing;
}

/** An answer and a time are for the day that the page showed. A page that slept through a move still has the old one. */
function assertDay(
  { timeZone, list }: StoredList,
  { eventAt }: { eventAt: string },
  access: SpaceAccess,
): void {
  if (showDayOf(new Date(eventAt), timeZone) !== list.showDay)
    throw moved(list, access);
}

/** Two admins at once: the second one decides again, about what stands there now. */
function assertSeen(
  show: StoredList,
  { bringers, atVenue }: GearThing,
  seen: ChangeGearInput['seen'],
  access: SpaceAccess,
): void {
  const { space, list } = show;
  assertDay(show, seen, access);
  // "Already there" is about one place.
  if (normalizeText(seen.venue) !== normalizeText(space.venue))
    throw moved(list, access);
  const there = bringers.map((person) => person.memberId).sort();
  const isSame =
    atVenue === seen.atVenue &&
    isDeepStrictEqual(there, [...new Set(seen.memberIds)].sort());
  if (!isSame) throw staleVersion(toGearDto(list, viewerOf(access)));
}

const moved = (list: GearList, access: SpaceAccess) =>
  staleVersion(toGearDto(list, viewerOf(access)), because('gear/moved'));

const timeOf = ({ gearBy, gearByFor }: Space): GearTime => ({
  gearBy,
  gearByFor,
});

/** Two members at once: the first one has it, and the second one reads who that is. */
async function assertOpen(tx: Tx, thing: GearThing): Promise<void> {
  if (thing.isOpen) return;
  if (thing.isHere || thing.atVenue)
    throw conflict(because('gear/there', { thing: thing.name }));
  const first = await tx.member.findUniqueOrThrow({
    where: { id: thing.bringers[0].memberId },
    include: { user: true },
  });
  const name = memberName(first);
  throw conflict(because('gear/taken', { name, thing: thing.name }));
}

const isTooEarly = ({ space, timeZone, list }: StoredList): boolean =>
  todayYmd(timeZone) <
  bringDay({ bringBy: list.bringBy, eventAt: space.eventAt }, timeZone);

function assertSize(before: StoredList, after: StoredList): void {
  const max = LIMITS.gearPerShow;
  const full = because('gear/max', { max });
  const { length } = after.list.things;
  if (length > before.list.things.length) assertRoom(length, max, full);
  // What only waits for a song to need it again is not on the list, but it could pile up.
  if (after.rows.length > before.rows.length)
    assertRoom(after.rows.length, 2 * max, full);
}

const conflict = (reason: Because) =>
  new AppError(409, 'conflict/duplicate', reason);

/** Only the admin who made the change can take it back. */
const undoSubject = ({ space, member }: SpaceAccess): UndoSubject => ({
  workspaceId: space.workspaceId,
  spaceId: space.id,
  memberId: member.id,
});

const viewerOf = ({ member, canManage }: SpaceAccess) => ({
  memberId: member.id,
  canManage,
});
