import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { LIMITS } from '../src/contracts/api';
import type {
  AnsweredRequestsDto,
  AskLinkDto,
  ClubHistoryDto,
  ClubOverviewDto,
  InviteDto,
  JoinPreviewDto,
  JoinRequestDto,
  MeDto,
  MembershipDto,
  ProblemDto,
  WorkspaceDto,
} from '../src/contracts/api';
import { DEFAULT_TIMEZONE, FORMER_MEMBER } from '../src/contracts/constants';
import {
  addDaysYmd,
  DAY,
  todayYmd,
  zonedToInstant,
} from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import { AccountCleanupService } from '../src/modules/identity/account-cleanup.service';
import { SessionsService } from '../src/modules/identity/sessions.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http } from './helpers/http';
import { createTestApp } from './helpers/test-app';

/** A club posts a link, people ask to join with it, and a club admin decides. */
describe('asking to join (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
  });
  beforeEach(() => resetDb(prisma));
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  /** Requests of one person, who gets an account when there is none. */
  async function as(name: string, email = `${name.toLowerCase()}@x.dev`) {
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name, lastLoginAt: new Date() },
    });
    const token = await app.get(SessionsService).create(prisma, user.id);
    const client = http(app, `lossify_sid=${token}`);
    const me = async () => (await client.get('/api/me')).body as MeDto;
    const look = async (code: string) =>
      (await client.get(`/api/join/${code}`)).body as JoinPreviewDto;
    const ask = async (code: string, said: object = {}) => {
      const res = await client.post(`/api/join/${code}/request`, said);
      expect(res.status).toBe(200);
      return (res.body as JoinPreviewDto).ask;
    };
    return Object.assign(client, { user, me, look, ask });
  }

  /** Mai is the admin of a club whose link is on. */
  async function setup(clubName = 'Club A', admin = 'Mai') {
    const { id } = await createClub(prisma, clubName);
    const { member } = await addPerson(prisma, id, {
      email: `${admin.toLowerCase()}@x.dev`,
      name: admin,
      role: 'admin',
    });
    const mai = await as(admin);
    const path = `/api/workspaces/${id}`;
    const { code } = (await mai.post(`${path}/ask-link`)).body as AskLinkDto;
    const waiting = async () =>
      (await mai.get(`${path}/join-requests`)).body as JoinRequestDto[];
    const answer = async (word: string, ...ids: string[]) => {
      const body = { ids, answer: word };
      const res = await mai.post(`${path}/join-requests/answer`, body);
      expect(res.status).toBe(200);
      return res.body as AnsweredRequestsDto;
    };
    /** Somebody new asks. */
    const newcomer = async (name: string, said: object = {}) => {
      const person = await as(name);
      const { id } = (await person.ask(code, said))!.request!;
      return Object.assign(person, { requestId: id });
    };
    return { id, path, code, mai, member, waiting, answer, newcomer };
  }

  const reasonOf = (res: { body: unknown }) => (res.body as ProblemDto).reason;
  const members = (workspaceId: string) =>
    prisma.member.count({ where: { workspaceId, userId: { not: null } } });
  /** Everything about requests happened `days` earlier. */
  const goBack = async (days: number) => {
    const ago = (at: Date) => new Date(at.getTime() - days * DAY);
    for (const {
      id,
      createdAt,
      declinedAt,
    } of await prisma.joinRequest.findMany())
      await prisma.joinRequest.update({
        where: { id },
        data: {
          createdAt: ago(createdAt),
          declinedAt: declinedAt && ago(declinedAt),
        },
      });
  };
  /** That time on the day `days` from now, where the clubs are. */
  const at = (days: number, hm = '00:00') =>
    zonedToInstant(
      addDaysYmd(todayYmd(DEFAULT_TIMEZONE), days),
      hm,
      DEFAULT_TIMEZONE,
    );
  const withdraw = (requestId: string) => `/api/me/join-requests/${requestId}`;
  const history = async (workspaceId: string) =>
    (
      await prisma.clubEvent.findMany({
        where: { workspaceId },
        orderBy: { id: 'asc' },
      })
    ).map(({ actorName, kind, subject, count, via }) =>
      [actorName, kind, subject, count, via].filter(Boolean).join(' '),
    );

  describe('a request', () => {
    it('makes nobody a member, and opens nothing of the club', async () => {
      const { id, path, code, newcomer } = await setup();
      await createShow(prisma, id, { name: 'Spring' });
      const nam = await newcomer('Nam');
      expect(await prisma.member.count()).toBe(1);
      expect(await nam.me()).toMatchObject({
        memberships: [],
        invitations: [],
        joinRequests: [
          { id: nam.requestId, workspaceId: id, workspaceName: 'Club A' },
        ],
        canStartClub: true,
      });
      for (const route of [
        path,
        `${path}/members`,
        `${path}/spaces`,
        `${path}/home`,
        `${path}/overview`,
        `${path}/history`,
        `${path}/join-requests`,
        `/api/events?workspaceId=${id}`,
      ])
        expect((await nam.get(route)).status).toBe(404);
      const self = { ids: [nam.requestId], answer: 'accept' };
      const answered = await nam.post(`${path}/join-requests/answer`, self);
      expect(answered.status).toBe(404);
      // The page of the link names the club and its parts, and nobody in it.
      expect(Object.keys(await nam.look(code)).sort()).toEqual([
        'alreadyMember',
        'ask',
        'expired',
        'invitedByName',
        'workspaceId',
        'workspaceName',
      ]);
      expect((await nam.look(code)).invitedByName).toBeNull();
    });

    it('needs the link for it, and that link lets no stranger in', async () => {
      const { id, path, code, mai } = await setup();
      const invite = (await mai.post(`${path}/invite-link`)).body as InviteDto;
      const nam = await as('Nam');
      const straightIn = await nam.post(`/api/join/${code}`);
      expect(straightIn.status).toBe(404);
      expect(reasonOf(straightIn)).toBe('invite/invalid');
      for (const other of [invite.code, 'nothing-like-it']) {
        const res = await nam.post(`/api/join/${other}/request`, {});
        expect(res.status).toBe(404);
        expect(reasonOf(res)).toBe('invite/invalid');
      }
      expect(await prisma.joinRequest.count()).toBe(0);
      expect(await members(id)).toBe(1);
      expect((await nam.look(invite.code)).ask).toBeNull();
    });

    it('shows a signed-out reader the club, and what they can do', async () => {
      const { id, code, newcomer } = await setup();
      await newcomer('Nam');
      expect((await http(app).get(`/api/join/${code}`)).body).toEqual({
        workspaceId: id,
        workspaceName: 'Club A',
        invitedByName: null,
        expired: false,
        alreadyMember: false,
        ask: { open: true, parts: [], request: null },
      } satisfies JoinPreviewDto);
    });

    it('is one for each club: a second one replaces what the first one said', async () => {
      const { id, code, waiting } = await setup();
      const nam = await as('Nam');
      const first = await nam.ask(code, {
        capabilities: ['Bass'],
        note: 'K66 Toán Tin',
      });
      const second = await nam.ask(code, { capabilities: ['Drums'] });
      expect(second?.request).toEqual(first?.request);
      expect(await waiting()).toEqual([
        expect.objectContaining({ capabilities: ['Drums'], note: null }),
      ]);
      // Two taps at the same moment as well.
      const hoa = await as('Hoa');
      const [one, two] = await Promise.all([hoa.ask(code), hoa.ask(code)]);
      expect(one?.request).toEqual(two?.request);
      expect(await prisma.joinRequest.count()).toBe(2);
      expect(await members(id)).toBe(1);
    });

    it('keeps only parts that the club has, in its spelling, and a clean line', async () => {
      const { newcomer, waiting } = await setup();
      await newcomer('Nam', {
        capabilities: ['bass', 'Kazoo', ' VOCALS '],
        note: '  Lớp\u202E K66\n ',
      });
      const [{ capabilities, note }] = await waiting();
      expect([...capabilities].sort()).toEqual(['Bass', 'Vocals']);
      expect(note).toBe('Lớp K66');
      const nam = await as('Nam');
      const { code } = await setup('Club B', 'Tam');
      for (const said of [
        { note: 'x'.repeat(LIMITS.replyNoteMax + 1) },
        { capabilities: ['Bass', 'bass'] },
      ]) {
        const res = await nam.post(`/api/join/${code}/request`, said);
        expect(res.status).toBe(422);
      }
    });

    it('is not needed by a member or somebody the club has invited', async () => {
      const { id, path, code, mai } = await setup();
      const added = await mai.post(`${path}/members`, {
        emails: ['nam@x.dev'],
      });
      const [{ id: placeId }] = (added.body as { added: { id: string }[] })
        .added;
      await prisma.member.update({
        where: { id: placeId },
        data: { role: 'admin' },
      });
      const nam = await as('Nam');
      expect(await nam.look(code)).toMatchObject({
        alreadyMember: false,
        ask: null,
      });
      expect(await nam.ask(code)).toBeNull();
      expect(await prisma.joinRequest.count()).toBe(0);

      // The place that waits for them, whatever link they open.
      const joined = await nam.post(`/api/join/${code}`);
      expect(joined.status).toBe(201);
      expect(joined.body as MembershipDto).toMatchObject({
        memberId: placeId,
        role: 'admin',
      });
      expect((await nam.post(`/api/join/${code}`)).status).toBe(200);
      expect(await nam.look(code)).toMatchObject({
        alreadyMember: true,
        ask: null,
      });
      expect(await nam.ask(code)).toBeNull();
      expect(await history(id)).toEqual([
        'Mai ask-link-on',
        'Mai members-added 1',
        'Nam member-joined email',
      ]);
    });

    it('goes when the person joins through the invite link or an invitation', async () => {
      const { path, mai, newcomer, answer, waiting } = await setup();
      const nam = await newcomer('Nam', { capabilities: ['Bass'] });
      const hoa = await newcomer('Hoa');
      const lan = await newcomer('Lan');
      await answer('decline', lan.requestId);
      const invite = (await mai.post(`${path}/invite-link`)).body as InviteDto;
      expect((await nam.post(`/api/join/${invite.code}`)).status).toBe(201);
      expect((await lan.post(`/api/join/${invite.code}`)).status).toBe(201);
      await mai.post(`${path}/members`, { emails: ['hoa@x.dev'] });
      const [invitation] = (await hoa.me()).invitations;
      await hoa.post(`/api/me/invitations/${invitation.id}/accept`);

      expect(await prisma.joinRequest.count()).toBe(0);
      expect(await waiting()).toEqual([]);
      for (const person of [nam, hoa, lan])
        expect(await person.me()).toMatchObject({
          joinRequests: [],
          memberships: [{ workspaceName: 'Club A' }],
        });
      // Nobody has said yes to what they asked, so nothing of it comes along.
      const rows = await prisma.member.findMany({
        where: { user: { name: { in: ['Nam', 'Hoa', 'Lan'] } } },
      });
      for (const { askedAt, capabilities } of rows)
        expect({ askedAt, capabilities }).toEqual({
          askedAt: null,
          capabilities: [],
        });
    });

    it('is taken back by the person alone, and only while it waits', async () => {
      const { answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam');
      const hoa = await newcomer('Hoa');
      const lan = await newcomer('Lan');
      await answer('decline', lan.requestId);
      // The same answer every time: nobody learns what there is.
      for (const [person, requestId] of [
        [hoa, nam.requestId],
        [lan, lan.requestId],
        [lan, '01890a5d-ac96-774b-bcce-b302099a8057'],
      ] as const)
        expect((await person.delete(withdraw(requestId))).status).toBe(204);
      expect(await prisma.joinRequest.count()).toBe(3);

      expect((await nam.delete(withdraw(nam.requestId))).status).toBe(204);
      expect((await nam.delete(withdraw(nam.requestId))).status).toBe(204);
      expect((await waiting()).map((r) => r.name)).toEqual(['Hoa']);
      expect((await nam.me()).joinRequests).toEqual([]);
    });
  });

  describe('yes', () => {
    it('to one or many makes them ordinary members with their parts, and remembers when they asked', async () => {
      const { id, path, mai, answer, newcomer, waiting } = await setup();
      const said = { capabilities: ['Bass'], note: 'K66' };
      const people = [
        await newcomer('Nam', said),
        await newcomer('Hoa'),
        await newcomer('Lan'),
      ];
      const askedAt = (await prisma.joinRequest.findMany()).map(
        (r) => r.createdAt,
      );
      const published = jest.spyOn(hub, 'publish');
      const { ids, memberIds } = await answer(
        'accept',
        ...people.map((p) => p.requestId).toReversed(),
      );
      // In the order of the list, whatever order was sent.
      expect(ids).toEqual(people.map((p) => p.requestId));
      const joined = await prisma.member.findMany({
        where: { id: { in: memberIds } },
        orderBy: { id: 'asc' },
      });
      expect(joined.map((m) => m.id)).toEqual(memberIds);
      expect(joined.map((m) => m.askedAt)).toEqual(askedAt);
      expect(joined[0]).toMatchObject({
        userId: people[0].user.id,
        role: 'member',
        capabilities: ['Bass'],
        partsById: null,
        partsByName: null,
      });
      expect(joined[0].joinedAt).toBeInstanceOf(Date);
      expect(await waiting()).toEqual([]);
      expect(await prisma.joinRequest.count()).toBe(0);
      expect((await people[0].get(path)).status).toBe(200);
      expect((await people[0].me()).memberships).toHaveLength(1);
      expect(await history(id)).toEqual([
        'Mai ask-link-on',
        'Nam member-joined Mai request',
        'Hoa member-joined Mai request',
        'Lan member-joined Mai request',
      ]);
      // One message each for the lists that are different now.
      expect(
        published.mock.calls.map(([e]) => [e.entity, e.action, e.ids]),
      ).toEqual([
        ['members', 'created', memberIds],
        ['join-requests', 'changed', undefined],
      ]);
      // What somebody wrote about themselves was for this answer only.
      const list = (await mai.get(`${path}/members`)).text;
      expect(list).not.toContain('K66');
    });

    it('concerns only who still waits in this club', async () => {
      const here = await setup();
      const there = await setup('Club B', 'Tam');
      const nam = await here.newcomer('Nam');
      const hoa = await here.newcomer('Hoa');
      const lan = await here.newcomer('Lan');
      const stranger = await there.newcomer('Vy');
      await hoa.delete(withdraw(hoa.requestId));
      await here.answer('decline', lan.requestId);
      const everybody = [nam, hoa, lan, stranger].map((p) => p.requestId);
      for (const word of ['accept', 'accept', 'decline', 'wait']) {
        const { ids, memberIds } = await here.answer(word, ...everybody);
        const isFirst = word === 'accept' && memberIds.length > 0;
        expect(ids).toEqual(
          isFirst ? [nam.requestId] : word === 'wait' ? [lan.requestId] : [],
        );
      }
      expect(await members(here.id)).toBe(2);
      expect(await members(there.id)).toBe(1);
      expect((await there.waiting()).map((r) => r.name)).toEqual(['Vy']);
    });

    it('from two admins at once, or while the person withdraws, is one answer', async () => {
      const { id, path, answer, newcomer } = await setup();
      await addPerson(prisma, id, {
        email: 'tam@x.dev',
        name: 'Tam',
        role: 'admin',
      });
      const tam = await as('Tam');
      const nam = await newcomer('Nam');
      const accept = { ids: [nam.requestId], answer: 'accept' };
      const [first, second] = await Promise.all([
        answer('accept', nam.requestId),
        tam
          .post(`${path}/join-requests/answer`, accept)
          .then((res) => res.body as AnsweredRequestsDto),
      ]);
      expect([...first.memberIds, ...second.memberIds]).toHaveLength(1);
      expect(await members(id)).toBe(3);
      expect(
        (await history(id)).filter((line) => line.startsWith('Nam')),
      ).toHaveLength(1);

      const hoa = await newcomer('Hoa');
      const [yes, no] = await Promise.all([
        answer('accept', hoa.requestId),
        hoa.delete(withdraw(hoa.requestId)),
      ]);
      expect(no.status).toBe(204);
      expect(await members(id)).toBe(3 + yes.memberIds.length);
      expect(await prisma.joinRequest.count()).toBe(0);
      // Taking it back afterwards changes nothing any more.
      await nam.delete(withdraw(nam.requestId));
      expect((await nam.me()).memberships).toHaveLength(1);
    });

    it('takes the place that somebody kept for them meanwhile, with its shows', async () => {
      const { id, path, mai, answer, newcomer } = await setup();
      const nam = await newcomer('Nam', { capabilities: ['Bass'] });
      const hoa = await newcomer('Hoa');
      const added = await mai.post(`${path}/members`, {
        emails: ['nam@x.dev', 'hoa@x.dev'],
      });
      const places = (added.body as { added: { id: string }[] }).added.map(
        (m) => m.id,
      );
      await prisma.member.updateMany({
        where: { id: { in: places } },
        data: { capabilities: ['Drums'], partsByName: 'Mai' },
      });
      const show = await createShow(prisma, id, { members: places });
      const over = await createShow(prisma, id, { members: places });
      await mai.delete(`/api/spaces/${over.id}`);
      const published = jest.spyOn(hub, 'publish');
      const { memberIds } = await answer(
        'accept',
        nam.requestId,
        hoa.requestId,
      );
      expect([...memberIds].sort()).toEqual([...places].sort());
      expect(await members(id)).toBe(3);
      const partsOf = async (name: string) =>
        prisma.member.findFirstOrThrow({
          where: { user: { name } },
          select: { capabilities: true, partsByName: true, spaces: true },
        });
      // What they chose themselves counts more than what somebody chose for them.
      expect(await partsOf('Nam')).toMatchObject({
        capabilities: ['Bass'],
        partsByName: null,
        spaces: [{ spaceId: show.id }],
      });
      expect(await partsOf('Hoa')).toMatchObject({
        capabilities: ['Drums'],
        partsByName: 'Mai',
      });
      expect(
        published.mock.calls.map(([e]) => [e.entity, e.action, e.spaceId]),
      ).toEqual([
        ['members', 'created', undefined],
        ['space-members', 'updated', show.id],
        ['join-requests', 'changed', undefined],
      ]);
    });

    it('takes in nobody when there is no room for all of them', async () => {
      const { id, path, mai, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam');
      const hoa = await newcomer('Hoa');
      const taken = await members(id);
      await prisma.member.createMany({
        data: Array.from(
          { length: LIMITS.membersPerClub - taken - 1 },
          (_, i) => ({
            workspaceId: id,
            email: `seat${i}@x.dev`,
            capabilities: [],
          }),
        ),
      });
      const ids = [nam.requestId, hoa.requestId];
      const both = { ids, answer: 'accept' };
      const refused = await mai.post(`${path}/join-requests/answer`, both);
      expect(refused.status).toBe(409);
      expect(refused.body as ProblemDto).toMatchObject({
        reason: 'club/max-people',
        values: { max: LIMITS.membersPerClub },
      });
      expect(await waiting()).toHaveLength(2);
      expect(await members(id)).toBe(taken);
      // Two answers for the last free place: one of them gets it.
      const statuses = await Promise.all(
        ids.map(async (one) => {
          const body = { ids: [one], answer: 'accept' };
          return (await mai.post(`${path}/join-requests/answer`, body)).status;
        }),
      );
      expect(statuses.sort()).toEqual([200, 409]);
      expect(await members(id)).toBe(taken + 1);
      expect(await waiting()).toHaveLength(1);
    });
  });

  describe('no', () => {
    it('tells the person from when they can ask again, and can be taken back', async () => {
      const { code, answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam', { note: 'K66' });
      await answer('decline', nam.requestId);
      expect(await waiting()).toEqual([]);
      const { request } = (await nam.look(code)).ask!;
      expect(request?.askAgainAt).toBe(at(14).toISOString());
      expect((await nam.me()).joinRequests).toEqual([]);

      expect((await answer('wait', nam.requestId)).ids).toEqual([
        nam.requestId,
      ]);
      expect(await waiting()).toEqual([
        expect.objectContaining({ id: nam.requestId, note: 'K66' }),
      ]);
      expect((await nam.look(code)).ask?.request?.askAgainAt).toBeNull();
      expect((await nam.me()).joinRequests).toHaveLength(1);
    });

    it('holds for 14 days, and then they are somebody new', async () => {
      const { code, answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam', { note: 'first' });
      await answer('decline', nam.requestId);
      const refused = await nam.ask(code, { note: 'second' });
      expect(refused?.request?.askAgainAt).not.toBeNull();
      expect(await waiting()).toEqual([]);
      const [row] = await prisma.joinRequest.findMany();
      expect(row).toMatchObject({ id: nam.requestId, note: 'first' });

      await goBack(LIMITS.declinedRequestDays);
      // Also before the clean-up of the day.
      expect((await nam.look(code)).ask?.request).toBeNull();
      const asked = await nam.ask(code, { note: 'second' });
      expect(asked?.request).toMatchObject({ askAgainAt: null });
      expect(asked?.request?.id).not.toBe(nam.requestId);
      // What an admin still has open about the old one does not reach the new one.
      expect((await answer('decline', nam.requestId)).ids).toEqual([]);
      expect(await waiting()).toEqual([
        expect.objectContaining({ note: 'second', mark: null }),
      ]);
    });
  });

  it('takes them back from the first minute of the day that the page names', async () => {
    const { code, answer, newcomer } = await setup();
    const nam = await newcomer('Nam');
    await answer('decline', nam.requestId);
    const declined = (declinedAt: Date) =>
      prisma.joinRequest.updateMany({
        data: { createdAt: declinedAt, declinedAt },
      });
    // Its last minute was not yet 14 times 24 hours ago, but the page says "from Friday".
    await declined(at(-14, '23:59'));
    expect((await nam.look(code)).ask?.request).toBeNull();
    await declined(at(-13));
    const refused = await nam.ask(code);
    expect(refused?.request?.askAgainAt).toBe(at(1).toISOString());
    await declined(at(-14, '23:59'));
    expect((await nam.ask(code))?.request?.askAgainAt).toBeNull();
  });

  describe('somebody whom an admin removes', () => {
    it('loses the invite link, and cannot ask for 14 days; then the admin sees who it is', async () => {
      const { path, code, mai, answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam', { capabilities: ['Bass'] });
      const {
        memberIds: [memberId],
      } = await answer('accept', nam.requestId);
      await mai.post(`${path}/invite-link`);
      const removed = await mai.delete(`${path}/members/${memberId}`);
      expect(removed.status).toBe(204);

      const club = (await mai.get(path)).body as WorkspaceDto;
      expect(club).toMatchObject({ invite: null, ask: { code, open: true } });
      expect(await prisma.joinRequest.findMany()).toEqual([
        expect.objectContaining({
          userId: nam.user.id,
          capabilities: [],
          note: null,
        }),
      ]);
      const asked = await nam.ask(code);
      expect(asked?.request?.askAgainAt).toBe(at(14).toISOString());
      expect(await waiting()).toEqual([]);

      await goBack(LIMITS.declinedRequestDays);
      await nam.ask(code);
      // Another member has the name as well: that somebody was removed is said first.
      await addPerson(prisma, club.id, { email: 'other@x.dev', name: 'Nam' });
      expect((await waiting()).map((r) => r.mark)).toEqual(['removed']);
    });

    it('is somebody new once their account is deleted: no mark is left', async () => {
      const { path, code, mai, answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam');
      const {
        memberIds: [memberId],
      } = await answer('accept', nam.requestId);
      await mai.delete(`${path}/members/${memberId}`);
      await goBack(31);
      await prisma.user.update({
        where: { id: nam.user.id },
        data: { lastLoginAt: new Date(Date.now() - 31 * DAY) },
      });
      await app.get(AccountCleanupService).purge();
      expect(await prisma.user.count({ where: { id: nam.user.id } })).toBe(0);
      await (await as('Nam')).ask(code);
      expect((await waiting()).map((r) => r.mark)).toEqual([null]);
    });

    it('is still welcome when an admin invites them again', async () => {
      const { path, mai, answer, newcomer } = await setup();
      const nam = await newcomer('Nam');
      const {
        memberIds: [memberId],
      } = await answer('accept', nam.requestId);
      await mai.delete(`${path}/members/${memberId}`);
      await mai.post(`${path}/members`, { emails: ['nam@x.dev'] });
      const [invitation] = (await nam.me()).invitations;
      const yes = await nam.post(`/api/me/invitations/${invitation.id}/accept`);
      expect(yes.status).toBe(200);
      expect(await prisma.joinRequest.count()).toBe(0);
    });

    it('is not somebody who leaves, nor an address that never joined', async () => {
      const { path, code, mai, answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam');
      const {
        memberIds: [memberId],
      } = await answer('accept', nam.requestId);
      await nam.delete(`${path}/members/${memberId}`);
      expect(await prisma.joinRequest.count()).toBe(0);
      const added = await mai.post(`${path}/members`, {
        emails: ['hoa@x.dev'],
      });
      const [place] = (added.body as { added: { id: string }[] }).added;
      const hoa = await as('Hoa');
      await mai.delete(`${path}/members/${place.id}`);
      for (const person of [nam, hoa])
        expect((await person.ask(code))?.request?.askAgainAt).toBeNull();
      expect((await waiting()).map((r) => r.mark)).toEqual([null, null]);
    });
  });

  it('marks who has the name of somebody else, however it is written', async () => {
    const { id, code, waiting } = await setup();
    await addPerson(prisma, id, { email: 'huy@x.dev', name: 'Quang Huy' });
    for (const [name, email] of [
      ['quảng  huy', 'one@x.dev'],
      ['Hải Đăng', 'two@x.dev'],
      ['Mai Anh', 'three@x.dev'],
      ['MAI-ANH', 'four@x.dev'],
    ])
      await (await as(name, email)).ask(code);
    expect((await waiting()).map((r) => [r.email, r.mark])).toEqual([
      ['one@x.dev', 'same-name'],
      ['two@x.dev', null],
      ['three@x.dev', 'same-name'],
      ['four@x.dev', 'same-name'],
    ]);
  });

  describe('the link', () => {
    it('that is off takes nobody new, and who waits still sees it; on again it is the same', async () => {
      const { path, code, mai, answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam', { note: 'first' });
      expect((await mai.delete(`${path}/ask-link`)).status).toBe(204);
      expect(((await mai.get(path)).body as WorkspaceDto).ask).toEqual({
        code,
        open: false,
      });
      const hoa = await as('Hoa');
      expect(await hoa.ask(code)).toMatchObject({ open: false, request: null });
      // Not even another line for somebody who has asked.
      expect(await nam.ask(code, { note: 'second' })).toMatchObject({
        open: false,
        request: { id: nam.requestId, askAgainAt: null },
      });
      expect(await waiting()).toEqual([
        expect.objectContaining({ name: 'Nam', note: 'first' }),
      ]);

      const on = await mai.post(`${path}/ask-link`);
      expect(on.body).toEqual({ code, open: true });
      expect((await hoa.ask(code))?.request).not.toBeNull();
      expect((await answer('accept', nam.requestId)).memberIds).toHaveLength(1);
    });

    it('that is replaced is unknown at once, and who waits stays on the list', async () => {
      const { path, code, mai, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam');
      const { code: next } = (await mai.post(`${path}/ask-link/renew`))
        .body as AskLinkDto;
      expect(next).toMatch(/^[\w-]{22}$/);
      expect(next).not.toBe(code);
      expect((await nam.get(`/api/join/${code}`)).status).toBe(404);
      expect((await nam.post(`/api/join/${code}/request`, {})).status).toBe(
        404,
      );
      expect((await nam.look(next)).ask?.request?.id).toBe(nam.requestId);
      expect(await waiting()).toHaveLength(1);
      // From off it is on afterwards.
      await mai.delete(`${path}/ask-link`);
      const renewed = await mai.post(`${path}/ask-link/renew`);
      expect(renewed.body).toMatchObject({ open: true });
    });

    it('turned on by two admins at once is one link', async () => {
      const { id, path, mai } = await setup();
      await prisma.workspace.update({
        where: { id },
        data: { askCode: null, askOpen: false },
      });
      const answers = await Promise.all(
        [1, 2].map(() => mai.post(`${path}/ask-link`)),
      );
      const codes = answers.map((res) => (res.body as AskLinkDto).code);
      expect(new Set(codes).size).toBe(1);
      const { askCode } = await prisma.workspace.findUniqueOrThrow({
        where: { id },
      });
      expect(codes[0]).toBe(askCode);
    });

    it('and the people who ask are for club admins alone, whatever show admins may do', async () => {
      const { id, path, code, mai, newcomer } = await setup();
      const { member } = await addPerson(prisma, id, {
        email: 'tam@x.dev',
        name: 'Tam',
      });
      await createShow(prisma, id, { admins: [member.id] });
      await mai.patch(path, { showAdminsInvite: true });
      await mai.post(`${path}/invite-link`);
      await newcomer('Nam');
      const tam = await as('Tam');
      const club = (await tam.get(path)).body as WorkspaceDto;
      expect(club.invite).not.toBeNull();
      expect(club.ask).toBeNull();
      const overview = await tam.get(`${path}/overview`);
      expect((overview.body as ClubOverviewDto).requests).toBe(0);
      for (const text of [
        (await tam.get(path)).text,
        (await tam.get(`${path}/members`)).text,
        overview.text,
      ])
        expect(text).not.toMatch(new RegExp(`${code}|"Nam"|nam@`));
      expect((await tam.get(`${path}/join-requests`)).status).toBe(403);
      const all = (await mai.get(`${path}/overview`)).body as ClubOverviewDto;
      expect(all.requests).toBe(1);
    });

    it('is in the security log when it changes, by ids and without the code', async () => {
      const { id, path, mai } = await setup();
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      await mai.post(`${path}/ask-link`); // on already
      const { code } = (await mai.post(`${path}/ask-link/renew`))
        .body as AskLinkDto;
      await mai.delete(`${path}/ask-link`);
      await mai.delete(`${path}/ask-link`); // off already
      const line = {
        event: 'invite-changed',
        userId: mai.user.id,
        targetId: id,
        traceId: expect.any(String) as string,
      };
      expect(log.mock.calls).toEqual([[line], [line]]);
      expect(JSON.stringify(log.mock.calls)).not.toContain(code);
    });
  });

  describe('limits', () => {
    it('one person has five open requests, and an answered one makes room', async () => {
      const nam = await as('Nam');
      const clubs = [];
      for (let i = 0; i < LIMITS.joinRequestsPerPerson + 1; i++)
        clubs.push(await setup(`Club ${i}`, `Admin${i}`));
      const last = clubs.pop()!;
      for (const { code } of clubs) await nam.ask(code);
      const refused = await nam.post(`/api/join/${last.code}/request`, {});
      expect(refused.status).toBe(409);
      expect(refused.body as ProblemDto).toMatchObject({
        reason: 'request/max-open',
        values: { max: LIMITS.joinRequestsPerPerson },
      });
      // Changing one that waits is not another one.
      const said = { capabilities: ['Bass'] };
      expect((await nam.ask(clubs[0].code, said))?.request).not.toBeNull();
      const [{ id }] = await clubs[0].waiting();
      await clubs[0].answer('decline', id);
      expect((await nam.ask(last.code))?.request).not.toBeNull();
    });

    it('a club has 200 of them', async () => {
      const { id, code, answer, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam');
      await prisma.user.createMany({
        data: Array.from({ length: LIMITS.joinRequestsWaiting }, (_, i) => ({
          id: `asker-${i}`,
          email: `asker${i}@x.dev`,
          name: `Asker ${i}`,
        })),
      });
      await prisma.joinRequest.createMany({
        data: Array.from(
          { length: LIMITS.joinRequestsWaiting - 1 },
          (_, i) => ({
            workspaceId: id,
            userId: `asker-${i}`,
            capabilities: [],
          }),
        ),
      });
      const hoa = await as('Hoa');
      const refused = await hoa.post(`/api/join/${code}/request`, {});
      expect(refused.status).toBe(409);
      expect(reasonOf(refused)).toBe('request/club-busy');
      await answer('decline', nam.requestId);
      const { request } = (await hoa.ask(code))!;
      // Taking the "no" back is always possible, and then all of them can still be answered at once.
      await answer('wait', nam.requestId);
      const everybody = await waiting();
      expect(everybody).toHaveLength(LIMITS.joinRequestsWaiting + 1);
      const { memberIds } = await answer(
        'accept',
        ...everybody.map((r) => r.id),
      );
      expect(memberIds).toHaveLength(everybody.length);
      expect(everybody.map((r) => r.id)).toContain(request!.id);
    });

    it('nobody asks more than ten times an hour', async () => {
      const { code } = await setup();
      const nam = await as('Nam');
      for (let i = 0; i < 10; i++) await nam.ask(code);
      const refused = await nam.post(`/api/join/${code}/request`, {});
      expect(refused.status).toBe(429);
      expect(refused.headers['retry-after']).toBeDefined();
      expect((await (await as('Hoa')).ask(code))?.request).not.toBeNull();
    });
  });

  describe('what is kept', () => {
    it('is 30 days without an answer and 14 after a no, and their accounts as long', async () => {
      const { code, answer, newcomer } = await setup();
      const nam = await newcomer('Nam');
      const hoa = await newcomer('Hoa');
      await answer('decline', hoa.requestId);
      const old = new Date(Date.now() - 40 * DAY);
      for (const { user } of [nam, hoa])
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: old },
        });
      const cleanUp = app.get(AccountCleanupService);
      const left = async (days: number) => {
        await cleanUp.purge(Date.now() + days * DAY);
        const people = await prisma.user.findMany({
          where: { name: { in: ['Nam', 'Hoa'] } },
          orderBy: { id: 'asc' },
          include: { joinRequests: true },
        });
        return people.map((p) => [p.name, p.joinRequests.length]);
      };
      const all = [
        ['Nam', 1],
        ['Hoa', 1],
      ];
      expect(await left(0)).toEqual(all);
      expect(await left(13)).toEqual(all);
      expect(await left(14)).toEqual([['Nam', 1]]);
      expect(await left(29)).toEqual([['Nam', 1]]);
      expect(await left(30)).toEqual([]);
      expect((await http(app).get(`/api/join/${code}`)).status).toBe(200);
    });

    it('goes with the club, and with the account', async () => {
      const { id, path, mai, newcomer, waiting } = await setup();
      const nam = await newcomer('Nam');
      const hoa = await newcomer('Hoa');
      await prisma.user.delete({ where: { id: hoa.user.id } });
      expect((await waiting()).map((r) => r.name)).toEqual(['Nam']);
      expect((await mai.delete(path)).status).toBe(204);
      expect(
        await prisma.joinRequest.count({ where: { workspaceId: id } }),
      ).toBe(0);
      expect((await nam.me()).joinRequests).toEqual([]);
    });
  });

  describe('the history', () => {
    it('says who came in and who let them, how many were declined, and what became of the link', async () => {
      const { id, path, mai, answer, newcomer } = await setup();
      const people = [];
      for (const name of ['Nam', 'Hoa', 'Lan', 'Vy'])
        people.push(await newcomer(name, { note: 'secret-line' }));
      const [nam, hoa, lan, vy] = people.map((p) => p.requestId);
      await answer('accept', nam);
      await answer('decline', hoa);
      // A moment later: one line with the number of them.
      await answer('decline', lan, vy);
      await answer('wait', vy);
      await mai.post(`${path}/ask-link`); // on already
      const { code } = (await mai.post(`${path}/ask-link/renew`))
        .body as AskLinkDto;
      await mai.delete(`${path}/ask-link`);
      await mai.delete(`${path}/ask-link`);
      expect(await history(id)).toEqual([
        'Mai ask-link-on',
        'Nam member-joined Mai request',
        'Mai requests-declined 2',
        'Mai ask-link-reset',
        'Mai ask-link-off',
      ]);
      const page = await mai.get(`${path}/history?group=people`);
      expect((page.body as ClubHistoryDto).events).toEqual([
        expect.objectContaining({ kind: 'requests-declined', count: 2 }),
        expect.objectContaining({
          kind: 'member-joined',
          actorName: 'Nam',
          actorIsYou: false,
          subject: 'Mai',
          via: 'request',
        }),
      ]);
      expect(JSON.stringify(await prisma.clubEvent.findMany())).not.toMatch(
        new RegExp(`@|secret-line|${code}`),
      );
    });

    it('says nothing about a no that was taken back', async () => {
      const { id, path, mai, answer, newcomer } = await setup();
      await addPerson(prisma, id, {
        email: 'tam@x.dev',
        name: 'Tam',
        role: 'admin',
      });
      const tam = await as('Tam');
      const [nam, hoa, lan] = [
        await newcomer('Nam'),
        await newcomer('Hoa'),
        await newcomer('Lan'),
      ].map((p) => p.requestId);
      const lines = async () =>
        (await history(id)).filter((line) => line.includes('declined'));

      await answer('decline', nam);
      await answer('wait', nam);
      expect(await lines()).toEqual([]);

      // Said a day ago, so that it is another line than the next one.
      await answer('decline', nam);
      const yesterday = new Date(Date.now() - DAY);
      await prisma.clubEvent.updateMany({
        where: { kind: 'requests-declined' },
        data: { createdAt: yesterday },
      });
      await tam.post(`${path}/join-requests/answer`, {
        ids: [lan],
        answer: 'decline',
      });
      await answer('decline', hoa);
      await answer('wait', hoa);
      expect(await lines()).toEqual([
        'Mai requests-declined 1',
        'Tam requests-declined 1',
      ]);
      const page = await mai.get(`${path}/history?group=people`);
      expect((page.body as ClubHistoryDto).events).toHaveLength(2);
    });

    it('never keeps an admin from saying no or turning the link off', async () => {
      const { id, path, mai, answer, newcomer } = await setup();
      const nam = await newcomer('Nam');
      await prisma.clubEvent.createMany({
        data: Array.from({ length: 300 }, () => ({
          workspaceId: id,
          kind: 'show-created',
          actorId: mai.user.id,
          actorName: 'Mai',
        })),
      });
      expect((await mai.patch(path, { name: 'New' })).status).toBe(409);
      expect((await answer('decline', nam.requestId)).ids).toHaveLength(1);
      expect((await mai.post(`${path}/ask-link/renew`)).status).toBe(200);
      expect((await mai.delete(`${path}/ask-link`)).status).toBe(204);
      expect((await mai.post(`${path}/ask-link`)).status).toBe(200);
      // Nor from saying yes: the line belongs to the newcomer.
      await answer('wait', nam.requestId);
      expect((await answer('accept', nam.requestId)).memberIds).toHaveLength(1);
    });

    it('forgets the names of both when their accounts are deleted', async () => {
      const { id, answer, member, newcomer } = await setup();
      const nam = await newcomer('Nam');
      await answer('accept', nam.requestId);
      await prisma.member.deleteMany({
        where: { OR: [{ id: member.id }, { userId: nam.user.id }] },
      });
      await prisma.user.updateMany({
        data: { lastLoginAt: new Date(Date.now() - 40 * DAY) },
      });
      // Somebody else is in the club, so that it stays.
      await addPerson(prisma, id, { email: 'hoa@x.dev', role: 'admin' });
      await app.get(AccountCleanupService).purge();
      const [line] = await prisma.clubEvent.findMany({
        where: { kind: 'member-joined' },
      });
      expect(line).toMatchObject({
        actorId: null,
        actorName: FORMER_MEMBER,
        subjectId: null,
        subject: null,
        via: 'request',
      });
    });
  });
});
