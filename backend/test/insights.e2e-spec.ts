import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import type {
  ClubOverviewDto,
  ClubStatsDto,
  MeDto,
  RehearsalDto,
  SongDto,
  SongPart,
  SpaceAvailabilityDto,
  SpaceDto,
  SpaceMemberDto,
} from '../src/contracts/api';
import {
  DAY,
  HOUR,
  showNeeds,
  todayYmd,
  zonedToInstant,
  gearKey,
  zonedParts,
} from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import type { Prisma, Workspace } from '../src/generated/prisma/client';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { changeFreeTime, freeTimePath } from './helpers/free-time';
import { http, loginAs } from './helpers/http';
import { createTestApp } from './helpers/test-app';

const ago = (ms: number) => new Date(Date.now() - ms);
const ahead = (ms: number) => new Date(Date.now() + ms);
const sum = <K extends string>(bins: Record<K, number>[], key: K) =>
  bins.reduce((n, bin) => n + bin[key], 0);

/**
 * One club with three shows ahead and one that is over.
 *   Big night: Coordinator (runs it), An, Lan, and "invited" who never signed in
 *   Side show: Mai (runs it), An
 *   Empty show: President (runs it)
 */
describe('Overview and charts (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let club: Workspace;
  const memberId: Record<string, string> = {};
  const cookie: Record<string, string> = {};
  const show: Record<string, string> = {};

  const overviewOf = async (who: string) => {
    const res = await http(app, cookie[who]).get(
      `/api/workspaces/${club.id}/overview`,
    );
    return { status: res.status, body: res.body as ClubOverviewDto };
  };
  const statsOf = async (who: string, query = '') => {
    const res = await http(app, cookie[who]).get(
      `/api/workspaces/${club.id}/stats${query}`,
    );
    return { status: res.status, body: res.body as ClubStatsDto };
  };

  const part = (name: string, ...people: string[]): SongPart => ({
    id: randomUUID(),
    name,
    memberIds: people.map((p) => memberId[p]),
  });
  const addSong = async (
    spaceId: string,
    title: string,
    parts: SongPart[],
    more: Partial<Prisma.SpaceSongUncheckedCreateInput> = {},
  ) => {
    const { id } = await prisma.spaceSong.create({
      data: {
        spaceId,
        title,
        dedupeKey: title.toLowerCase(),
        tone: 'C',
        recordingUrl: 'https://youtu.be/x',
        parts: parts as unknown as Prisma.InputJsonValue,
        ...more,
      },
    });
    return id;
  };
  const setLineup = (spaceId: string, songIds: string[]) =>
    prisma.space.update({
      where: { id: spaceId },
      data: { lineup: [{ id: randomUUID(), name: 'Main set', songIds }] },
    });
  const addRehearsal = async (
    spaceId: string,
    startsAt: Date,
    songIds: string[] | 'everyone',
    replies: Record<string, string> = {},
  ) => {
    await prisma.rehearsal.create({
      data: {
        spaceId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 2 * HOUR),
        location: 'Hall',
        note: 'secret-rehearsal-note',
        fullCast: songIds === 'everyone',
        songIds: songIds === 'everyone' ? [] : songIds,
        replies: {
          create: Object.entries(replies).map(([who, reply]) => ({
            memberId: memberId[who],
            reply,
            note: 'secret-reply-note',
          })),
        },
      },
    });
  };
  const addRun = (createdAt: Date, more: object = {}) =>
    prisma.aiRun.create({
      data: {
        workspaceId: club.id,
        memberId: memberId.an,
        messageId: randomUUID(),
        model: 'test',
        promptVersion: 1,
        consentVersion: 1,
        requestIds: [],
        tools: [],
        proposals: [],
        outcome: 'complete',
        createdAt,
        ...more,
      },
    });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await resetDb(prisma);
    club = await createClub(prisma, 'Numbers');
    await prisma.workspace.update({
      where: { id: club.id },
      data: {
        inviteCode: 'secret-invite',
        inviteExpiresAt: ahead(DAY),
        aiAllowed: true,
      },
    });
    const people: [string, string, string[], number][] = [
      ['president', 'President', ['Vocals'], 300],
      ['coordinator', 'Coordinator', ['Keyboard'], 100],
      ['an', 'An', ['Vocals', 'Guitar'], 100],
      ['lan', 'Lan', [], 3],
      ['mai', 'Mai', ['Bass'], 100],
      ['zoe', 'Zoe', [], 100],
    ];
    for (const [key, name, capabilities, days] of people) {
      const { member } = await addPerson(prisma, club.id, {
        email: `${key}@numbers.test`,
        name,
        capabilities,
        role: key === 'president' ? 'admin' : 'member',
      });
      memberId[key] = member.id;
      await prisma.member.update({
        where: { id: member.id },
        data: { joinedAt: ago(days * DAY), calendarToken: `secret-cal-${key}` },
      });
      cookie[key] = await loginAs(app, `${key}@numbers.test`);
    }
    const invited = await prisma.member.create({
      data: {
        workspaceId: club.id,
        email: 'invited@numbers.test',
        capabilities: [],
      },
    });
    memberId.invited = invited.id;

    const elsewhere = await createClub(prisma, 'Another club');
    await addPerson(prisma, elsewhere.id, {
      email: 'stranger@numbers.test',
      role: 'admin',
    });
    cookie.stranger = await loginAs(app, 'stranger@numbers.test');

    const make = async (
      name: string,
      eventAt: Date,
      admin: string,
      ...members: string[]
    ) => {
      const space = await createShow(prisma, club.id, {
        name,
        eventAt,
        admins: [memberId[admin]],
        members: members.map((m) => memberId[m]),
      });
      show[name] = space.id;
      return space.id;
    };
    const big = await make(
      'Big night',
      ahead(20 * DAY),
      'coordinator',
      'an',
      'lan',
      'invited',
    );
    const side = await make('Side show', ahead(10 * DAY), 'mai', 'an');
    await make('Empty show', ahead(30 * DAY), 'president');
    const over = await make(
      'Show that is over',
      ago(3 * DAY),
      'president',
      'an',
      'zoe',
    );

    // Big night: one song is ready to go, one lacks a bass player, one has no parts and no key.
    const good = await addSong(big, 'Good', [
      part('Vocals', 'an', 'invited'),
      part('Acoustic guitar', 'an'),
    ]);
    const gap = await addSong(big, 'Gap', [
      part('Vocals', 'lan'),
      part('Bass'),
    ]);
    const bare = await addSong(big, 'Bare', [], { tone: null });
    await addSong(big, 'Only an idea', [part('Drums')], { tone: null });
    await setLineup(big, [good, gap, bare]);
    await prisma.songTake.createMany({
      data: [
        { songId: good, memberId: memberId.an, readiness: 'ready' },
        { songId: gap, memberId: memberId.lan, liked: true },
        // Was taken off the song.
        { songId: gap, memberId: memberId.an, readiness: 'learning' },
      ],
    });
    await addRehearsal(big, ahead(4 * DAY), [good], {
      an: 'yes',
      // Not called to this one.
      lan: 'no',
    });
    await addRehearsal(big, ahead(5 * DAY), 'everyone', { lan: 'late' });
    await addRehearsal(big, ahead(6 * DAY), [good]);
    await addRehearsal(big, ahead(7 * DAY), [good]);
    // Has begun, is not over.
    await addRehearsal(big, ago(HOUR), [good]);
    await addRehearsal(big, ago(5 * HOUR), [good, gap], {
      an: 'yes',
      lan: 'no',
    });

    // Asked, but not whether they can: Lan and the invited person. The bass of "Gap" is open.
    for (const [name, more, people] of [
      ['Acoustic guitar', {}, ['an', 'invited']],
      ['Micro', { isAdded: true, note: 'secret-gear-note' }, ['lan']],
      ['Piano', { isAdded: true, atVenue: '' }, []],
    ] as const)
      await prisma.gearItem.create({
        data: {
          spaceId: big,
          name,
          key: gearKey(name),
          ...more,
          bringers: {
            create: people.map((who) => ({
              memberId: memberId[who],
              ...(who === 'an' && {
                answer: 'yes',
                answerFor: zonedParts(ahead(20 * DAY), club.timezone).ymd,
              }),
            })),
          },
        },
      });

    const own = await addSong(side, 'Side song', [part('Bass', 'mai')]);
    await setLineup(side, [own]);
    await addRehearsal(side, ago(30 * HOUR), [own], { mai: 'yes' });
    const old = await addSong(over, 'Old song', [part('Drums')], {
      tone: null,
    });
    await setLineup(over, [old]);
    await addRehearsal(over, ago(10 * DAY), 'everyone', {
      an: 'late',
      zoe: 'yes',
    });
    // More than eight weeks ago.
    await addRehearsal(over, ago(100 * DAY), 'everyone', { an: 'no' });

    await prisma.availabilitySlot.createMany({
      data: [
        ['an', ahead(2 * DAY)],
        ['mai', ahead(3 * DAY)],
        // Over, and too far away.
        ['lan', ago(2 * DAY)],
        ['lan', ahead(15 * DAY)],
      ].map(([who, startsAt]) => ({
        memberId: memberId[who as string],
        startsAt: startsAt as Date,
        endsAt: new Date((startsAt as Date).getTime() + 3 * HOUR),
      })),
    });

    await addRun(ago(HOUR), {
      inputTokens: 900_000,
      outputTokens: 100_000,
      reportReason: 'wrong',
      reportText: 'secret-report',
    });
    await addRun(ago(29 * DAY), { reportReason: 'other', memberId: null });
    await addRun(ago(31 * DAY), { reportReason: 'other' });
    await addRun(ago(HOUR), { memberId: memberId.lan, outcome: 'busy' });
    await prisma.aiConversation.create({
      data: {
        memberId: memberId.an,
        model: 'test',
        promptVersion: 1,
        transcript: ['secret-chat'],
        messages: ['secret-chat'],
        people: {},
      },
    });
  });

  afterAll(() => app.close());

  describe('who gets them', () => {
    it.each(['an', 'lan', 'zoe'])(
      'not %s, who runs nothing',
      async (member) => {
        expect((await overviewOf(member)).status).toBe(403);
        expect((await statsOf(member)).status).toBe(403);
      },
    );

    it('not an admin of another club, who does not learn that this one exists', async () => {
      expect((await overviewOf('stranger')).status).toBe(404);
      expect((await statsOf('stranger')).status).toBe(404);
    });

    it('follows a promotion and a demotion at once', async () => {
      const setRole = (role: string) =>
        prisma.spaceMember.update({
          where: {
            spaceId_memberId: {
              spaceId: show['Side show'],
              memberId: memberId.an,
            },
          },
          data: { role },
        });
      await setRole('admin');
      expect((await overviewOf('an')).body.shows).toHaveLength(1);
      expect((await statsOf('an')).status).toBe(200);
      await setRole('member');
      expect((await overviewOf('an')).status).toBe(403);
      expect((await statsOf('an')).status).toBe(403);
    });
  });

  describe('overview for a club admin', () => {
    it('counts people, and names who is in no show and who said no parts', async () => {
      const { body } = await overviewOf('president');
      expect(body).toMatchObject({
        scope: 'club',
        joined: 6,
        invited: 1,
        // In the show that is over.
        inNoShow: [{ name: 'Zoe' }],
        noParts: [{ name: 'Lan' }, { name: 'Zoe' }],
        // The invited person is on a song, but no member yet.
        noSong: [
          { name: 'Coordinator' },
          { name: 'President' },
          { name: 'Zoe' },
        ],
        clashes: [],
        reportedAnswers: 2,
      });
    });

    it('sees rehearsals of two shows that need the same person at once', async () => {
      const [side, big] = (await overviewOf('president')).body.shows;
      const everyone = big.rehearsals[2];
      const second = await prisma.rehearsal.create({
        data: {
          spaceId: side.space.id,
          startsAt: new Date(Date.parse(everyone.startsAt) + HOUR),
          endsAt: new Date(Date.parse(everyone.startsAt) + 3 * HOUR),
          location: 'Room 2',
          fullCast: true,
          songIds: [],
        },
      });
      const { clashes } = (await overviewOf('president')).body;
      const partly = (await overviewOf('coordinator')).body;
      await prisma.rehearsal.delete({ where: { id: second.id } });
      expect(clashes).toEqual([
        {
          rehearsals: [
            {
              id: second.id,
              spaceId: side.space.id,
              startsAt: second.startsAt.toISOString(),
              called: 2,
            },
            {
              id: everyone.id,
              spaceId: big.space.id,
              startsAt: everyone.startsAt,
              called: 4,
            },
          ],
          people: [{ memberId: memberId.an, name: 'An' }],
        },
      ]);
      // Somebody who runs only one of the two learns nothing about the other here.
      expect(partly.clashes).toEqual([]);
    });

    it('lists the shows that are not over, soonest first, with what is open', async () => {
      const { body } = await overviewOf('president');
      expect(body.shows.map((s) => s.space.name)).toEqual([
        'Side show',
        'Big night',
        'Empty show',
      ]);
      const [side, big, empty] = body.shows;
      expect(big).toMatchObject({
        needPeople: 2,
        incomplete: 1,
        // The whole show rehearses in five days.
        notRehearsed: 0,
        // Nobody has asked the invited person on "Good" yet, and Lan on "Gap" has not said.
        readySongs: 0,
        silent: 2,
        noFreeTime: [{ name: 'invited' }, { name: 'Lan' }],
        gear: {
          bringBy: null,
          things: 4,
          here: 0,
          nobody: ['Bass'],
          silent: [{ name: 'invited' }, { name: 'Lan' }],
        },
      });
      expect(side).toMatchObject({
        needPeople: 0,
        incomplete: 0,
        notRehearsed: 1,
        noFreeTime: [],
        rehearsals: [],
        gear: { things: 1, nobody: ['Bass'], silent: [] },
      });
      expect(empty).toMatchObject({ needPeople: 0, noFreeTime: [] });
    });

    it('counts the songs without a rehearsal, which a whole-show rehearsal covers all at once', async () => {
      const whole = { spaceId: show['Big night'], fullCast: true };
      const open = async () =>
        (await overviewOf('president')).body.shows[1].notRehearsed;
      const [{ id, startsAt, endsAt }] = await prisma.rehearsal.findMany({
        where: { ...whole, startsAt: { gt: new Date() } },
      });
      const move = (days: number) =>
        prisma.rehearsal.update({
          where: { id },
          data: {
            startsAt: new Date(startsAt.getTime() - days * DAY),
            endsAt: new Date(endsAt.getTime() - days * DAY),
          },
        });
      expect(await open()).toBe(0);
      // One that is over covers nothing that is still to come.
      await move(7);
      expect(await open()).toBe(2);
      await move(0);
    });

    it('keeps a show until its day is over in club time', async () => {
      const midnight = zonedToInstant(
        todayYmd(club.timezone),
        '00:00',
        club.timezone,
      );
      const add = (name: string, eventAt: Date) =>
        createShow(prisma, club.id, { name, eventAt });
      const today = await add('Today', midnight);
      const yesterday = await add(
        'Yesterday',
        new Date(midnight.getTime() - 1),
      );
      const { body } = await overviewOf('president');
      await prisma.space.deleteMany({
        where: { id: { in: [today.id, yesterday.id] } },
      });
      const names = body.shows.map((s) => s.space.name);
      expect(names[0]).toBe('Today');
      expect(names).not.toContain('Yesterday');
    });

    it('gives the next three rehearsals with their answers', async () => {
      const { body } = await overviewOf('president');
      const { rehearsals } = body.shows[1];
      const names = (r: (typeof rehearsals)[number]) =>
        r.waitingFor.map((p) => p.name);
      expect(rehearsals).toHaveLength(3);
      const [running, next, everyone] = rehearsals;
      expect(running).toMatchObject({ called: 2, yes: 0 });
      expect(next).toMatchObject({ called: 2, yes: 1, late: 0, no: 0 });
      expect(names(next)).toEqual(['invited']);
      expect(everyone).toMatchObject({ called: 4, yes: 0, late: 1, no: 0 });
      expect(names(everyone)).toEqual(['An', 'Coordinator', 'invited']);
    });

    it('does not miss free time that an admin filled in for the person', async () => {
      const startsAt = ahead(DAY).toISOString();
      const endsAt = ahead(DAY + HOUR).toISOString();
      const marked = await changeFreeTime(
        http(app, cookie.president),
        freeTimePath({ id: memberId.lan, workspaceId: club.id }),
        { add: [{ startsAt, endsAt }] },
      );
      expect(marked.status).toBe(204);
      const { body } = await overviewOf('president');
      expect(body.shows[1].noFreeTime).toMatchObject([{ name: 'invited' }]);
      await prisma.freeTimeHelp.deleteMany();
      await prisma.availabilitySlot.deleteMany({
        where: { memberId: memberId.lan, startsAt },
      });
    });

    it("agrees with the summary and the to-do list on each show's own page", async () => {
      const api = http(app, cookie.president);
      const { body } = await overviewOf('president');
      const range = `from=${ahead(0).toISOString()}&to=${ahead(14 * DAY).toISOString()}`;
      for (const inOverview of body.shows) {
        const path = `/api/spaces/${inOverview.space.id}`;
        const get = async <T>(rest: string) =>
          (await api.get(path + rest)).body as T;
        const { lineup, ...summary } = await get<SpaceDto>('');
        expect(inOverview.space).toEqual(summary);

        const free = await get<SpaceAvailabilityDto>(`/availability?${range}`);
        const needs = showNeeds({
          lineup,
          songs: await get<SongDto[]>('/songs'),
          members: await get<SpaceMemberDto[]>('/members'),
          rehearsals: await get<RehearsalDto[]>('/rehearsals'),
          withFreeTime: new Set(
            free.members
              .filter((m) => m.slots.length > 0)
              .map((m) => m.memberId),
          ),
          now: Date.now(),
        });
        expect(inOverview).toMatchObject({
          needPeople: needs.needPeople.length,
          incomplete: needs.incomplete.length,
          notRehearsed: needs.notRehearsed.length,
        });
        expect(inOverview.noFreeTime.map((p) => p.memberId)).toEqual(
          needs.noFreeTime.map((p) => p.memberId),
        );
      }
    });
  });

  describe('charts for a club admin', () => {
    it('shows how ready the shows are, and leaves out one without people on songs', async () => {
      const { body } = await statsOf('president');
      expect(body).toMatchObject({ scope: 'club', range: 'weeks', members: 6 });
      expect(body.readiness).toMatchObject([
        { name: 'Side show', ready: 0, unsaid: 1 },
        { name: 'Big night', ready: 1, unsaid: 2 },
      ]);
    });

    it('counts free time, parts and songs per person', async () => {
      const { body } = await statsOf('president');
      expect(body.freeTime.marked).toBe(2);
      expect(body.freeTime.cells).toHaveLength(7 * 24);
      const full = { open: 0, openIn: null };
      expect(body.parts).toEqual([
        { name: 'Vocals', songs: 2, ...full, people: 2, chose: 2 },
        // Whoever sings lead can sing along.
        { name: 'Backing vocals', songs: 0, ...full, people: 2, chose: 0 },
        { name: 'Acoustic guitar', songs: 1, ...full, people: 1, chose: 0 },
        { name: 'Electric guitar', songs: 0, ...full, people: 1, chose: 0 },
        {
          name: 'Bass',
          songs: 2,
          open: 1,
          openIn: show['Big night'],
          people: 1,
          chose: 1,
        },
        { name: 'Keyboard', songs: 0, ...full, people: 1, chose: 1 },
      ]);
      expect(
        body.load.map(({ name, songs, shows }) => [name, songs, ...shows]),
      ).toEqual([
        ['An', 1, show['Big night']],
        ['invited', 1, show['Big night']],
        ['Lan', 1, show['Big night']],
        ['Mai', 1, show['Side show']],
      ]);
      // President, Coordinator, Zoe. The invited person is on a song, but no member yet.
      expect(body.withoutSong).toBe(3);
    });

    it('counts rehearsals that are over with the answers of who is called today', async () => {
      const { rehearsals } = (await statsOf('president')).body;
      expect(rehearsals).toHaveLength(8);
      // 5 hours ago: An yes, Lan no, invited silent. 30 hours ago: Mai yes. 10 days ago: An late, Zoe yes, President silent.
      expect({
        rehearsals: sum(rehearsals, 'rehearsals'),
        yes: sum(rehearsals, 'yes'),
        late: sum(rehearsals, 'late'),
        no: sum(rehearsals, 'no'),
        silent: sum(rehearsals, 'silent'),
      }).toEqual({
        rehearsals: 3,
        yes: 3,
        late: 1,
        no: 1,
        silent: 2,
      });
      const year = (await statsOf('president', '?range=months')).body;
      expect(year.rehearsals).toHaveLength(12);
      expect(sum(year.rehearsals, 'rehearsals')).toBe(4);
    });

    it('counts who joined when', async () => {
      const weeks = (await statsOf('president')).body.joined!;
      expect(weeks).toHaveLength(8);
      expect([weeks[0].total, weeks[7].total]).toEqual([5, 6]);
      expect(sum(weeks, 'joined')).toBe(1);
      const months = (await statsOf('president', '?range=months')).body.joined!;
      expect(sum(months, 'joined')).toBe(6);
      expect(months[11].total).toBe(6);
    });

    it('refuses a range that does not exist', async () => {
      expect((await statsOf('president', '?range=years')).status).toBe(422);
    });
  });

  describe('Lossify AI in the charts', () => {
    const setClub = (data: { aiEnabled?: boolean; aiAllowed?: boolean }) =>
      prisma.workspace.update({ where: { id: club.id }, data });

    it('is left out while the club does not use it', async () => {
      expect((await statsOf('president')).body.ai).toBeNull();
      await setClub({ aiEnabled: true, aiAllowed: false });
      expect((await statsOf('president')).body.ai).toBeNull();
    });

    it('counts messages and people, and the share of the month', async () => {
      await setClub({ aiEnabled: true, aiAllowed: true });
      const { ai } = (await statsOf('president')).body;
      expect(ai?.bins).toHaveLength(8);
      // Not the one that was never answered because the provider was busy.
      expect(sum(ai!.bins, 'messages')).toBe(3);
      expect(ai?.people).toBe(1);
      // 1 of 10 million tokens. In the first hour of a month the message still belongs to the month before.
      expect([0, 0.1]).toContain(ai?.monthShare);
    });

    it('shows only months whose records are still complete', async () => {
      const { ai, joined } = (await statsOf('president', '?range=months')).body;
      const oldest = Date.parse(`${ai!.bins[0].from}T00:00:00+07:00`);
      expect(oldest).toBeGreaterThanOrEqual(ago(180 * DAY).getTime() - HOUR);
      expect([5, 6]).toContain(ai!.bins.length);
      expect(ai!.bins.at(-1)?.from).toBe(joined!.at(-1)?.from);
    });
  });

  describe('for a coordinator who runs one of three shows', () => {
    it('covers that show and the people in it', async () => {
      const { body } = await overviewOf('coordinator');
      const all = (await overviewOf('president')).body;
      expect(body).toMatchObject({
        scope: 'shows',
        joined: 3,
        invited: 1,
        inNoShow: [],
        noParts: [{ name: 'Lan' }],
        noSong: [{ name: 'Coordinator' }],
        reportedAnswers: 0,
      });
      const { space, ...counts } = all.shows[1];
      expect(body.shows).toEqual([
        { ...counts, space: { ...space, myRole: 'admin' } },
      ]);
    });

    it('counts only that show in the charts, without joins and AI', async () => {
      const { body } = await statsOf('coordinator', '?range=months');
      expect(body).toMatchObject({
        scope: 'shows',
        members: 3,
        joined: null,
        ai: null,
        withoutSong: 1,
      });
      expect(body.readiness.map((r) => r.name)).toEqual(['Big night']);
      // Mai, who plays bass and marked time, is in another show.
      expect(body.freeTime.marked).toBe(1);
      expect(body.parts.find((p) => p.name === 'Bass')).toEqual({
        name: 'Bass',
        songs: 1,
        open: 1,
        openIn: show['Big night'],
        people: 0,
        chose: 0,
      });
      expect(body.load.map((p) => p.name)).toEqual(['An', 'invited', 'Lan']);
      expect(sum(body.rehearsals, 'rehearsals')).toBe(1);
      expect(sum(body.rehearsals, 'silent')).toBe(1);
    });

    it('holds nothing of the other shows', async () => {
      const text = JSON.stringify([
        (await overviewOf('coordinator')).body,
        (await statsOf('coordinator')).body,
        (await statsOf('coordinator', '?range=months')).body,
      ]);
      for (const name of ['Side show', 'Empty show', 'Show that is over']) {
        expect(text).not.toContain(name);
        expect(text).not.toContain(show[name]);
      }
      for (const who of ['mai', 'zoe', 'president'])
        expect(text).not.toContain(memberId[who]);
    });

    it('says in GET /me whether there is anything to see', async () => {
      const managesShows = async (who: string) => {
        const me = (await http(app, cookie[who]).get('/api/me')).body as MeDto;
        return me.memberships[0].managesShows;
      };
      expect(await managesShows('president')).toBe(true);
      expect(await managesShows('coordinator')).toBe(true);
      expect(await managesShows('an')).toBe(false);
    });
  });

  describe('for somebody who runs only a show that is over', () => {
    const runs = (role: string) =>
      prisma.spaceMember.update({
        where: {
          spaceId_memberId: {
            spaceId: show['Show that is over'],
            memberId: memberId.zoe,
          },
        },
        data: { role },
      });
    beforeAll(() => runs('admin'));
    afterAll(() => runs('member'));

    it('tells about the past, and nothing about who is free now', async () => {
      const { status, body } = await statsOf('zoe', '?range=months');
      expect(status).toBe(200);
      // An is in that show and has marked free time.
      expect(body).toMatchObject({
        scope: 'shows',
        members: 3,
        freeTime: { people: 0, marked: 0, best: null },
      });
      expect(sum(body.freeTime.cells, 'people')).toBe(0);
      expect(sum(body.rehearsals, 'rehearsals')).toBe(2);
      expect(sum(body.rehearsals, 'yes')).toBe(1);

      const { body: overview } = await overviewOf('zoe');
      expect(overview).toMatchObject({ scope: 'shows', joined: 3, shows: [] });
    });

    it('counts free time only of people in the shows ahead that they run', async () => {
      const side = {
        spaceId: show['Side show'],
        memberId: memberId.zoe,
        role: 'admin',
      };
      await prisma.spaceMember.create({ data: side });
      const { body } = await statsOf('zoe');
      // President is only in the show that is over: Mai, An and Zoe are not.
      expect(body.members).toBe(4);
      expect(body.freeTime).toMatchObject({ people: 3, marked: 2 });
      await prisma.spaceMember.deleteMany({ where: side });
    });
  });

  it('never holds an address, a note, a chat or a secret', async () => {
    for (const who of ['president', 'coordinator']) {
      const text = JSON.stringify([
        (await overviewOf(who)).body,
        (await statsOf(who)).body,
        (await statsOf(who, '?range=months')).body,
      ]);
      expect(text).not.toMatch(/numbers\.test|@|secret/);
    }
  });
});
