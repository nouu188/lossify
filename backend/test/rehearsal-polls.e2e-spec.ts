import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { UNDO_MS, UndoMemory } from '../src/common/undo-memory';
import { FORMER_MEMBER, LIMITS } from '../src/contracts/api';
import type {
  ClubOverviewDto,
  HomeDto,
  PollTimeDto,
  ProblemDto,
  RehearsalDto,
  RehearsalPollDto,
  RehearsalReply,
  RehearsalWriteResultDto,
  RemoveSpaceMemberResultDto,
  SetTimeResultDto,
  UnsetTimeResultDto,
} from '../src/contracts/api';
import {
  DAY,
  HOUR,
  addDaysYmd,
  todayYmd,
  zonedToInstant,
} from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import type { Member, Space } from '../src/generated/prisma/client';
import { AccountCleanupService } from '../src/modules/identity/account-cleanup.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { resetDb } from './helpers/db';
import { createClub } from './helpers/factory';
import { http, loginAs } from './helpers/http';
import { createTestApp } from './helpers/test-app';

/*
 * Choosing the time of a rehearsal together. Who may use which route is in access.e2e-spec.ts, for every kind of person.
 * Days count from today in the zone of the club, so nothing here depends on the clock of the computer.
 */

const TZ = 'Asia/Ho_Chi_Minh';
const at = (days: number, hm: string): string =>
  zonedToInstant(addDaysYmd(todayYmd(TZ), days), hm, TZ).toISOString();
const TUESDAY = at(3, '19:00');
const THURSDAY = at(5, '18:30');
const SATURDAY = at(7, '09:00');
const SUNDAY = at(8, '14:00');
const plus = (start: string, minutes: number) =>
  new Date(Date.parse(start) + minutes * 60_000).toISOString();

const PEOPLE = ['root', 'lead', 'alice', 'bob', 'carol', 'dan'] as const;
type Who = (typeof PEOPLE)[number];
type Problem = ProblemDto & { current: RehearsalPollDto & RehearsalDto };

describe('choosing a time together (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  const cookies = {} as Record<Who, string>;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    await app.listen(0);
    await resetDb(prisma);
    for (const who of PEOPLE)
      cookies[who] = await loginAs(app, `${who}@polls.test`);
  });

  afterAll(() => app.close());
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const as = (who: Who) => http(app, cookies[who]);

  /**
   * root runs the club, lead the show. alice sings and bob plays guitar on `duet`, carol plays bass on `solo`. All but root and dan
   * are in the show, which is in 20 days.
   */
  async function build() {
    const club = await createClub(prisma);
    const people = {} as Record<Who, Member>;
    for (const who of PEOPLE) {
      const email = `${who}@polls.test`;
      const user = await prisma.user.update({
        where: { email },
        data: { name: `${who}-name` },
      });
      people[who] = await prisma.member.create({
        data: {
          ...{ workspaceId: club.id, userId: user.id, email },
          role: who === 'root' ? 'admin' : 'member',
          capabilities: [],
          joinedAt: new Date(),
        },
      });
    }
    const { lead, alice, bob, carol } = people;
    const show = await prisma.space.create({
      data: {
        workspaceId: club.id,
        name: `Show ${randomUUID().slice(0, 8)}`,
        eventAt: at(20, '20:00'),
        lineup: [],
        members: {
          create: [lead, alice, bob, carol].map((m) => ({
            memberId: m.id,
            role: m === lead ? 'admin' : 'member',
          })),
        },
      },
    });
    const addSong = (title: string, parts: [string, Member][]) =>
      prisma.spaceSong.create({
        data: {
          ...{ spaceId: show.id, title, dedupeKey: title },
          parts: parts.map(([name, { id }]) => ({
            ...{ id: randomUUID(), name, memberIds: [id] },
          })),
        },
      });
    const duet = await addSong('Duet', [
      ['Vocals', alice],
      ['Guitar', bob],
    ]);
    const solo = await addSong('Solo', [['Bass', carol]]);
    await prisma.space.update({
      where: { id: show.id },
      data: {
        lineup: [
          { id: randomUUID(), name: 'Set', songIds: [duet.id, solo.id] },
        ],
      },
    });

    const path = `/api/spaces/${show.id}`;
    const polls = `${path}/rehearsal-polls`;
    const facts = {
      minutes: 120,
      location: 'Phòng CLB',
      note: 'Mang theo dây đàn',
      fullCast: false,
      songIds: [duet.id],
    };
    const ok = async <T>(sent: ReturnType<typeof send>, status = 200) => {
      const res = await sent;
      if (res.status !== status)
        throw new Error(`${res.status} ${JSON.stringify(res.body)}`);
      return res.body as T;
    };
    const send = (
      who: Who,
      method: 'get' | 'post' | 'put' | 'patch' | 'delete',
      to: string,
      body?: unknown,
    ) => as(who)[method](to, body);

    return {
      ...{ club, people, show, duet, solo, path, facts, send, ok },
      start: (more: object = {}, who: Who = 'lead') =>
        ok<RehearsalPollDto>(
          send(who, 'post', polls, {
            ...facts,
            times: [TUESDAY, THURSDAY],
            ...more,
          }),
          201,
        ),
      list: (who: Who) => ok<RehearsalPollDto[]>(send(who, 'get', polls)),
      rehearsals: (who: Who) =>
        ok<RehearsalDto[]>(send(who, 'get', `${path}/rehearsals`)),
      answer: (
        who: Who,
        poll: RehearsalPollDto,
        replies: (RehearsalReply | null)[],
        of: Who = who,
      ) =>
        send(who, 'put', `${polls}/${poll.id}/answers/${people[of].id}`, {
          answers: replies.map((reply, i) => ({
            timeId: poll.times[i].id,
            reply,
          })),
        }),
      suggest: (who: Who, { id }: { id: string }, startsAt: string) =>
        send(who, 'post', `${polls}/${id}/times`, { startsAt }),
      takeOff: (who: Who, { id }: { id: string }, time: { id: string }) =>
        send(who, 'delete', `${polls}/${id}/times/${time.id}`),
      update: (poll: RehearsalPollDto, more: object = {}) =>
        send('lead', 'put', `${polls}/${poll.id}`, {
          ...facts,
          version: poll.version,
          ...more,
        }),
      cancel: ({ id }: { id: string }) =>
        send('lead', 'delete', `${polls}/${id}`),
      set: (
        who: Who,
        poll: Pick<RehearsalPollDto, 'id' | 'version'>,
        time: { id: string },
        more: object = {},
      ) =>
        send(who, 'post', `${polls}/${poll.id}/set`, {
          ...{ timeId: time.id, version: poll.version, ...more },
        }),
      keep: ({ id }: { id: string }) =>
        send('lead', 'post', `${polls}/${id}/keep`),
      unset: (who: Who, id: string, undoId: string) =>
        send(who, 'post', `${path}/rehearsals/${id}/unset`, { undoId }),
      /** The question that is there again. */
      undone: async (who: Who, id: string, undoId: string) => {
        const { poll } = await ok<UnsetTimeResultDto>(
          send(who, 'post', `${path}/rehearsals/${id}/unset`, { undoId }),
        );
        if (!poll) throw new Error('only the rehearsal is there');
        return poll;
      },
      chooseAgain: (
        { id, version }: Pick<RehearsalDto, 'id' | 'version'>,
        more: object,
      ) =>
        send('lead', 'put', `${path}/rehearsals/${id}/poll`, {
          ...{ version, ...more },
        }),
      suggestOther: (who: Who, { id }: { id: string }, startsAt: string) =>
        send(who, 'post', `${path}/rehearsals/${id}/times`, { startsAt }),
      reply: (
        who: Who,
        { id }: { id: string },
        reply: RehearsalReply,
        note = '',
      ) =>
        ok<RehearsalDto>(
          send(who, 'put', `${path}/rehearsals/${id}/me`, { reply, note }),
        ),
      /** One that is set for Tuesday, by hand. */
      plan: async (more: object = {}) =>
        (
          await ok<RehearsalWriteResultDto>(
            send('lead', 'post', `${path}/rehearsals`, {
              ...{ startsAt: TUESDAY, endsAt: plus(TUESDAY, 120) },
              ...{ location: facts.location, note: facts.note },
              ...{ fullCast: false, songIds: facts.songIds, ...more },
            }),
            201,
          )
        ).rehearsal,
      move: (rehearsal: RehearsalDto, more: object) =>
        send('lead', 'put', `${path}/rehearsals/${rehearsal.id}`, {
          ...{ startsAt: rehearsal.startsAt, endsAt: rehearsal.endsAt },
          ...{ location: rehearsal.location, note: rehearsal.note },
          ...{ fullCast: rehearsal.fullCast, songIds: rehearsal.songIds },
          ...{ version: rehearsal.version, ...more },
        }),
      home: (who: Who) =>
        ok<HomeDto>(send(who, 'get', `/api/workspaces/${club.id}/home`)),
      overview: () =>
        ok<ClubOverviewDto>(
          send('root', 'get', `/api/workspaces/${club.id}/overview`),
        ),
    };
  }
  type World = Awaited<ReturnType<typeof build>>;

  const starts = ({ times }: RehearsalPollDto) =>
    times.map((time) => time.startsAt);
  /** "alice yes", as this reader gets them. */
  const said = ({ answers }: PollTimeDto) =>
    answers.map((a) => `${a.name.replace('-name', '')} ${a.reply}`);
  const refused = (res: { status: number; body: unknown }) => {
    const { reason, errors } = res.body as Problem;
    return [
      res.status,
      ...(errors?.length
        ? errors.map((e) => `${e.path} ${e.reason}`)
        : [reason]),
    ];
  };
  const pollCount = (w: World) =>
    prisma.rehearsalPoll.count({ where: { spaceId: w.show.id } });
  /** Every row of it, to compare it before and after. */
  const rowsOf = (id: string) =>
    prisma.rehearsalPoll.findUnique({
      where: { id },
      include: {
        times: {
          orderBy: { id: 'asc' },
          include: { answers: { orderBy: { memberId: 'asc' } } },
        },
      },
    });
  const published = () => {
    const publish = jest.spyOn(hub, 'publish');
    return () => {
      const events = publish.mock.calls.map(
        ([event]) => `${event.entity} ${event.action}`,
      );
      publish.mockClear();
      return events;
    };
  };

  describe('from the question to the rehearsal', () => {
    it('begins, asks, takes one more time and makes the answers to it the replies', async () => {
      const w = await build();
      const events = published();
      const poll = await w.start();
      expect(events()).toEqual(['rehearsal-polls created']);
      expect(poll).toMatchObject({
        ...{ state: 'open', canManage: true, version: 1, minutes: 120 },
        ...{ firstSong: 'Duet', answerBy: todayPlus(2), canAddTime: true },
        calledMemberIds: [w.people.alice.id, w.people.bob.id].sort(),
      });
      expect(
        poll.times.map(({ startsAt, endsAt }) => [startsAt, endsAt]),
      ).toEqual([
        [TUESDAY, plus(TUESDAY, 120)],
        [THURSDAY, plus(THURSDAY, 120)],
      ]);

      await w.ok(w.answer('alice', poll, ['late', 'yes']));
      const more = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, SATURDAY),
      );
      expect(more.times[2]).toMatchObject({
        startsAt: SATURDAY,
        suggestedBy: { memberId: w.people.alice.id, name: 'alice-name' },
        counts: { yes: 1, late: 0, no: 0, none: 1 },
      });
      // Bob told the show admin.
      await w.ok(w.answer('lead', more, ['no', 'no', 'late'], 'bob'));
      expect(events()).toEqual(Array(3).fill('rehearsal-polls updated'));

      const { rehearsal, undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', more, more.times[2]),
      );
      expect(events()).toEqual([
        'rehearsals created',
        'rehearsal-polls deleted',
      ]);
      expect(undoId).toEqual(expect.any(String));
      expect(rehearsal).toMatchObject({
        ...{ id: poll.id, startsAt: SATURDAY, endsAt: plus(SATURDAY, 120) },
        ...{ location: 'Phòng CLB', note: 'Mang theo dây đàn', version: 2 },
        ...{ previous: null, again: null, songIds: [w.duet.id] },
        changedAt: expect.any(String) as string,
      });
      const lead = { memberId: w.people.lead.id, name: 'lead-name' };
      expect(rehearsal.replies).toHaveLength(2);
      expect(rehearsal.replies).toEqual(
        expect.arrayContaining([
          { memberId: w.people.alice.id, reply: 'yes', note: '', setBy: null },
          { memberId: w.people.bob.id, reply: 'late', note: '', setBy: lead },
        ]),
      );
      expect(await w.list('lead')).toEqual([]);
      expect(await w.rehearsals('alice')).toHaveLength(1);
    });

    it('gives whoever begins it a yes to every time, if they are needed, and nobody a reply they never gave', async () => {
      const w = await build();
      const poll = await w.start({ fullCast: true, songIds: [] });
      expect(poll.times.map(said)).toEqual([['lead yes'], ['lead yes']]);
      const { rehearsal } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      expect(rehearsal.replies.map((r) => [r.memberId, r.reply])).toEqual([
        [w.people.lead.id, 'yes'],
      ]);
    });

    it('comes back after a repeated tap, without a second event', async () => {
      const w = await build();
      const events = published();
      const [first, second] = await Promise.all([
        w.start(),
        w.start({ times: [THURSDAY, TUESDAY] }),
      ]);
      expect(second.id).toBe(first.id);
      expect(events()).toEqual(['rehearsal-polls created']);
      expect((await w.start({ minutes: 90 })).id).not.toBe(first.id);
      expect(await pollCount(w)).toBe(2);
    });

    it('refuses times that cannot be, each at its place', async () => {
      const w = await build();
      const begin = async (more: object) =>
        refused(
          await w.send('lead', 'post', `${w.path}/rehearsal-polls`, {
            ...{ ...w.facts, times: [TUESDAY], ...more },
          }),
        );
      const yesterday = at(-1, '19:00');
      expect(
        await begin({ times: [TUESDAY, yesterday, at(2, '22:30')] }),
      ).toEqual([
        422,
        'body.times.1 time/past',
        'body.times.2 poll/past-midnight',
      ]);
      expect(await begin({ times: [] })).toEqual([422, 'body.times poll/none']);
      expect(await begin({ times: [TUESDAY, TUESDAY] })).toEqual([
        422,
        'body.times poll/twice',
      ]);
      expect(await begin({ songIds: [] })).toEqual([
        422,
        'body.songIds song/none',
      ]);
      expect(await begin({ songIds: [randomUUID()] })).toEqual([
        422,
        'body.songIds.0 song/not-in-this-lineup',
      ]);
      expect(await pollCount(w)).toBe(0);
      // 24:00 still belongs to the day. After the show is only a warning for whoever runs it.
      await w.start({ times: [at(2, '22:00'), at(25, '19:00')] });
    });

    it('stops at the number of rehearsals without a time', async () => {
      const w = await build();
      await prisma.rehearsalPoll.createMany({
        data: Array.from({ length: LIMITS.pollsPerShow - 1 }, () => ({
          ...{ spaceId: w.show.id, state: 'open', fullCast: true, songIds: [] },
        })),
      });
      const poll = await w.start();
      const body = { ...w.facts, times: [SATURDAY] };
      const one = `${w.path}/rehearsal-polls`;
      expect(refused(await w.send('lead', 'post', one, body))).toEqual([
        409,
        'poll/max',
      ]);
      // The undo of a set time is one more as well, and can be used once there is room again.
      const { undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      await w.ok(w.send('lead', 'post', one, body), 201);
      expect(refused(await w.unset('lead', poll.id, undoId))).toEqual([
        409,
        'poll/max',
      ]);
      const [other] = await prisma.rehearsalPoll.findMany({
        where: { spaceId: w.show.id, times: { none: {} } },
      });
      await w.ok(w.cancel(other), 204);
      await w.ok(w.unset('lead', poll.id, undoId));
    });
  });

  describe('answers', () => {
    it('are saved all together or not at all', async () => {
      const w = await build();
      const poll = await w.start();
      await prisma.pollTime.delete({ where: { id: poll.times[1].id } });
      const res = await w.answer('alice', poll, ['yes', 'yes']);
      expect(refused(res)).toEqual([409, 'poll/time-gone']);
      expect((res.body as Problem).code).toBe('poll/time-gone');
      expect(starts((res.body as Problem).current)).toEqual([TUESDAY]);
      expect(await prisma.pollAnswer.count({ where: ofShow(w) })).toBe(0);
    });

    it('come from the people needed, and from an admin only where there is no word of their own', async () => {
      const w = await build();
      const poll = await w.start();
      expect(refused(await w.answer('carol', poll, ['yes']))).toEqual([
        403,
        'rehearsal/you-not-called',
      ]);
      expect(refused(await w.answer('lead', poll, ['yes'], 'carol'))).toEqual([
        403,
        'rehearsal/not-called',
      ]);
      expect(refused(await w.answer('alice', poll, ['no'], 'bob'))[0]).toBe(
        403,
      );

      await w.ok(w.answer('alice', poll, ['yes']));
      const mixed = await w.answer('lead', poll, ['no', 'no'], 'alice');
      expect(refused(mixed)).toEqual([403, 'poll/own-word']);
      expect((mixed.body as Problem).values).toEqual({ name: 'alice-name' });

      const setBy = async () =>
        (await w.list('alice'))[0].times.map(
          ({ answers }) =>
            answers.find((a) => a.memberId === w.people.alice.id)?.setBy?.name,
        );
      const second = { ...poll, times: [poll.times[1]] };
      await w.ok(w.answer('lead', second, ['late'], 'alice'));
      expect(await setBy()).toEqual([undefined, 'lead-name']);
      await w.ok(w.answer('alice', second, ['late']));
      expect(await setBy()).toEqual([undefined, undefined]);
      expect(refused(await w.answer('lead', second, [null], 'alice'))).toEqual([
        403,
        'poll/own-word',
      ]);
      const left = await w.ok<RehearsalPollDto>(
        w.answer('alice', poll, [null, null]),
      );
      expect(left.times.map(said)).toEqual([[], []]);
    });

    it('do not raise the version, so whoever answers is in nobody’s way', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes', 'no']));
      await w.ok(w.suggest('bob', poll, SATURDAY));
      expect((await w.list('lead'))[0].version).toBe(1);
      await w.ok(w.set('lead', poll, poll.times[0]));
    });
  });

  describe('more times', () => {
    it('have room for everybody: two of one member, four of all, six of whoever runs it', async () => {
      const w = await build();
      const poll = await w.start({ fullCast: true, songIds: [] });
      const day = (i: number) => at(6 + i, '19:00');
      for (const [who, i] of [
        ['alice', 0],
        ['alice', 1],
        ['bob', 2],
      ] as const)
        await w.ok(w.suggest(who, poll, day(i)));
      expect(refused(await w.suggest('alice', poll, day(3)))).toEqual([
        409,
        'poll/full',
      ]);
      // One that is there is a yes to it, also without room.
      const joined = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, day(2)),
      );
      expect(said(joined.times[4])).toEqual(['alice yes', 'bob yes']);
      expect(joined.canAddTime).toBe(false);
      await w.ok(w.suggest('carol', poll, day(3)));
      expect(refused(await w.suggest('bob', poll, day(4)))).toEqual([
        409,
        'poll/full',
      ]);
      for (const i of [5, 6, 7, 8]) await w.ok(w.suggest('lead', poll, day(i)));
      expect(refused(await w.suggest('lead', poll, day(9)))).toEqual([
        409,
        'poll/max-times',
      ]);
      const [all] = await w.list('lead');
      expect(all.times).toHaveLength(
        LIMITS.timesPerPoll + LIMITS.suggestionsPerPoll,
      );
      expect(all.canAddTime).toBe(false);
    });

    it('are ahead, on one day and, from members, before the show', async () => {
      const w = await build();
      const poll = await w.start();
      const after = at(25, '19:00');
      for (const [who, time, reason] of [
        ['alice', at(-1, '19:00'), 'time/past'],
        ['alice', at(4, '22:01'), 'poll/past-midnight'],
        ['alice', after, 'poll/after-show'],
      ] as const)
        expect(refused(await w.suggest(who, poll, time))).toEqual([
          422,
          `body.startsAt ${reason}`,
        ]);
      expect(refused(await w.suggest('carol', poll, SATURDAY))).toEqual([
        403,
        'rehearsal/you-not-called',
      ]);
      await w.ok(w.suggest('root', poll, after));
    });

    it('go again: a member’s own while nobody else has answered it, any for whoever runs it, never the last', async () => {
      const w = await build();
      const poll = await w.start();
      const { times } = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, SATURDAY),
      );
      expect(times.map((t) => t.canRemove)).toEqual([false, false, true]);
      expect(refused(await w.takeOff('alice', poll, times[0]))).toEqual([
        403,
        'poll/not-your-time',
      ]);
      const own = { ...poll, times: [times[2]] };
      await w.ok(w.answer('bob', own, ['no']));
      expect(refused(await w.takeOff('alice', poll, times[2]))).toEqual([
        403,
        'poll/others-answered',
      ]);
      await w.ok(w.answer('bob', own, [null]));
      await w.ok(w.takeOff('alice', poll, times[2]), 204);
      await w.ok(w.takeOff('lead', poll, times[1]), 204);
      expect(refused(await w.takeOff('lead', poll, times[0]))).toEqual([
        403,
        'poll/last-time',
      ]);
      expect(refused(await w.takeOff('lead', poll, times[1]))).toEqual([
        409,
        'poll/time-gone',
      ]);
    });

    it('give people time to answer when the day to answer by is over', async () => {
      const w = await build();
      const poll = await w.start();
      const passed = todayPlus(-1);
      await prisma.rehearsalPoll.update({
        where: { id: poll.id },
        data: { answerBy: passed },
      });
      // Joining one that is there asks nobody anything new.
      const joined = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, TUESDAY),
      );
      expect(joined.answerBy).toBe(passed);
      const added = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, SATURDAY),
      );
      expect(added.answerBy).toBe(todayPlus(2));
    });
  });

  describe('a change by whoever runs it', () => {
    it('keeps a time that somebody has suggested meanwhile', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.suggest('alice', poll, SATURDAY));
      const saved = await w.ok<RehearsalPollDto>(
        w.update(poll, {
          ...{ location: 'Studio', addTimes: [SUNDAY] },
          removeTimeIds: [poll.times[0].id, randomUUID()],
        }),
      );
      expect(starts(saved)).toEqual([THURSDAY, SATURDAY, SUNDAY]);
      expect(saved).toMatchObject({ location: 'Studio', version: 2 });
      const old = await w.update(poll);
      expect(refused(old)[0]).toBe(409);
      expect((old.body as Problem).code).toBe('conflict/stale-version');
      expect((old.body as Problem).current.version).toBe(2);
      expect(
        refused(
          await w.update(saved, {
            removeTimeIds: saved.times.map((time) => time.id),
          }),
        ),
      ).toEqual([422, 'body.addTimes poll/last-time']);
    });

    it('asks again when it gets longer: only a no is still true, and an old page cannot answer for the new length', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes', 'no']));
      await w.ok(w.answer('bob', poll, ['late', 'yes']));
      const shorter = await w.ok<RehearsalPollDto>(
        w.update(poll, { minutes: 60 }),
      );
      expect(shorter.times.map(said)).toEqual([
        ['alice yes', 'bob late'],
        ['alice no', 'bob yes'],
      ]);
      const longer = await w.ok<RehearsalPollDto>(
        w.update(shorter, { minutes: 180 }),
      );
      expect(longer.times.map(said)).toEqual([[], ['alice no']]);
      // It says why. Where nobody has to answer again there is nothing to say.
      expect([shorter.minutesBefore, longer.minutesBefore]).toEqual([null, 60]);
      const more = await w.ok<RehearsalPollDto>(
        w.update(longer, { minutes: 210 }),
      );
      expect(more.minutesBefore).toBe(60);
      const back = await w.ok<RehearsalPollDto>(
        w.update(more, { minutes: 60 }),
      );
      expect(back.minutesBefore).toBeNull();
      expect(longer.times[0].endsAt).toBe(plus(TUESDAY, 180));
      expect(refused(await w.answer('bob', poll, ['yes']))).toEqual([
        409,
        'poll/time-gone',
      ]);
      // Thursday 18:30 and six hours are more than the day has.
      expect(refused(await w.update(back, { minutes: 360 }))).toEqual([
        422,
        'body.minutes poll/past-midnight',
      ]);
    });

    it('cancels it with everything in it', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes']));
      const events = published();
      await w.ok(w.cancel(poll), 204);
      expect(events()).toEqual(['rehearsal-polls deleted']);
      expect(refused(await w.cancel(poll))).toEqual([
        404,
        'rehearsal/not-here',
      ]);
      expect(await prisma.pollAnswer.count({ where: ofShow(w) })).toBe(0);
    });
  });

  describe('a member sets the time', () => {
    it('once everybody has answered and nobody is missing, without learning anything about the others', async () => {
      const w = await build();
      // The room is taken by another show, in which bob is needed as well.
      const other = await prisma.space.create({
        data: {
          ...{ workspaceId: w.club.id, name: 'Secret show', lineup: [] },
          eventAt: at(9, '20:00'),
          members: { create: { memberId: w.people.bob.id, role: 'member' } },
          rehearsals: {
            create: {
              ...{ startsAt: TUESDAY, endsAt: plus(TUESDAY, 60) },
              ...{ location: 'Phòng CLB', fullCast: true, songIds: [] },
            },
          },
        },
      });
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes', 'yes']));
      expect(refused(await w.set('alice', poll, poll.times[0]))).toEqual([
        403,
        'poll/someone-missing',
      ]);
      await w.ok(w.answer('bob', poll, ['late', 'no']));
      const [mine] = await w.list('alice');
      expect(mine.times.map((t) => t.canSet)).toEqual([true, false]);
      expect((await w.list('carol'))[0].times[0].canSet).toBe(false);
      expect(refused(await w.set('carol', poll, poll.times[0]))).toEqual([
        403,
        'rehearsal/you-not-called',
      ]);

      const res = await w.ok<SetTimeResultDto>(
        w.set('alice', poll, poll.times[0]),
      );
      expect(res.warnings.map((warning) => warning.type)).toEqual([
        'location-busy',
      ]);
      expect(res.rehearsal.replies.map((r) => r.memberId)).toEqual([
        w.people.alice.id,
      ]);
      expect(JSON.stringify(res)).not.toMatch(
        /bob-name|not-free|double-booked/,
      );
      await prisma.space.delete({ where: { id: other.id } });

      // Alice can take it back herself. Nobody else, the show admin included.
      expect(refused(await w.unset('lead', poll.id, res.undoId))[0]).toBe(404);
      const back = await w.undone('alice', poll.id, res.undoId);
      expect(back.times.map(said)).toEqual([['alice yes'], ['alice yes']]);
      expect(back.version).toBe(3);
    });

    it('not one that a member suggested, and not without a place', async () => {
      const w = await build();
      const poll = await w.start({ location: '' });
      const all = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, SATURDAY),
      );
      for (const who of ['alice', 'bob'] as const)
        await w.ok(w.answer(who, all, ['yes', 'yes', 'yes']));
      for (const time of [all.times[0], all.times[2]])
        expect(
          refused(await w.set('alice', all, time, { location: 'Studio' })),
        ).toEqual([403, 'poll/ask-admin']);
      const named = await w.ok<RehearsalPollDto>(
        w.update(poll, { location: 'Studio' }),
      );
      expect(refused(await w.set('alice', named, all.times[2]))).toEqual([
        403,
        'poll/ask-admin',
      ]);
      await w.ok(w.set('alice', named, all.times[0]));
    });

    it('whoever runs it names the place when there is none yet', async () => {
      const w = await build();
      const poll = await w.start({ location: '' });
      expect(refused(await w.set('lead', poll, poll.times[0]))).toEqual([
        422,
        'body.location rehearsal/no-place',
      ]);
      const { rehearsal } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0], { location: 'Studio' }),
      );
      expect(rehearsal.location).toBe('Studio');
      // One that is known counts, whatever an old page sends.
      const known = await w.start({ minutes: 90 });
      const { rehearsal: second } = await w.ok<SetTimeResultDto>(
        w.set('lead', known, known.times[0], { location: 'Studio' }),
      );
      expect(second.location).toBe('Phòng CLB');
    });
  });

  describe('undoing a set time', () => {
    it('brings back every time and answer, and what was said since as an answer to that time', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes', 'no']));
      await w.ok(w.answer('lead', poll, ['yes', 'late'], 'bob'));
      const before = await rowsOf(poll.id);
      const first = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      const events = published();
      const back = await w.undone('lead', poll.id, first.undoId);
      expect(events()).toEqual([
        'rehearsals deleted',
        'rehearsal-polls created',
      ]);
      expect(back.version).toBe(3);
      expect(await rowsOf(poll.id)).toEqual({
        ...before,
        version: 3,
        updatedAt: expect.any(Date) as Date,
      });
      expect(await w.rehearsals('lead')).toEqual([]);

      // No number is used twice, so a page from before cannot write over anything.
      const second = await w.ok<SetTimeResultDto>(
        w.set('lead', back, back.times[0]),
      );
      expect(second.rehearsal.version).toBe(4);
      expect(refused(await w.move(first.rehearsal, { note: '' }))[0]).toBe(409);

      await w.reply('bob', poll, 'no', 'Thi cuối kỳ');
      const again = await w.undone('lead', poll.id, second.undoId);
      expect(again.times.map(said)).toEqual([
        ['alice yes', 'bob no'],
        ['alice no', 'bob late'],
      ]);
      expect(again.times[0].answers[1].setBy).toBeNull();
      expect(again.version).toBe(5);
    });

    it('brings back the old time with its replies and their notes, and the other times', async () => {
      const w = await build();
      const planned = await w.plan();
      await w.reply('alice', planned, 'no', 'Đi khám');
      await w.reply('bob', planned, 'yes');
      const replies = () =>
        prisma.rehearsalReply.findMany({
          where: { rehearsalId: planned.id },
          orderBy: { memberId: 'asc' },
        });
      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY, SATURDAY] }),
      );
      await w.ok(w.answer('alice', poll, ['yes', 'no']));
      const [rows, saidBefore] = [await rowsOf(planned.id), await replies()];
      const { rehearsal, undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      expect(rehearsal).toMatchObject({
        ...{ startsAt: THURSDAY, version: 3, again: null },
        previous: { startsAt: TUESDAY },
      });
      expect(rehearsal.replies.map((r) => [r.memberId, r.reply])).toEqual([
        [w.people.alice.id, 'yes'],
      ]);

      const events = published();
      const back = await w.undone('lead', planned.id, undoId);
      expect(events()).toEqual(['rehearsals updated']);
      expect(back.version).toBe(4);
      expect(await rowsOf(planned.id)).toEqual({
        ...rows,
        updatedAt: expect.any(Date) as Date,
      });
      expect(await replies()).toEqual(saidBefore);
      expect((await w.rehearsals('lead'))[0]).toMatchObject({
        ...{ startsAt: TUESDAY, previous: null, changedAt: null, version: 4 },
      });
    });

    it('leaves the word of a person themselves alone when an admin has written another one since', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes']));
      await w.ok(w.answer('lead', poll, ['yes'], 'bob'));
      const { undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      for (const who of ['alice', 'bob'] as const)
        await w.ok(
          w.send(
            ...(['root', 'put'] as const),
            `${w.path}/rehearsals/${poll.id}/replies/${w.people[who].id}`,
            { reply: 'no', note: '' },
          ),
        );
      const [first] = (await w.undone('lead', poll.id, undoId)).times;
      expect(
        first.answers.map((a) => [a.name, a.reply, a.setBy?.name]),
      ).toEqual([
        ['alice-name', 'yes', undefined],
        ['bob-name', 'no', 'root-name'],
      ]);
    });

    it('does not bring back a reason that the person has deleted since', async () => {
      const w = await build();
      const planned = await w.plan();
      await w.reply('alice', planned, 'no', 'Đi khám');
      await w.reply('bob', planned, 'late', '19:30');
      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY] }),
      );
      const { undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      const note = `${w.path}/rehearsals/${planned.id}/me/note`;
      await w.ok(w.send('alice', 'delete', note));
      await w.undone('lead', planned.id, undoId);
      const [{ replies }] = await w.rehearsals('lead');
      const { alice, bob } = w.people;
      const noteOf = ({ id }: Member) =>
        replies.find((r) => r.memberId === id)?.note;
      expect([noteOf(alice), noteOf(bob)]).toEqual(['', '19:30']);
    });

    it('stays when somebody is removed from the show, and leaves out only their answers', async () => {
      for (const comesBack of [false, true]) {
        const w = await build();
        const poll = await w.start();
        for (const who of ['alice', 'bob'] as const)
          await w.ok(w.answer(who, poll, ['yes', 'late']));
        const { undoId } = await w.ok<SetTimeResultDto>(
          w.set('lead', poll, poll.times[0]),
        );
        const member = `${w.path}/members/${w.people.bob.id}`;
        const removed = await w.ok<RemoveSpaceMemberResultDto>(
          w.send('lead', 'delete', member),
        );
        if (comesBack)
          await w.ok(
            w.send('lead', 'post', `${member}/restore`, {
              undoId: removed.undoId,
            }),
          );
        const back = await w.undone('lead', poll.id, undoId);
        expect(back.times.map(said)).toEqual([
          ['alice yes', ...(comesBack ? ['bob yes'] : [])],
          ['alice late', ...(comesBack ? ['bob late'] : [])],
        ]);
      }
    });

    it('waits while another rehearsal is at the old time', async () => {
      const w = await build();
      const planned = await w.plan();
      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY] }),
      );
      const { undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      const other = await w.plan();
      const refusal = await w.unset('lead', planned.id, undoId);
      expect(refused(refusal)).toEqual([409, 'rehearsal/exists']);
      expect(refusal.body).toMatchObject({
        ...{ code: 'rehearsal/duplicate', existing: { id: other.id } },
      });
      expect(await w.rehearsals('lead')).toHaveLength(2);
      await w.ok(
        w.send('lead', 'delete', `${w.path}/rehearsals/${other.id}`),
        204,
      );
      await w.undone('lead', planned.id, undoId);
      const left = await w.rehearsals('lead');
      expect(left.map((r) => r.startsAt)).toEqual([TUESDAY]);
    });

    it('is refused once the rehearsal is another one, for somebody else, and after 15 minutes', async () => {
      const w = await build();
      const setOne = async (minutes: number) => {
        const poll = await w.start({ minutes });
        return w.ok<SetTimeResultDto>(w.set('lead', poll, poll.times[0]));
      };
      const changed = await setOne(60);
      await w.ok(w.move(changed.rehearsal, { note: 'New' }));
      const { id } = changed.rehearsal;
      const res = await w.unset('lead', id, changed.undoId);
      expect(refused(res)).toEqual([409, 'changed-meanwhile']);
      expect((res.body as Problem).current.note).toBe('New');

      const again = await setOne(75);
      await w.ok(w.chooseAgain(again.rehearsal, { addTimes: [SUNDAY] }));
      expect(
        refused(await w.unset('lead', again.rehearsal.id, again.undoId))[0],
      ).toBe(409);

      const deleted = await setOne(90);
      await w.ok(
        w.send(
          ...(['lead', 'delete'] as const),
          `${w.path}/rehearsals/${deleted.rehearsal.id}`,
        ),
        204,
      );
      expect(
        refused(await w.unset('lead', deleted.rehearsal.id, deleted.undoId))[0],
      ).toBe(404);

      const late = await setOne(105);
      expect(
        refused(await w.unset('root', late.rehearsal.id, late.undoId)),
      ).toEqual([404, 'too-late-to-undo']);
      const now = Date.now();
      jest.spyOn(Date, 'now').mockReturnValue(now + UNDO_MS + 1);
      expect(
        refused(await w.unset('lead', late.rehearsal.id, late.undoId)),
      ).toEqual([404, 'too-late-to-undo']);
    });

    it('is forgotten with the club account of anybody it holds answers of', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('bob', poll, ['yes', 'no']));
      const { undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      const undo = app.get(UndoMemory);
      const { size } = undo;
      await w.ok(
        w.send(
          ...(['root', 'delete'] as const),
          `/api/workspaces/${w.club.id}/members/${w.people.bob.id}`,
        ),
        204,
      );
      expect(undo.size).toBe(size - 1);
      expect(refused(await w.unset('lead', poll.id, undoId))).toEqual([
        404,
        'too-late-to-undo',
      ]);
    });

    it('needs the rights that it was set with', async () => {
      const w = await build();
      const poll = await w.start();
      const { undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      const where = {
        spaceId_memberId: { spaceId: w.show.id, memberId: w.people.lead.id },
      };
      await prisma.spaceMember.update({ where, data: { role: 'member' } });
      expect(refused(await w.unset('lead', poll.id, undoId))).toEqual([
        403,
        'show/only-admins',
      ]);
      expect(await w.rehearsals('lead')).toHaveLength(1);
    });
  });

  describe('choosing again', () => {
    it('leaves the old time everywhere until another one is set', async () => {
      const w = await build();
      const planned = await w.plan();
      const link = await w.ok<{ url: string }>(
        w.send('alice', 'post', `/api/workspaces/${w.club.id}/calendar-link`),
        201,
      );
      const calendar = async () =>
        (await http(app).get(new URL(link.url).pathname)).text;
      const stamp = (iso: string) => iso.replace(/[-:]|\.\d{3}/g, '');
      const sequence = (ics: string) => Number(/SEQUENCE:(\d+)/.exec(ics)?.[1]);
      const before = await calendar();
      expect(before).toContain(stamp(TUESDAY));

      const events = published();
      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY, SATURDAY] }),
      );
      expect(events()).toEqual(['rehearsals updated']);
      expect(poll).toMatchObject({ id: planned.id, state: 'open', version: 2 });
      expect(await w.list('lead')).toEqual([]);
      const during = await calendar();
      expect(during).toContain(stamp(TUESDAY));
      expect(during).not.toContain(stamp(THURSDAY));
      const [show] = (await w.home('alice')).shows;
      expect(show.polls).toEqual([]);
      expect(show.nextRehearsals[0]).toMatchObject({
        startsAt: TUESDAY,
        again: { id: planned.id, state: 'open' },
      });
      const { shows } = await w.overview();
      expect(shows[0].polls).toEqual([
        expect.objectContaining({ id: planned.id, startsAt: TUESDAY }),
      ]);

      // A page that still has the old number cannot delete the question.
      expect(refused(await w.move(planned, { location: 'X' }))[0]).toBe(409);
      await w.ok(w.set('lead', poll, poll.times[1]));
      const after = await calendar();
      expect(after).toContain(stamp(SATURDAY));
      expect(after).not.toContain(stamp(TUESDAY));
      expect(sequence(after)).toBeGreaterThan(sequence(before));
    });

    it('ends when it is moved by hand, not when only the place changes', async () => {
      const w = await build();
      const planned = await w.plan();
      await w.ok(w.chooseAgain(planned, { addTimes: [THURSDAY] }));
      const [asked] = await w.rehearsals('lead');
      const { rehearsal } = await w.ok<RehearsalWriteResultDto>(
        w.move(asked, { location: 'Studio' }),
      );
      expect(rehearsal.again).toMatchObject({
        ...{ state: 'open', location: 'Studio', version: 3 },
      });
      const moved = await w.ok<RehearsalWriteResultDto>(
        w.move(rehearsal, { startsAt: SUNDAY, endsAt: plus(SUNDAY, 120) }),
      );
      expect(moved.rehearsal.again).toBeNull();
      expect(await pollCount(w)).toBe(0);
      const late = await w.keep(planned);
      expect(refused(late)).toEqual([409, 'poll/set-already']);
      expect((late.body as Problem).current.startsAt).toBe(SUNDAY);
    });

    it('keeps the time it has: nobody sees the others any more, and a second tap does nothing', async () => {
      const w = await build();
      const planned = await w.plan();
      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY] }),
      );
      await w.ok(w.suggest('alice', poll, SATURDAY));
      await w.ok(w.answer('bob', poll, ['no']));
      const events = published();
      await w.ok(w.keep(planned), 204);
      await w.ok(w.keep(planned), 204);
      expect(events()).toEqual(['rehearsals updated']);
      const again = async (who: Who) => (await w.rehearsals(who))[0].again;
      expect(await again('bob')).toBeNull();
      expect(await again('alice')).toMatchObject({ state: 'kept' });
      const left = await again('lead');
      expect(left?.times.map(said)).toEqual([['alice yes']]);
      expect(left?.version).toBe(2);

      // Whoever runs it can ask again, and what alice wished for is among the times.
      const open = await w.ok<RehearsalPollDto>(
        w.chooseAgain({ ...planned, version: 2 }, { addTimes: [SUNDAY] }),
      );
      expect(starts(open)).toEqual([SATURDAY, SUNDAY]);
      expect(open.answerBy).toBe(todayPlus(2));
    });

    it('needs at least one time, and not the one it has', async () => {
      const w = await build();
      const planned = await w.plan();
      const again = async (more: object) =>
        refused(await w.chooseAgain(planned, more));
      expect(await again({})).toEqual([422, 'body.addTimes poll/none']);
      expect(await again({ addTimes: [THURSDAY, TUESDAY] })).toEqual([
        422,
        'body.addTimes.1 poll/present-time',
      ]);
      expect(await pollCount(w)).toBe(0);
      const wrong = await w.chooseAgain(
        { ...planned, version: 9 },
        { addTimes: [THURSDAY] },
      );
      expect((wrong.body as Problem).code).toBe('conflict/stale-version');
    });
  });

  describe('another time for a rehearsal that is set', () => {
    it('comes from people for whom it does not work, one each, and is nobody else’s business', async () => {
      const w = await build();
      const planned = await w.plan();
      expect(refused(await w.suggestOther('alice', planned, SATURDAY))).toEqual(
        [403, 'poll/answer-first'],
      );
      expect(refused(await w.suggestOther('carol', planned, SATURDAY))).toEqual(
        [403, 'rehearsal/you-not-called'],
      );
      expect((await w.reply('alice', planned, 'no')).canSuggestTime).toBe(true);
      await w.reply('bob', planned, 'late');
      const events = published();
      const first = await w.ok<RehearsalPollDto>(
        w.suggestOther('alice', planned, THURSDAY),
      );
      expect(events()).toEqual(['rehearsals updated']);
      expect(first).toMatchObject({ state: 'asked', answerBy: '', version: 1 });
      // Another wish takes the place of the first. Both want Saturday now.
      await w.ok(w.suggestOther('alice', planned, SATURDAY));
      const bobs = await w.ok<RehearsalPollDto>(
        w.suggestOther('bob', planned, SATURDAY),
      );
      expect(JSON.stringify(bobs)).not.toContain('alice-name');
      expect(JSON.stringify(bobs)).not.toContain(w.people.alice.id + '","name');
      expect(bobs.times[0].suggestedBy?.name).toBe('bob-name');
      const again = async (who: Who) => (await w.rehearsals(who))[0].again;
      const all = await again('lead');
      expect(all?.times.map(said)).toEqual([['alice yes', 'bob yes']]);
      expect(all?.times[0].suggestedBy?.name).toBe('alice-name');
      expect(await again('carol')).toBeNull();
      expect((await w.overview()).shows[0].polls).toEqual([
        expect.objectContaining({
          state: 'asked',
          waitingFor: [],
          askedBy: [
            expect.objectContaining({ name: 'alice-name' }),
            expect.objectContaining({ name: 'bob-name' }),
          ],
        }),
      ]);

      // Alice takes hers back, bob's stays and is his.
      const [time] = bobs.times;
      expect(refused(await w.takeOff('lead', planned, time))).toEqual([
        403,
        'poll/not-your-time',
      ]);
      await w.ok(w.takeOff('alice', planned, time), 204);
      expect((await again('lead'))?.times[0].suggestedBy?.name).toBe(
        'bob-name',
      );
      await w.ok(w.takeOff('bob', planned, time), 204);
      expect(await pollCount(w)).toBe(0);
    });

    it('is set by whoever runs it, or answered with the time it has', async () => {
      const w = await build();
      const planned = await w.plan();
      await w.reply('alice', planned, 'no');
      await w.reply('bob', planned, 'yes');
      const wish = await w.ok<RehearsalPollDto>(
        w.suggestOther('alice', planned, SATURDAY),
      );
      expect(refused(await w.set('alice', wish, wish.times[0]))).toEqual([
        403,
        'poll/ask-admin',
      ]);
      // It is not a question to everybody.
      expect(refused(await w.answer('alice', wish, ['no']))).toEqual([
        409,
        'poll/over',
      ]);
      expect(refused(await w.answer('bob', wish, ['yes']))).toEqual([
        409,
        'poll/set-already',
      ]);
      await w.ok(w.keep(planned), 204);
      expect(refused(await w.suggestOther('alice', planned, SUNDAY))).toEqual([
        403,
        'poll/decided',
      ]);
      const [mine] = await w.rehearsals('alice');
      expect(mine.canSuggestTime).toBe(false);

      const other = await w.plan({ location: 'Studio' });
      await w.reply('alice', other, 'late');
      const second = await w.ok<RehearsalPollDto>(
        w.suggestOther('alice', other, SATURDAY),
      );
      const { rehearsal } = await w.ok<SetTimeResultDto>(
        w.set('lead', second, second.times[0]),
      );
      expect(rehearsal).toMatchObject({
        ...{ id: other.id, startsAt: SATURDAY, version: 2, again: null },
      });
      expect(rehearsal.replies).toEqual([
        { memberId: w.people.alice.id, reply: 'yes', note: '', setBy: null },
      ]);
    });

    it('is undone whatever people have said since: the old time is back with every answer', async () => {
      for (const since of ['yes', 'late', 'no'] as const) {
        const w = await build();
        const planned = await w.plan();
        await w.reply('alice', planned, 'no', 'Đi khám');
        await w.reply('bob', planned, 'yes');
        const wish = await w.ok<RehearsalPollDto>(
          w.suggestOther('alice', planned, SATURDAY),
        );
        const { undoId } = await w.ok<SetTimeResultDto>(
          w.set('lead', wish, wish.times[0]),
        );
        await w.reply('alice', planned, since);
        await w.reply('bob', planned, 'yes');
        const { poll } = await w.ok<UnsetTimeResultDto>(
          w.unset('lead', planned.id, undoId),
        );
        const [now] = await w.rehearsals('lead');
        expect(now).toMatchObject({ startsAt: TUESDAY, version: 3 });
        const replies = now.replies.map((r) => [r.memberId, r.reply, r.note]);
        expect(replies.sort()).toEqual(
          [
            [w.people.alice.id, 'no', 'Đi khám'],
            [w.people.bob.id, 'yes', ''],
          ].sort(),
        );
        // Bob was only answering the rehearsal. Alice can't come then any more after all.
        expect(poll?.times.map(said) ?? null).toEqual(
          since === 'no' ? null : [['alice yes']],
        );
        expect(now.again?.times.map(said) ?? null).toEqual(
          since === 'no' ? null : [['alice yes']],
        );
        const [bobs] = await w.rehearsals('bob');
        expect(bobs.again).toBeNull();
        const [alices] = await w.rehearsals('alice');
        expect(alices.canSuggestTime).toBe(since === 'no');
      }
    });

    it('is over when the rehearsal has begun, on every route', async () => {
      const w = await build();
      const planned = await w.plan();
      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY, SATURDAY] }),
      );
      await prisma.rehearsal.update({
        where: { id: planned.id },
        data: { startsAt: new Date(Date.now() - HOUR) },
      });
      const now = { id: planned.id, version: 2 };
      const over = [409, 'poll/over'];
      for (const res of [
        await w.answer('alice', poll, ['yes']),
        await w.suggest('alice', poll, SUNDAY),
        await w.takeOff('lead', poll, poll.times[0]),
        await w.set('lead', poll, poll.times[0]),
        await w.update(poll),
        await w.cancel(poll),
        await w.keep(poll),
        await w.chooseAgain(now, { addTimes: [SUNDAY] }),
        await w.suggestOther('alice', poll, SUNDAY),
      ])
        expect(refused(res)).toEqual(over);
      expect((await w.rehearsals('lead'))[0].again).toBeNull();
    });
  });

  describe('at the same moment', () => {
    /** Both answers, whichever came first. */
    const together = async (...sent: PromiseLike<{ status: number }>[]) =>
      (await Promise.all(sent)).map((res) => res.status);

    /** Sent at once, every other time in the other order. */
    const race = async <T>(
      i: number,
      a: () => PromiseLike<T>,
      b: () => PromiseLike<T>,
    ): Promise<[T, T]> => {
      if (i % 2 === 0) return Promise.all([a(), b()]);
      const [second, first] = await Promise.all([b(), a()]);
      return [first, second];
    };

    it('two people set: one time counts, and the other person learns which', async () => {
      for (let i = 0; i < 4; i++) {
        const w = await build();
        const poll = await w.start();
        await w.ok(w.answer('alice', poll, ['yes', 'late']));
        const [a, b] = await Promise.all([
          w.set('lead', poll, poll.times[0]),
          w.set('root', poll, poll.times[1]),
        ]);
        expect([a.status, b.status].sort()).toEqual([200, 409]);
        const [won, lost] = a.status === 200 ? [a, b] : [b, a];
        const { rehearsal } = won.body as SetTimeResultDto;
        expect(refused(lost)).toEqual([409, 'poll/set-already']);
        expect((lost.body as Problem).code).toBe('poll/closed');
        expect((lost.body as Problem).current).toMatchObject({
          ...{ id: poll.id, startsAt: rehearsal.startsAt },
        });
        const left = await w.rehearsals('lead');
        expect(left).toHaveLength(1);
        expect(left[0].replies).toEqual([
          expect.objectContaining({ memberId: w.people.alice.id }),
        ]);
      }
    });

    it('somebody answers while the time is set: the answer is a reply, or they are told', async () => {
      for (let i = 0; i < 6; i++) {
        const w = await build();
        const poll = await w.start();
        const [answered, set] = await race(
          i,
          () => w.answer('alice', poll, ['no']),
          () => w.set('lead', poll, poll.times[0]),
        );
        expect(set.status).toBe(200);
        const [{ replies }] = await w.rehearsals('lead');
        if (answered.status === 200)
          expect(replies.map((r) => r.reply)).toEqual(['no']);
        else {
          expect(refused(answered)).toEqual([409, 'poll/set-already']);
          expect(replies).toEqual([]);
        }
      }
    });

    it('somebody changes it while the time is set: only one of them is saved', async () => {
      const w = await build();
      const poll = await w.start();
      const [set, update] = await Promise.all([
        w.set('root', poll, poll.times[0]),
        w.update(poll, { location: 'Studio' }),
      ]);
      expect([set.status, update.status].sort()).toEqual([200, 409]);
      const [rehearsal] = await w.rehearsals('lead');
      if (set.status === 200) expect(rehearsal.location).toBe('Phòng CLB');
      else expect(rehearsal).toBeUndefined();
    });

    it('somebody suggests a time while it is set or changed: nothing is in the way', async () => {
      const w = await build();
      const poll = await w.start();
      const [added, updated] = await Promise.all([
        w.suggest('alice', poll, SATURDAY),
        w.update(poll, { removeTimeIds: [poll.times[0].id] }),
      ]);
      expect([added.status, updated.status]).toEqual([200, 200]);
      const [now] = await w.list('lead');
      expect(starts(now)).toEqual([THURSDAY, SATURDAY]);
      const statuses = await together(
        w.set('lead', now, now.times[0]),
        w.suggest('bob', now, SUNDAY),
      );
      expect(statuses[0]).toBe(200);
      expect([200, 409]).toContain(statuses[1]);
    });

    it('a time goes while somebody answers or sets it', async () => {
      const w = await build();
      const poll = await w.start();
      const [answered, gone] = await Promise.all([
        w.answer('alice', poll, ['yes', 'yes']),
        w.takeOff('lead', poll, poll.times[0]),
      ]);
      expect(gone.status).toBe(204);
      expect([200, 409]).toContain(answered.status);
      const kept = await prisma.pollAnswer.count({ where: ofShow(w) });
      expect(kept).toBe(answered.status === 200 ? 1 : 0);
      expect(refused(await w.set('lead', poll, poll.times[0]))).toEqual([
        409,
        'poll/time-gone',
      ]);
    });

    it('two people suggest the same time: it is there once, with a yes of both', async () => {
      const w = await build();
      const poll = await w.start();
      expect(
        await together(
          w.suggest('alice', poll, SATURDAY),
          w.suggest('bob', poll, SATURDAY),
        ),
      ).toEqual([200, 200]);
      const [{ times }] = await w.list('lead');
      expect(times.map(said)).toEqual([[], [], ['alice yes', 'bob yes']]);

      const planned = await w.plan();
      await w.reply('alice', planned, 'no');
      await w.reply('bob', planned, 'no');
      expect(
        await together(
          w.suggestOther('alice', planned, SUNDAY),
          w.suggestOther('bob', planned, SUNDAY),
        ),
      ).toEqual([200, 200]);
      const [{ again }] = await w.rehearsals('lead');
      expect(again?.times.map(said)).toEqual([['alice yes', 'bob yes']]);
    });

    it('it is set and cancelled: one of both is told', async () => {
      for (let i = 0; i < 4; i++) {
        const w = await build();
        const poll = await w.start();
        const [set, cancel] = await race(
          i,
          () => w.set('root', poll, poll.times[0]),
          () => w.cancel(poll),
        );
        expect([
          [200, 409],
          [404, 204],
        ]).toContainEqual([set.status, cancel.status]);
        expect(await w.rehearsals('lead')).toHaveLength(
          set.status === 200 ? 1 : 0,
        );
        expect(await pollCount(w)).toBe(0);
      }
    });

    it('it is moved by hand and set: only one new time counts', async () => {
      const w = await build();
      const planned = await w.plan();
      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY] }),
      );
      const statuses = await together(
        w.move(
          { ...planned, version: 2 },
          { startsAt: SUNDAY, endsAt: plus(SUNDAY, 120) },
        ),
        w.set('root', poll, poll.times[0]),
      );
      expect([...statuses].sort()).toEqual([200, 409]);
      const [now] = await w.rehearsals('lead');
      expect(now.startsAt).toBe(statuses[0] === 200 ? SUNDAY : THURSDAY);
      expect(now.version).toBe(3);
    });

    it('one undo is used twice: it is undone once', async () => {
      const w = await build();
      const poll = await w.start();
      const { undoId } = await w.ok<SetTimeResultDto>(
        w.set('lead', poll, poll.times[0]),
      );
      const [first, ...rest] = (
        await together(
          w.unset('lead', poll.id, undoId),
          w.unset('lead', poll.id, undoId),
        )
      ).sort();
      expect([first, rest[0] >= 400]).toEqual([200, true]);
      expect(await pollCount(w)).toBe(1);
      expect(await w.rehearsals('lead')).toEqual([]);
    });
  });

  describe('people and songs that come and go', () => {
    const setParts = (w: World, members: Member[]) =>
      prisma.spaceSong.update({
        where: { id: w.duet.id },
        data: {
          parts: members.map(({ id }) => ({
            ...{ id: randomUUID(), name: 'Vocals', memberIds: [id] },
          })),
        },
      });

    it('needs whoever has a part now, and keeps the answers of whoever lost theirs', async () => {
      const w = await build();
      const { alice, bob, carol } = w.people;
      const poll = await w.start();
      for (const who of ['alice', 'bob'] as const)
        await w.ok(w.answer(who, poll, ['yes', 'yes']));
      expect((await w.list('alice'))[0].times[0].canSet).toBe(true);

      await setParts(w, [alice, carol]);
      const [now] = await w.list('lead');
      expect(now.calledMemberIds).toEqual([alice.id, carol.id].sort());
      expect(now.times[0].counts).toEqual({ yes: 1, late: 0, no: 0, none: 1 });
      expect((await w.list('alice'))[0].times[0].canSet).toBe(false);
      expect((await w.home('carol')).shows[0].polls).toHaveLength(1);
      expect((await w.home('bob')).shows[0].polls).toEqual([]);

      await setParts(w, [alice, bob]);
      expect(said((await w.list('lead'))[0].times[0])).toEqual([
        'alice yes',
        'bob yes',
      ]);
    });

    it('forgets the answers of somebody who is removed, and has them back when that is undone', async () => {
      const w = await build();
      const poll = await w.start({ fullCast: true, songIds: [] });
      const withSaturday = await w.ok<RehearsalPollDto>(
        w.suggest('bob', poll, SATURDAY),
      );
      await w.ok(w.answer('bob', poll, ['late', 'no']));
      const member = `${w.path}/members/${w.people.bob.id}`;
      const { undoId } = await w.ok<RemoveSpaceMemberResultDto>(
        w.send('lead', 'delete', member),
      );
      const [without] = await w.list('lead');
      expect(without.times.map(said)).toEqual([['lead yes'], ['lead yes'], []]);
      expect(starts(without)).toEqual(starts(withSaturday));

      // A time that is gone by then stays gone.
      await w.ok(w.takeOff('lead', poll, poll.times[1]), 204);
      await w.ok(w.send('lead', 'post', `${member}/restore`, { undoId }));
      expect((await w.list('lead'))[0].times.map(said)).toEqual([
        ['bob late', 'lead yes'],
        ['bob yes'],
      ]);
    });

    it('brings back a suggestion when a removal is undone, and makes none out of an answer', async () => {
      const w = await build();
      const planned = await w.plan({ fullCast: true, songIds: [] });
      const member = `${w.path}/members/${w.people.bob.id}`;
      const removeBob = async () => {
        const { undoId } = await w.ok<RemoveSpaceMemberResultDto>(
          w.send('lead', 'delete', member),
        );
        return () =>
          w.ok(w.send('lead', 'post', `${member}/restore`, { undoId }));
      };
      const bobs = async () => (await w.rehearsals('bob'))[0].again?.times;

      await w.reply('bob', planned, 'no');
      await w.ok(w.suggestOther('bob', planned, SUNDAY));
      await (
        await removeBob()
      )();
      expect((await bobs())?.map((t) => t.startsAt)).toEqual([SUNDAY]);
      await w.ok(w.takeOff('bob', planned, (await bobs())![0]), 204);

      const poll = await w.ok<RehearsalPollDto>(
        w.chooseAgain(planned, { addTimes: [THURSDAY] }),
      );
      const all = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, SATURDAY),
      );
      await w.ok(w.answer('bob', all, ['yes', 'yes']));
      const restore = await removeBob();
      await w.ok(w.keep(planned), 204);
      await restore();
      expect(await bobs()).toBeUndefined();
      const [{ again }] = await w.rehearsals('lead');
      expect(again?.times.map(said)).toEqual([['alice yes']]);
    });

    it('does not take back an invitation by mistake of somebody who has answered', async () => {
      const w = await build();
      const poll = await w.start({ fullCast: true, songIds: [] });
      const members = `${w.path}/members`;
      const memberIds = [w.people.dan.id, w.people.root.id];
      await w.ok(w.send('lead', 'post', members, { memberIds }), 201);
      await w.ok(w.answer('dan', poll, ['yes']));
      await w.ok(w.send('lead', 'post', `${members}/take-back`, { memberIds }));
      const [now] = await w.list('lead');
      expect(now.calledMemberIds).toContain(w.people.dan.id);
      expect(now.calledMemberIds).not.toContain(w.people.root.id);
      expect(said(now.times[0])).toEqual(['dan yes', 'lead yes']);
    });

    it('leaves no name behind of somebody who has left the club', async () => {
      const w = await build();
      await prisma.spaceMember.update({
        where: {
          spaceId_memberId: { spaceId: w.show.id, memberId: w.people.carol.id },
        },
        data: { role: 'admin' },
      });
      const poll = await w.start();
      await w.ok(w.answer('carol', poll, ['late'], 'alice'));
      await w.ok(w.suggest('bob', poll, SATURDAY));
      for (const who of ['carol', 'bob'] as const)
        await w.ok(
          w.send(
            ...(['root', 'delete'] as const),
            `/api/workspaces/${w.club.id}/members/${w.people[who].id}`,
          ),
          204,
        );
      const [now] = await w.list('lead');
      expect(JSON.stringify(now)).not.toMatch(/carol|bob/);
      expect(now.times[0].answers[0].setBy).toEqual({
        ...{ memberId: null, name: FORMER_MEMBER },
      });
      expect(now.times[2].suggestedBy).toBeNull();
    });

    it('says no more who suggested a time once that person is not needed', async () => {
      const suggester = async (w: World) => {
        const names: (string | undefined)[] = [];
        for (const who of ['lead', 'root', 'alice'] as const) {
          const [{ times }] = await w.list(who);
          names.push(times.at(-1)?.suggestedBy?.name);
        }
        return names;
      };
      const bobs = ['bob-name', 'bob-name', 'bob-name'];
      const nobody = [undefined, undefined, undefined];

      // Off the song that it is about.
      const off = await build();
      const poll = await off.start();
      await off.ok(off.suggest('bob', poll, SATURDAY));
      expect(await suggester(off)).toEqual(bobs);
      const song = await prisma.spaceSong.findUniqueOrThrow({
        where: { id: off.duet.id },
      });
      const parts = (song.parts as { name: string }[]).map((part) =>
        part.name === 'Guitar' ? { ...part, memberIds: [] } : part,
      );
      const put = (data: object) =>
        prisma.spaceSong.update({ where: { id: song.id }, data });
      await put({ parts });
      expect(await suggester(off)).toEqual(nobody);
      const [bobReads] = await off.list('bob');
      expect(bobReads.times.at(-1)?.suggestedBy?.name).toBe('bob-name');
      // Needed again.
      await put({ parts: song.parts as object[] });
      expect(await suggester(off)).toEqual(bobs);

      // Out of the show, by an admin or by themselves.
      for (const who of ['lead', 'bob'] as const) {
        const w = await build();
        const all = await w.start({ fullCast: true, songIds: [] });
        await w.ok(w.suggest('bob', all, SATURDAY));
        expect(await suggester(w)).toEqual(bobs);
        await w.ok(
          w.send(who, 'delete', `${w.path}/members/${w.people.bob.id}`),
        );
        expect(await suggester(w)).toEqual(nobody);
        expect(JSON.stringify(await w.list('alice'))).not.toContain('bob');
      }
    });

    it('goes on without a song that left the setlist, and cannot be set without any', async () => {
      const w = await build();
      const poll = await w.start({ songIds: [w.duet.id, w.solo.id] });
      const events = published();
      const drop = (id: string) =>
        w.ok<{ removedFromRehearsals?: number }>(
          w.send('lead', 'post', `${w.path}/songs/${id}/unfinalize`, {}),
        );
      expect(await drop(w.duet.id)).toMatchObject({ removedFromRehearsals: 1 });
      expect(events()).toContain('rehearsal-polls changed');
      const [one] = await w.list('lead');
      expect(one).toMatchObject({
        ...{ songIds: [w.solo.id], firstSong: 'Solo', version: 2 },
        calledMemberIds: [w.people.carol.id],
      });
      await w.ok(w.send('lead', 'delete', `${w.path}/songs/${w.solo.id}`));
      const [none] = await w.list('lead');
      expect(none).toMatchObject({ songIds: [], calledMemberIds: [] });
      expect(none.times.map((t) => t.canSet)).toEqual([false, false]);
      expect(refused(await w.set('lead', none, poll.times[0]))).toEqual([
        403,
        'song/none',
      ]);
    });

    it('goes with its show', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes']));
      await w.ok(w.send('root', 'delete', w.path), 204);
      expect(await rowsOf(poll.id)).toBeNull();
      expect(await prisma.pollAnswer.count({ where: ofShow(w) })).toBe(0);
    });
  });

  describe('who reads what', () => {
    it('tells names to whoever runs it, numbers and who can come to people needed, and no answers to anybody else', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['yes', 'no']));
      await w.ok(w.answer('lead', poll, ['late', 'yes'], 'bob'));
      const read = async (who: Who) => (await w.list(who))[0].times;
      const counts = [
        { yes: 1, late: 1, no: 0, none: 0 },
        { yes: 1, late: 0, no: 1, none: 0 },
      ];
      for (const who of ['lead', 'root'] as const) {
        const times = await read(who);
        expect(times.map(said)).toEqual([
          ['alice yes', 'bob late'],
          ['alice no', 'bob yes'],
        ]);
        expect(times.map((t) => t.counts)).toEqual(counts);
        expect(times[0].answers[1].setBy?.name).toBe('lead-name');
      }
      const alices = await read('alice');
      expect(alices.map(said)).toEqual([
        ['alice yes'],
        ['alice no', 'bob yes'],
      ]);
      expect(alices.map((t) => t.counts)).toEqual(counts);
      // That an admin wrote it down is between bob and them.
      expect(alices[1].answers[1].setBy).toBeNull();
      const bobs = await read('bob');
      expect(bobs.map(said)).toEqual([['alice yes', 'bob late'], ['bob yes']]);
      expect(bobs[1].answers[0].setBy?.name).toBe('lead-name');
      const carols = await read('carol');
      expect(carols.map(said)).toEqual([[], []]);
      expect(carols.map((t) => t.counts)).toEqual([null, null]);
      // Whoever adds a time can come then, so that is not for carol either.
      const suggested = await w.ok<RehearsalPollDto>(
        w.suggest('alice', poll, SATURDAY),
      );
      const suggester = async (who: Who) =>
        (await read(who))[2].suggestedBy?.name;
      expect(await suggester('bob')).toBe('alice-name');
      expect(await suggester('lead')).toBe('alice-name');
      expect(await suggester('carol')).toBeUndefined();
      expect(JSON.stringify(await w.list('carol'))).not.toContain('-name');
      await w.ok(w.takeOff('alice', poll, suggested.times[2]), 204);
      expect((await w.send('dan', 'get', w.path)).status).toBe(404);

      // Home is the same, and only for people needed.
      const [home] = (await w.home('alice')).shows;
      expect(home.polls[0].times.map(said)).toEqual(alices.map(said));
      expect((await w.home('carol')).shows[0].polls).toEqual([]);
      expect((await w.home('lead')).shows[0].polls).toEqual([]);
      expect(
        (await w.send('alice', 'get', `/api/workspaces/${w.club.id}/overview`))
          .status,
      ).toBe(403);
    });

    it('tells the overview who has not answered at all', async () => {
      const w = await build();
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['no', 'yes']));
      const polls = async () => (await w.overview()).shows[0].polls;
      expect(await polls()).toEqual([
        expect.objectContaining({
          ...{ id: poll.id, state: 'open', startsAt: null, called: 2 },
          waitingFor: [expect.objectContaining({ name: 'bob-name' })],
          times: [
            { startsAt: TUESDAY, nobodyMissing: false },
            { startsAt: THURSDAY, nobodyMissing: false },
          ],
        }),
      ]);
      await w.ok(w.answer('bob', poll, ['yes', 'late']));
      const [{ waitingFor, times }] = await polls();
      expect(waitingFor).toEqual([]);
      expect(times.map((t) => t.nobodyMissing)).toEqual([false, true]);
    });

    it('sends nothing but the kind of a change to open pages', async () => {
      const w = await build();
      const publish = jest.spyOn(hub, 'publish');
      const poll = await w.start();
      await w.ok(w.answer('alice', poll, ['no', 'no']));
      await w.ok(w.set('lead', poll, poll.times[0]));
      for (const [event] of publish.mock.calls) {
        expect(event.ids).toEqual([poll.id]);
        expect(JSON.stringify(event)).not.toMatch(/-name|"no"|reply/);
      }
      expect(publish).toHaveBeenCalledTimes(4);
    });

    it('names the show in which the reader is busy, and nobody else’s', async () => {
      const w = await build();
      const other = await prisma.space.create({
        data: {
          ...{ workspaceId: w.club.id, name: 'Acoustic Night', lineup: [] },
          eventAt: at(9, '20:00'),
          members: { create: { memberId: w.people.bob.id, role: 'member' } },
          rehearsals: {
            create: {
              ...{ startsAt: TUESDAY, endsAt: plus(TUESDAY, 60) },
              ...{ location: 'Elsewhere', fullCast: true, songIds: [] },
            },
          },
        },
      });
      await w.start();
      const clash = async (who: Who) =>
        (await w.list(who))[0].times.map((time) => time.clash);
      expect(await clash('bob')).toEqual([other.name, null]);
      for (const who of ['alice', 'lead', 'root'] as const)
        expect(await clash(who)).toEqual([null, null]);
    });
  });

  describe('without a time it is no rehearsal', () => {
    it('is in no calendar, no number and no list of rehearsals, and keeps nobody busy', async () => {
      const w = await build();
      await w.start();
      expect(await w.rehearsals('lead')).toEqual([]);
      const [show] = (await w.home('alice')).shows;
      expect(show.nextRehearsals).toEqual([]);
      const { url } = await w.ok<{ url: string }>(
        w.send('alice', 'post', `/api/workspaces/${w.club.id}/calendar-link`),
        201,
      );
      const feed = (await http(app).get(new URL(url).pathname)).text;
      expect(feed.match(/BEGIN:VEVENT/g)).toHaveLength(1);
      const free = await w.ok<object>(
        w.send(
          ...(['lead', 'get'] as const),
          `${w.path}/availability?from=${at(0, '00:00')}&to=${at(10, '00:00')}`,
        ),
      );
      expect(JSON.stringify(free)).not.toContain(TUESDAY);
      // Another rehearsal at one of the times meets nobody who is busy.
      const { warnings } = await w.ok<RehearsalWriteResultDto>(
        w.send('lead', 'post', `${w.path}/rehearsals`, {
          ...{ startsAt: TUESDAY, endsAt: plus(TUESDAY, 120), note: '' },
          ...{ location: 'Phòng CLB', fullCast: true, songIds: [] },
        }),
        201,
      );
      expect(warnings.map((warning) => warning.type)).toEqual(['not-free']);
    });

    it('is only for whoever runs it once all times have passed, and gone a week later', async () => {
      const w = await build();
      const poll = await w.start();
      const planned = await w.plan({ location: 'Studio' });
      await w.ok(w.chooseAgain(planned, { addTimes: [SUNDAY] }));
      const passed = (days: number) =>
        prisma.pollTime.updateMany({
          where: { pollId: poll.id, id: poll.times[1].id },
          data: { startsAt: new Date(Date.now() - days * DAY) },
        });
      await prisma.pollTime.delete({ where: { id: poll.times[0].id } });
      await passed(6);
      expect(await w.list('alice')).toEqual([]);
      const [left] = await w.list('lead');
      expect(left.times).toEqual([]);
      expect((await w.home('alice')).shows[0].polls).toEqual([]);
      const cleanUp = () => app.get(AccountCleanupService).purge();
      await cleanUp();
      expect(await pollCount(w)).toBe(2);

      // With a new time it goes on.
      const on = await w.ok<RehearsalPollDto>(w.suggest('lead', poll, SUNDAY));
      expect(on.answerBy).toBe(todayPlus(2));
      await prisma.pollTime.deleteMany({
        where: { pollId: poll.id, startsAt: SUNDAY },
      });
      await passed(8);
      await cleanUp();
      expect(await rowsOf(poll.id)).toBeNull();
      expect(await pollCount(w)).toBe(1);

      // Other times for a rehearsal go when it is over.
      await prisma.rehearsal.update({
        where: { id: planned.id },
        data: {
          startsAt: new Date(Date.now() - 3 * HOUR),
          endsAt: new Date(Date.now() - HOUR),
        },
      });
      await cleanUp();
      expect(await pollCount(w)).toBe(0);
      expect(await w.rehearsals('lead')).toHaveLength(1);
    });

    it('costs Home a fixed number of queries', async () => {
      const w = await build();
      await w.start();
      const planned = await w.plan({ location: 'Studio' });
      await w.ok(w.chooseAgain(planned, { addTimes: [SUNDAY] }));
      const driver = jest.requireActual<{
        prototype: { prepare: (sql: string) => unknown };
      }>('better-sqlite3');
      const prepare = jest.spyOn(driver.prototype, 'prepare');
      const queries = async () => {
        prepare.mockClear();
        await w.home('alice');
        return prepare.mock.calls.filter(([sql]) => /^\s*SELECT/i.test(sql))
          .length;
      };
      const few = await queries();
      for (let i = 0; i < 5; i++) await w.start({ minutes: 30 + i * 15 });
      expect(await queries()).toBe(few);
      expect(few).toBeLessThanOrEqual(HOME_QUERIES);
    });
  });
});

/**
 * Of the whole request, from the session to the things people bring. Five of them are for the times to choose from, three for
 * backstage pictures on a day without a show or a rehearsal.
 */
const HOME_QUERIES = 30;

const todayPlus = (days: number) => addDaysYmd(todayYmd(TZ), days);
const ofShow = ({ show }: { show: Space }) => ({
  time: { poll: { spaceId: show.id } },
});
