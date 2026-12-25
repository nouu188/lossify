import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { changeFreeTime, freeTimePath } from './helpers/free-time';
import { http } from './helpers/http';
import { CHAT_ENDED } from '../src/common/ai-chats';
import { parseParts } from '../src/common/json-columns';
import { UNDO_MS, UndoMemory } from '../src/common/undo-memory';
import type { PrismaService } from '../src/database/prisma.service';
import { SessionsService } from '../src/modules/identity/sessions.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { DEFAULT_TIMEZONE, LIMITS } from '../src/contracts/api';
import type {
  AddMembersResultDto,
  FreeTimeDto,
  FreeTimeHelpDto,
  HomeDto,
  MemberImpactDto,
  MeDto,
  ProblemDto,
  PutBackFreeTimeResultDto,
  RehearsalDto,
  RemoveSpaceMemberResultDto,
  RestoreSpaceMemberResultDto,
  SetReplyResultDto,
  SongDto,
  SpaceAvailabilityDto,
  SpaceMemberDto,
  TakeBackResultDto,
  TimeRangeDto,
  UndoInput,
  WorkspaceDto,
} from '../src/contracts/api';
import {
  DAY,
  HOUR,
  addDaysYmd,
  gearKey,
  songDedupeKey,
  todayYmd,
  zonedParts,
  zonedToInstant,
} from '../src/contracts/logic';

/**
 * What an admin of a show (a coordinator) does for other people: invites them, fills in their parts and their free time,
 * writes down their answers, takes them out of the show and brings them back. Who gets which status: access.e2e-spec.ts.
 */
describe('coordinator (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let undo: UndoMemory;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    await app.listen(0);
    undo = app.get(UndoMemory);
  });
  beforeEach(() => resetDb(prisma));
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  /**
   * Chu is the club admin and in no show. Tam runs the show; Linh, Duy and Hoa are in it. Vi runs another show.
   * Linh chose "Vocals", Duy and Hoa nothing yet.
   */
  async function setup() {
    const club = await createClub(prisma, 'Club A');
    const person = async (
      name: string,
      more: { role?: 'admin'; capabilities?: string[] } = {},
    ) => {
      const email = `${name.toLowerCase()}@x.dev`;
      const { user, member } = await addPerson(prisma, club.id, {
        email,
        name,
        ...more,
      });
      const token = await app.get(SessionsService).create(prisma, user.id);
      return Object.assign(http(app, `lossify_sid=${token}`), {
        id: member.id,
        name,
        email,
        ref: { memberId: member.id, name },
      });
    };
    const chu = await person('Chu', { role: 'admin' });
    const tam = await person('Tam', { capabilities: ['Keyboard'] });
    const linh = await person('Linh', { capabilities: ['Vocals'] });
    const duy = await person('Duy');
    const hoa = await person('Hoa');
    const vi = await person('Vi');
    const show = await createShow(prisma, club.id, {
      name: 'Spring',
      admins: [tam.id],
      members: [linh.id, duy.id, hoa.id],
    });
    await createShow(prisma, club.id, { name: 'Autumn', admins: [vi.id] });
    const clubPath = `/api/workspaces/${club.id}`;
    const showPath = `/api/spaces/${show.id}`;
    return { club, show, clubPath, showPath, chu, tam, linh, duy, hoa, vi };
  }
  type World = Awaited<ReturnType<typeof setup>>;

  const songWith = (
    spaceId: string,
    title: string,
    parts: Record<string, string[]>,
  ) =>
    prisma.spaceSong.create({
      data: {
        spaceId,
        title,
        dedupeKey: songDedupeKey(title, ''),
        parts: Object.entries(parts).map(([name, memberIds]) => ({
          id: randomUUID(),
          name,
          memberIds,
        })),
      },
    });
  const rehearse = (spaceId: string, inHours = 48, location = 'Phòng CLB') =>
    prisma.rehearsal.create({
      data: {
        spaceId,
        startsAt: new Date(Date.now() + inHours * HOUR),
        endsAt: new Date(Date.now() + (inHours + 2) * HOUR),
        location,
        fullCast: true,
        songIds: [],
      },
    });
  /** A thing that these people are down to bring. The first of them has said yes. */
  const bringer = async (
    spaceId: string,
    name: string,
    memberIds: string[],
    more: { setById?: string; setByName?: string } = {},
  ) => {
    const { eventAt } = await prisma.space.findUniqueOrThrow({
      where: { id: spaceId },
    });
    const answerFor = zonedParts(eventAt, DEFAULT_TIMEZONE).ymd;
    return prisma.gearItem.create({
      data: {
        spaceId,
        name,
        key: gearKey(name),
        bringers: {
          create: memberIds.map((memberId, i) => ({
            memberId,
            createdAt: new Date(i),
            ...(i === 0 && { answer: 'yes', answerFor, ...more }),
          })),
        },
      },
    });
  };
  /** One chat with Lossify AI for each of them. `ended`: whose chat cannot go on. */
  async function startChats(...people: World['tam'][]) {
    await prisma.aiConversation.createMany({
      data: people.map(({ id }) => ({
        memberId: id,
        model: 'test',
        promptVersion: 1,
        transcript: [],
        people: {},
        messages: [],
      })),
    });
    return async () => {
      const chats = await prisma.aiConversation.findMany({
        where: { promptVersion: CHAT_ENDED },
        include: { member: { include: { user: true } } },
      });
      return chats.map((c) => c.member.user?.name).sort();
    };
  }
  /** What the security log says from here on. */
  function watchLog() {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    return () => log.mock.calls.map(([line]) => line as object);
  }
  const reasonOf = (res: { status: number; body: unknown }) =>
    `${res.status} ${(res.body as ProblemDto).reason}`;
  const kinds = async (workspaceId: string) =>
    (
      await prisma.clubEvent.findMany({
        where: { workspaceId },
        orderBy: { id: 'asc' },
      })
    ).map((e) => [e.actorName, e.kind, e.subject].filter(Boolean).join(' '));

  describe('coordinators can invite people', () => {
    const membership = async (who: World['tam']) =>
      ((await who.get('/api/me')).body as MeDto).memberships[0];
    const clubFor = async (w: World, who: World['tam']) =>
      (await who.get(w.clubPath)).body as WorkspaceDto;

    it('is off at first: only club admins see the link and add by email', async () => {
      const w = await setup();
      await w.chu.post(`${w.clubPath}/invite-link`);
      expect(await clubFor(w, w.chu)).toMatchObject({
        showAdminsInvite: false,
        invite: { expired: false },
      });
      expect(await clubFor(w, w.tam)).toMatchObject({
        showAdminsInvite: false,
        invite: null,
      });
      expect((await membership(w.chu)).canInvite).toBe(true);
      expect((await membership(w.tam)).canInvite).toBe(false);
      const refused = await w.tam.post(`${w.clubPath}/members`, {
        emails: ['new@x.dev'],
      });
      expect(refused.status).toBe(403);
      expect((refused.body as ProblemDto).detail).toBe(
        "You can't invite people to this club. Ask a club admin to do it.",
      );
      expect(await prisma.member.count({ where: { userId: null } })).toBe(0);
    });

    it('when on: whoever runs a show reads the link and adds by email, and nothing more', async () => {
      const w = await setup();
      const { code } = (await w.chu.post(`${w.clubPath}/invite-link`)).body as {
        code: string;
      };
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      const published = jest.spyOn(hub, 'publish');
      const on = await w.chu.patch(w.clubPath, { showAdminsInvite: true });
      expect(on.status).toBe(200);
      expect((on.body as WorkspaceDto).showAdminsInvite).toBe(true);
      // Open pages load again, and the log says who opened the link to more people.
      expect(published).toHaveBeenCalledWith(
        expect.objectContaining({ entity: 'workspace', action: 'updated' }),
      );
      expect(log).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'invite-changed' }),
      );

      for (const who of [w.tam, w.vi]) {
        expect((await clubFor(w, who)).invite?.code).toBe(code);
        expect((await membership(who)).canInvite).toBe(true);
      }
      const added = await w.tam.post(`${w.clubPath}/members`, {
        emails: ['new@x.dev', 'chu@x.dev'],
      });
      expect(added.status).toBe(201);
      expect(added.body as AddMembersResultDto).toMatchObject({
        added: [
          { name: 'new', status: 'invited', role: 'member', email: null },
        ],
        skipped: [{ email: 'chu@x.dev' }],
      });

      const newcomer = (added.body as AddMembersResultDto).added[0].id;
      const member = `${w.clubPath}/members/${newcomer}`;
      for (const refused of [
        () => w.tam.post(`${w.clubPath}/invite-link`),
        () => w.tam.delete(`${w.clubPath}/invite-link`),
        () => w.tam.patch(w.clubPath, { showAdminsInvite: false }),
        () => w.tam.delete(member),
        () => w.tam.patch(member, { role: 'admin' }),
        // In a show, but not running one.
        () => w.linh.post(`${w.clubPath}/members`, { emails: ['b@x.dev'] }),
      ])
        expect((await refused()).status).toBe(403);
      expect((await clubFor(w, w.linh)).invite).toBeNull();
      expect((await membership(w.linh)).canInvite).toBe(false);
      expect(await kinds(w.club.id)).toEqual([
        'Chu invite-on',
        'Chu show-admins-invite-on',
        'Tam members-added',
      ]);
    });

    it('ends for somebody who does not run a show any more', async () => {
      const w = await setup();
      await w.chu.post(`${w.clubPath}/invite-link`);
      await w.chu.patch(w.clubPath, { showAdminsInvite: true });
      await w.chu.patch(`${w.showPath}/members/${w.tam.id}`, {
        role: 'member',
      });
      expect((await clubFor(w, w.tam)).invite).toBeNull();
      expect(
        (await w.tam.post(`${w.clubPath}/members`, { emails: ['a@x.dev'] }))
          .status,
      ).toBe(403);
    });

    it('ends when the show is over, also while they still run it', async () => {
      const w = await setup();
      await w.chu.post(`${w.clubPath}/invite-link`);
      await w.chu.patch(w.clubPath, { showAdminsInvite: true });
      const showWas = (ago: number) =>
        prisma.space.update({
          where: { id: w.show.id },
          data: { eventAt: new Date(Date.now() - ago) },
        });
      // The evening itself, and the day after it.
      await showWas(DAY / 2);
      expect((await membership(w.tam)).canInvite).toBe(true);
      await showWas(2 * DAY);
      expect(await membership(w.tam)).toMatchObject({
        managesShows: true,
        canInvite: false,
      });
      expect((await clubFor(w, w.tam)).invite).toBeNull();
      const add = (who: World['tam']) =>
        who.post(`${w.clubPath}/members`, { emails: ['a@x.dev'] });
      expect((await add(w.tam)).status).toBe(403);
      expect((await add(w.chu)).status).toBe(201);
    });

    it('names who is in the club to whoever runs a show, until a day after it began', async () => {
      const w = await setup();
      const list = () => w.tam.get(`${w.clubPath}/members`);
      const startedAgo = (ms: number) =>
        prisma.space.update({
          where: { id: w.show.id },
          data: { eventAt: new Date(Date.now() - ms) },
        });
      await startedAgo(DAY - HOUR);
      expect((await list()).status).toBe(200);
      expect((await membership(w.tam)).seesMembers).toBe(true);

      await startedAgo(DAY + HOUR);
      const refused = await list();
      expect(refused.status).toBe(403);
      expect((refused.body as ProblemDto).reason).toBe(
        'club/only-admins-see-members',
      );
      // Still a person with a show, for everything about the past.
      expect(await membership(w.tam)).toMatchObject({
        managesShows: true,
        seesMembers: false,
      });
      expect((await w.chu.get(`${w.clubPath}/members`)).status).toBe(200);
    });

    it('goes up to a number of people who have not joined yet; for club admins it does not', async () => {
      const w = await setup();
      await w.chu.patch(w.clubPath, { showAdminsInvite: true });
      const max = LIMITS.openInvitesPerCoordinator;
      const some = (count: number, name: string) =>
        Array.from({ length: count }, (_, i) => `${name}${i}@x.dev`);
      const add = (who: World['tam'], emails: string[]) =>
        who.post(`${w.clubPath}/members`, { emails });
      const first = await add(w.tam, some(max, 'a'));
      expect(first.status).toBe(201);
      const refused = await add(w.tam, ['one.more@x.dev']);
      expect(refused.status).toBe(409);
      expect((refused.body as ProblemDto).detail).toContain(
        `You already have ${max} open invitations.`,
      );
      expect((await add(w.vi, ['one.more@x.dev'])).status).toBe(201);
      expect((await add(w.chu, some(max + 1, 'b'))).status).toBe(201);
      // Somebody joined.
      const { id } = (first.body as AddMembersResultDto).added[0];
      const user = await prisma.user.create({
        data: { email: 'a0@x.dev', name: 'A' },
      });
      await prisma.member.update({
        where: { id },
        data: { userId: user.id, invitedById: null },
      });
      expect((await add(w.tam, ['next@x.dev'])).status).toBe(201);
    });
  });

  describe('parts for somebody else', () => {
    const inShow = async (w: World, who: World['tam'], id: string) =>
      ((await who.get(`${w.showPath}/members`)).body as SpaceMemberDto[]).find(
        (m) => m.memberId === id,
      );

    it('are chosen by a show admin while the person has not, and say who did it', async () => {
      const w = await setup();
      const path = `${w.showPath}/members/${w.duy.id}`;
      expect(await inShow(w, w.tam, w.duy.id)).toMatchObject({
        capabilities: [],
        partsBy: null,
        partsOpen: true,
      });
      const published = jest.spyOn(hub, 'publish');
      const kicked = jest.spyOn(hub, 'disconnectMember');
      const saved = await w.tam.patch(path, { capabilities: ['Bass'] });
      expect(saved.status).toBe(200);
      expect(saved.body).toMatchObject({
        capabilities: ['Bass'],
        partsBy: w.tam.ref,
        partsOpen: true,
        role: 'member',
      });
      expect(published.mock.calls.map(([e]) => e.entity).sort()).toEqual([
        'members',
        'space-members',
      ]);
      expect(kicked).not.toHaveBeenCalled();
      // Every tap saves, so it has to work again.
      const more = { capabilities: ['Bass', 'Cajon'] };
      expect((await w.tam.patch(path, more)).status).toBe(200);

      // The person reads who it was, in their session.
      const [mine] = ((await w.duy.get('/api/me')).body as MeDto).memberships;
      expect(mine).toMatchObject({ ...more, partsBy: w.tam.ref });
      // Others in the show see only the parts.
      expect(await inShow(w, w.hoa, w.duy.id)).toMatchObject({
        ...more,
        partsBy: null,
        partsOpen: false,
      });
      expect(await inShow(w, w.duy, w.duy.id)).toMatchObject({
        partsBy: w.tam.ref,
        partsOpen: true,
      });
      // Not worth a line in the history.
      expect(await kinds(w.club.id)).toEqual([]);
    });

    it('belong to the person as soon as they save them, also the same ones', async () => {
      const w = await setup();
      const path = `${w.showPath}/members/${w.duy.id}`;
      await w.tam.patch(path, { capabilities: ['Bass'] });
      const own = await w.duy.patch(`${w.clubPath}/members/${w.duy.id}`, {
        capabilities: ['Bass'],
      });
      expect(own.status).toBe(200);

      const refused = await w.tam.patch(path, { capabilities: ['Drums'] });
      expect(refused.status).toBe(403);
      expect((refused.body as ProblemDto).detail).toBe(
        'Duy chose their own parts. Only they or a club admin can change them.',
      );
      expect(await inShow(w, w.tam, w.duy.id)).toMatchObject({
        capabilities: ['Bass'],
        partsBy: null,
        partsOpen: false,
      });
      // Nothing of a refused request is saved.
      const both = { role: 'admin', capabilities: ['Drums'] };
      expect((await w.tam.patch(path, both)).status).toBe(403);
      expect((await inShow(w, w.tam, w.duy.id))?.role).toBe('member');
    });

    it('stay open when a show admin takes them all away again', async () => {
      const w = await setup();
      const path = `${w.showPath}/members/${w.duy.id}`;
      await w.tam.patch(path, { capabilities: ['Bass'] });
      const empty = await w.tam.patch(path, { capabilities: [] });
      expect(empty.body).toMatchObject({
        capabilities: [],
        partsBy: null,
        partsOpen: true,
      });
    });

    it('can always be changed by a club admin, and by a show admin in their own row', async () => {
      const w = await setup();
      await w.chu.patch(`${w.clubPath}/members/${w.linh.id}`, {
        capabilities: ['Rap'],
      });
      expect(await inShow(w, w.chu, w.linh.id)).toMatchObject({
        capabilities: ['Rap'],
        partsBy: w.chu.ref,
      });
      const inTheShow = await w.chu.patch(`${w.showPath}/members/${w.tam.id}`, {
        capabilities: ['Violin'],
      });
      expect(inTheShow.body).toMatchObject({
        capabilities: ['Violin'],
        partsBy: w.chu.ref,
      });
      const own = await w.tam.patch(`${w.showPath}/members/${w.tam.id}`, {
        capabilities: ['Keyboard'],
      });
      expect(own.body).toMatchObject({
        capabilities: ['Keyboard'],
        partsBy: null,
      });
    });

    it('stay the choice of the person when a club admin corrects them', async () => {
      const w = await setup();
      const path = `${w.showPath}/members/${w.linh.id}`;
      const correct = (capabilities: string[]) =>
        w.chu.patch(`${w.clubPath}/members/${w.linh.id}`, { capabilities });
      // Also when it takes the club admin more than one tap.
      await correct(['Vocals', 'Rap']);
      await correct(['Rap']);
      expect(await inShow(w, w.tam, w.linh.id)).toMatchObject({
        capabilities: ['Rap'],
        partsBy: w.chu.ref,
        partsOpen: false,
      });
      const refused = await w.tam.patch(path, { capabilities: ['Drums'] });
      expect(refused.status).toBe(403);
      expect((refused.body as ProblemDto).reason).toBe('show/own-parts');

      // The next choice of the person counts.
      await w.linh.patch(`${w.clubPath}/members/${w.linh.id}`, {
        capabilities: ['Vocals'],
      });
      expect(await inShow(w, w.tam, w.linh.id)).toMatchObject({
        capabilities: ['Vocals'],
        partsBy: null,
        partsOpen: false,
      });
      // Duy had chosen none, so what the club admin filled in may be changed by the next one.
      await w.chu.patch(`${w.clubPath}/members/${w.duy.id}`, {
        capabilities: ['Bass'],
      });
      const next = await w.tam.patch(`${w.showPath}/members/${w.duy.id}`, {
        capabilities: ['Drums'],
      });
      expect(next.body).toMatchObject({ partsBy: w.tam.ref, partsOpen: true });
    });

    it('stay out of reach for show admins when a club admin empties what the person chose', async () => {
      const w = await setup();
      const path = `${w.showPath}/members/${w.linh.id}`;
      const own = `${w.clubPath}/members/${w.linh.id}`;
      await w.chu.patch(own, { capabilities: ['Rap'] });
      await w.chu.patch(own, { capabilities: [] });
      expect(await inShow(w, w.tam, w.linh.id)).toMatchObject({
        capabilities: [],
        partsBy: null,
        partsOpen: false,
      });
      const drums = { capabilities: ['Drums'] };
      expect(reasonOf(await w.tam.patch(path, drums))).toBe(
        '403 show/own-parts',
      );
      // The person says themselves that they have none: then a show admin can help again.
      await w.linh.patch(own, { capabilities: [] });
      expect((await w.tam.patch(path, drums)).status).toBe(200);
    });

    it('are out of reach for the admin of a show the person is not in', async () => {
      const w = await setup();
      expect(
        (
          await w.vi.patch(`${w.clubPath}/members/${w.duy.id}`, {
            capabilities: ['Bass'],
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await w.tam.patch(`${w.showPath}/members/${w.vi.id}`, {
            capabilities: ['Bass'],
          })
        ).status,
      ).toBe(404);
      const bad = await w.tam.patch(`${w.showPath}/members/${w.duy.id}`, {});
      expect(bad.status).toBe(422);
    });

    it('stay marked, without a name, once whoever filled them in has left the club', async () => {
      const w = await setup();
      const path = `${w.showPath}/members/${w.duy.id}`;
      await w.tam.patch(path, { capabilities: ['Bass'] });
      await w.tam.delete(`${w.clubPath}/members/${w.tam.id}`);
      expect(await inShow(w, w.chu, w.duy.id)).toMatchObject({
        capabilities: ['Bass'],
        partsBy: { memberId: null, name: 'A former member' },
      });
      // Duy has still not chosen, so the next show admin can go on.
      await w.chu.post(`${w.showPath}/members`, { memberIds: [w.vi.id] });
      await w.chu.patch(`${w.showPath}/members/${w.vi.id}`, { role: 'admin' });
      const next = await w.vi.patch(path, { capabilities: ['Drums'] });
      expect(next.body).toMatchObject({ partsBy: w.vi.ref });
    });
  });

  describe('people added by mistake', () => {
    it('are taken back together, except whoever has something in the show by now', async () => {
      const w = await setup();
      const ids = [];
      for (const name of ['An', 'Bao', 'Chi', 'Dung', 'Em', 'Giang']) {
        const email = `${name.toLowerCase()}@x.dev`;
        const { member } = await addPerson(prisma, w.club.id, { email, name });
        ids.push(member.id);
      }
      await w.tam.post(`${w.showPath}/members`, { memberIds: ids });
      const [an, bao, chi, dung, em, giang] = ids;
      await bringer(w.show.id, 'Bass', [giang]);
      const song = await songWith(w.show.id, 'Tình Cờ', { Vocals: [chi] });
      const { id: rehearsalId } = await rehearse(w.show.id);
      await prisma.rehearsalReply.create({
        data: { rehearsalId, memberId: dung, reply: 'yes' },
      });
      await prisma.songTake.create({
        data: { songId: song.id, memberId: em, liked: true },
      });
      const published = jest.spyOn(hub, 'publish');
      const kicked = jest.spyOn(hub, 'disconnectMember');
      const size = undo.size;
      const lines = watchLog();
      await startChats({ ...w.linh, id: an }, { ...w.linh, id: chi });
      const takeBack = (memberIds: string[]) =>
        w.tam.post(`${w.showPath}/members/take-back`, { memberIds });

      // Tam runs the show, so Tam stays as well.
      const res = await takeBack([...ids, w.tam.id]);
      expect(res.status).toBe(200);
      const { takenBackIds } = res.body as TakeBackResultDto;
      expect(takenBackIds.sort()).toEqual([an, bao].sort());
      const inShow = await prisma.spaceMember.findMany({
        where: { spaceId: w.show.id },
      });
      expect(inShow.map((m) => m.memberId).sort()).toEqual(
        [w.tam.id, w.linh.id, w.duy.id, w.hoa.id, chi, dung, em, giang].sort(),
      );
      expect(published.mock.calls.map(([e]) => [e.entity, e.action])).toEqual([
        ['space-members', 'deleted'],
        ['rehearsals', 'changed'],
      ]);
      expect(kicked.mock.calls.flat().sort()).toEqual([an, bao].sort());
      expect(undo.size).toBe(size);
      expect(lines()).toMatchObject([
        { event: 'show-member-removed', spaceId: w.show.id },
        { event: 'show-member-removed', spaceId: w.show.id },
      ]);
      const ended = await prisma.aiConversation.findMany({
        where: { promptVersion: CHAT_ENDED },
      });
      expect(ended.map((c) => c.memberId)).toEqual([an]);

      published.mockClear();
      expect((await takeBack([an])).body).toEqual({ takenBackIds: [] });
      expect(published).not.toHaveBeenCalled();
    });
  });

  describe('a removed person', () => {
    /** Linh sings with Duy, raps alone, has said how it goes and has answered two rehearsals. */
    async function cast(w: World) {
      const vocal = await songWith(w.show.id, 'Tình Cờ', {
        Vocals: [w.duy.id, w.linh.id, w.hoa.id],
        Bass: [w.tam.id],
      });
      const rap = await songWith(w.show.id, 'Quá Lâu', { Rap: [w.linh.id] });
      const takes = [
        { songId: vocal.id, liked: true, readiness: 'nearly', tone: 'Dm' },
        { songId: rap.id, liked: false, readiness: 'ready', tone: null },
      ].map((take) => ({ ...take, memberId: w.linh.id }));
      await prisma.songTake.createMany({ data: takes });
      const first = await rehearse(w.show.id, 24);
      const second = await rehearse(w.show.id, 48);
      await w.linh.put(`${w.showPath}/rehearsals/${first.id}/me`, {
        reply: 'no',
        note: 'Exam',
      });
      await w.tam.put(
        `${w.showPath}/rehearsals/${second.id}/replies/${w.linh.id}`,
        { reply: 'late', note: '19:30' },
      );
      await bringer(w.show.id, 'Cajon', [w.linh.id], {
        setById: w.tam.id,
        setByName: 'Tam',
      });
      await bringer(w.show.id, 'Bass', [w.duy.id, w.linh.id]);
      return { vocal, rap, first, second };
    }
    const person = (w: World, who = w.linh) =>
      `${w.showPath}/members/${who.id}`;
    async function remove(w: World, who = w.linh) {
      const res = await w.tam.delete(person(w, who));
      expect(res.status).toBe(200);
      return res.body as RemoveSpaceMemberResultDto;
    }
    const restore = (
      w: World,
      { undoId }: RemoveSpaceMemberResultDto,
      by = w.tam,
      who = w.linh,
    ) => by.post(`${person(w, who)}/restore`, { undoId });
    /** Everything of the show that a removal touches. */
    const everything = async (w: World) => {
      const inThisShow = { spaceId: w.show.id };
      return {
        people: await prisma.spaceMember.findMany({
          where: inThisShow,
          orderBy: { memberId: 'asc' },
        }),
        parts: (
          await prisma.spaceSong.findMany({
            where: inThisShow,
            orderBy: { id: 'asc' },
          })
        ).map((s) => s.parts),
        takes: await prisma.songTake.findMany({ orderBy: { songId: 'asc' } }),
        replies: await prisma.rehearsalReply.findMany({
          orderBy: { rehearsalId: 'asc' },
        }),
        things: await prisma.gearItem.findMany({
          select: {
            id: true,
            name: true,
            bringers: {
              omit: { updatedAt: true },
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { name: 'asc' },
        }),
      };
    };

    it('comes back with everything they had', async () => {
      const w = await setup();
      const { vocal } = await cast(w);
      const before = await everything(w);
      const removed = await remove(w);
      const without = await everything(w);
      expect(without.people).toHaveLength(3);
      expect(without.takes).toEqual([]);
      expect(without.replies).toEqual([]);
      expect(without.things.map((t) => [t.name, t.bringers.length])).toEqual([
        ['Bass', 1],
        ['Cajon', 0],
      ]);

      const published = jest.spyOn(hub, 'publish');
      const kicked = jest.spyOn(hub, 'disconnectMember');
      const back = await restore(w, removed);
      expect(back.status).toBe(200);
      expect(back.body as RestoreSpaceMemberResultDto).toEqual({
        skippedSongs: 0,
        skippedRehearsals: 0,
        skippedThings: 0,
      });
      expect(await everything(w)).toEqual(before);
      expect(published.mock.calls.map(([e]) => e.entity)).toEqual([
        'space-members',
        'songs',
        'rehearsals',
      ]);
      // Their open page may see the show again.
      expect(kicked).toHaveBeenCalledWith(w.linh.id);
      // Removed and put back: a form that was open all the time is out of date.
      const { version } = await prisma.spaceSong.findUniqueOrThrow({
        where: { id: vocal.id },
      });
      expect(version).toBe(vocal.version + 2);
      // Used up.
      expect((await restore(w, removed)).status).toBe(404);
    });

    it('takes nobody off a part who stands there since', async () => {
      const w = await setup();
      const { rap, vocal } = await cast(w);
      const removed = await remove(w);
      const songs = `${w.showPath}/songs`;
      const listed = (await w.tam.get(songs)).body as SongDto[];
      const song = listed.find((s) => s.id === rap.id) as SongDto;
      const filled = await w.tam.put(`${songs}/${rap.id}`, {
        ...song,
        parts: [{ ...song.parts[0], memberIds: [w.hoa.id] }],
      });
      expect(filled.status).toBe(200);
      expect((await restore(w, removed)).status).toBe(200);
      const after = (await w.tam.get(songs)).body as SongDto[];
      const partsOf = (id: string) =>
        after.find((s) => s.id === id)?.parts.map((p) => p.memberIds);
      expect(partsOf(rap.id)).toEqual([[w.linh.id, w.hoa.id]]);
      expect(partsOf(vocal.id)?.[0]).toEqual([w.duy.id, w.linh.id, w.hoa.id]);
    });

    it('who is in the show again only gets back parts that are still empty', async () => {
      const w = await setup();
      const { rap, vocal } = await cast(w);
      await w.chu.patch(person(w), { role: 'admin' });
      const removed = await remove(w);
      // Added again by hand, without the role. Linh has said nothing since, also not "Exam".
      await w.tam.post(`${w.showPath}/members`, { memberIds: [w.linh.id] });

      const back = await restore(w, removed);
      expect(back.status).toBe(200);
      expect(back.body as RestoreSpaceMemberResultDto).toEqual({
        skippedSongs: 1,
        skippedRehearsals: 0,
        skippedThings: 0,
      });
      const now = await everything(w);
      expect(now.people.find((p) => p.memberId === w.linh.id)?.role).toBe(
        'member',
      );
      expect(now.takes).toEqual([]);
      expect(now.replies).toEqual([]);
      // Also not what they were to bring: they would have to be asked again.
      expect(now.things.flatMap((t) => t.bringers)).toMatchObject([
        { memberId: w.duy.id },
      ]);
      const peopleOn = async (id: string) =>
        parseParts(
          (await prisma.spaceSong.findUniqueOrThrow({ where: { id } })).parts,
        ).map((p) => p.memberIds);
      expect(await peopleOn(rap.id)).toEqual([[w.linh.id]]);
      expect(await peopleOn(vocal.id)).toEqual([
        [w.duy.id, w.hoa.id],
        [w.tam.id],
      ]);
      expect(await kinds(w.club.id)).toEqual([
        'Chu show-admin-added Linh',
        'Tam show-admin-removed Linh',
      ]);
    });

    it('who is removed a second time gets back what they had then, not at first', async () => {
      const w = await setup();
      await cast(w);
      const first = await remove(w);
      await w.tam.post(`${w.showPath}/members`, { memberIds: [w.linh.id] });
      const second = await remove(w);
      expect((await restore(w, first)).status).toBe(404);
      expect((await restore(w, second)).status).toBe(200);
      const now = await everything(w);
      expect(now.people).toHaveLength(4);
      expect([...now.takes, ...now.replies]).toEqual([]);
    });

    it('is told what could not come back: a song that is gone, a rehearsal that moved', async () => {
      const w = await setup();
      const { rap, first, second } = await cast(w);
      const removed = await remove(w);
      await w.tam.delete(`${w.showPath}/songs/${rap.id}`);
      await prisma.rehearsal.update({
        where: { id: second.id },
        data: { location: 'Studio B2' },
      });
      const back = await restore(w, removed);
      expect(back.body).toMatchObject({
        skippedSongs: 1,
        skippedRehearsals: 1,
      });
      const replies = await prisma.rehearsalReply.findMany();
      expect(replies.map((r) => r.rehearsalId)).toEqual([first.id]);
      expect(await prisma.songTake.count()).toBe(1);
    });

    it('does not bring what somebody else brings now, or nobody has to', async () => {
      const w = await setup();
      await cast(w);
      await bringer(w.show.id, 'Trống', [w.linh.id]);
      await bringer(w.show.id, 'Micro', [w.linh.id]);
      const removed = await remove(w);
      const gear = `${w.showPath}/gear`;
      const { venue, eventAt } = w.show;
      const seen = { memberIds: [], atVenue: false, venue, eventAt };
      // Without a song or a person they are on the list only when an admin added them.
      await prisma.gearItem.updateMany({ data: { isAdded: true } });
      const cajon = { thing: 'Cajon', seen, memberIds: [w.hoa.id] };
      await w.tam.put(`${gear}/people`, { choices: [cajon] }).expect(200);
      for (const change of [
        { thing: 'Trống', atVenue: true },
        { thing: 'Micro', isOff: true },
      ])
        await w.tam.patch(`${gear}/thing`, { ...change, seen }).expect(200);

      const back = await restore(w, removed);
      expect(back.body).toMatchObject({ skippedThings: 3 });
      const now = (await everything(w)).things;
      const peopleOf = (name: string) =>
        now.find((t) => t.name === name)?.bringers.map((b) => b.memberId);
      expect(peopleOf('Cajon')).toEqual([w.hoa.id]);
      // With Duy, as before.
      expect(peopleOf('Bass')).toEqual([w.duy.id, w.linh.id]);
      expect(peopleOf('Trống')).toEqual([]);
      expect(peopleOf('Micro')).toBeUndefined();
    });

    it('brings together with whoever did before them, in whatever order the two come back', async () => {
      const w = await setup();
      await bringer(w.show.id, 'Bass', [w.linh.id, w.duy.id]);
      for (const order of [
        [0, 1],
        [1, 0],
      ]) {
        const undos = [await remove(w), await remove(w, w.duy)];
        const people = [w.linh, w.duy];
        for (const i of order) {
          const back = await restore(w, undos[i], w.tam, people[i]);
          expect(back.body).toMatchObject({ skippedThings: 0 });
        }
        const bass = (await everything(w)).things.find(
          (t) => t.name === 'Bass',
        );
        expect(bass?.bringers.map((b) => b.memberId)).toEqual([
          w.linh.id,
          w.duy.id,
        ]);
      }
    });

    it('leaves only what nobody else brings, and what they have not refused', async () => {
      const w = await setup();
      const { linh, duy } = w;
      await bringer(w.show.id, 'Loa', [linh.id]);
      await bringer(w.show.id, 'Micro', [linh.id, duy.id]);
      await bringer(w.show.id, 'Violin', [duy.id, linh.id]);
      const all = { spaceId: w.show.id };
      await prisma.gearItem.updateMany({
        where: all,
        data: { isAdded: true },
      });
      const lost = async (who = linh) =>
        ((await w.tam.get(`${person(w, who)}/impact`)).body as MemberImpactDto)
          .gear;
      expect(await lost()).toEqual(['Loa']);
      const no = (memberId: string, name: string) =>
        prisma.gearBringer.updateMany({
          where: { memberId, item: { name } },
          data: {
            answer: 'no',
            answerFor: zonedParts(w.show.eventAt, DEFAULT_TIMEZONE).ymd,
          },
        });
      await no(linh.id, 'Loa');
      await no(duy.id, 'Micro');
      expect(await lost()).toEqual(['Micro']);
      expect(await lost(duy)).toEqual([]);
      // Nobody has to bring it again once it is there, or once the show is over.
      await prisma.gearItem.updateMany({
        where: { ...all, name: 'Micro' },
        data: { hereOn: zonedParts(w.show.eventAt, DEFAULT_TIMEZONE).ymd },
      });
      expect(await lost()).toEqual([]);
    });

    it('runs the show again when they did before, and the history says both', async () => {
      const w = await setup();
      await w.chu.patch(person(w), { role: 'admin' });
      await restore(w, await remove(w));
      expect(
        await prisma.spaceMember.count({
          where: { memberId: w.linh.id, role: 'admin' },
        }),
      ).toBe(1);
      expect(await kinds(w.club.id)).toEqual([
        'Chu show-admin-added Linh',
        'Tam show-admin-removed Linh',
        'Tam show-admin-added Linh',
      ]);
    });

    it('is not here, says every refusal about somebody who is not in the show', async () => {
      const w = await setup();
      const gone = person(w, w.vi);
      const refused = [
        await w.tam.get(`${gone}/impact`),
        await w.tam.patch(gone, { role: 'admin' }),
        await w.tam.delete(gone),
      ];
      expect(refused.map(reasonOf)).toEqual(
        Array(3).fill('404 person/not-here'),
      );
      // Whoever cannot open the show does not hear more than that.
      const hidden = [
        await w.vi.delete(person(w)),
        await w.vi.patch(person(w), { role: 'admin' }),
      ];
      expect(hidden.map(reasonOf)).toEqual(Array(2).fill('404 not-found'));
    });

    it('cannot go on with a chat with the AI that knows more than they do now', async () => {
      const w = await setup();
      const ended = await startChats(w.tam, w.linh, w.duy, w.hoa);
      await w.chu.patch(person(w), { role: 'admin' });
      expect(await ended()).toEqual([]);
      await w.chu.patch(person(w), { role: 'member' });
      expect(await ended()).toEqual(['Linh']);
      await remove(w, w.duy);
      await w.hoa.delete(person(w, w.hoa));
      expect(await ended()).toEqual(['Duy', 'Hoa', 'Linh']);
    });

    it('is in the security log, like every role in a show, with ids only', async () => {
      const w = await setup();
      const lines = watchLog();
      await w.chu.patch(person(w), { role: 'admin' });
      // Neither the same role again nor parts are worth a line.
      await w.chu.patch(person(w), { role: 'admin', capabilities: ['Rap'] });
      await restore(w, await remove(w));
      await w.duy.delete(person(w, w.duy));

      const userId = async ({ email }: World['tam']) =>
        (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
      const [chu, tam, linh, duy] = await Promise.all(
        [w.chu, w.tam, w.linh, w.duy].map(userId),
      );
      const said = (event: string, by: string, targetId: string) => ({
        event,
        userId: by,
        targetId,
        spaceId: w.show.id,
        traceId: expect.any(String) as string,
      });
      expect(lines()).toEqual([
        said('show-role-changed', chu, linh),
        said('show-member-removed', tam, linh),
        said('show-role-changed', tam, linh),
        said('show-member-removed', duy, duy),
      ]);
    });

    it('can be brought back by whoever has the id, for this person and show, for 15 minutes', async () => {
      const w = await setup();
      const removed = await remove(w);
      expect((await restore(w, removed, w.duy)).status).toBe(403);
      expect((await restore(w, removed, w.vi)).status).toBe(404);
      expect((await restore(w, removed, w.tam, w.duy)).status).toBe(404);
      const unknown = { undoId: randomUUID() };
      expect((await restore(w, unknown)).status).toBe(404);
      const bad = { undoId: 'not-an-id' };
      expect((await restore(w, bad)).status).toBe(422);

      const later = Date.now() + UNDO_MS;
      const now = jest.spyOn(Date, 'now').mockReturnValue(later);
      const late = await restore(w, removed);
      expect(late.status).toBe(404);
      expect((late.body as ProblemDto).detail).toBe(
        'This can no longer be undone.',
      );
      now.mockRestore();
      expect((await restore(w, removed, w.chu)).status).toBe(200);
    });

    it('who came back and then left by themselves stays out', async () => {
      const w = await setup();
      const removed = await remove(w);
      await w.tam.post(`${w.showPath}/members`, { memberIds: [w.linh.id] });
      await w.linh.delete(person(w));
      expect((await restore(w, removed)).status).toBe(404);
    });

    it('is gone from open pages also where they only had a word on a song', async () => {
      const w = await setup();
      const song = await songWith(w.show.id, 'Tình Cờ', { Vocals: [w.duy.id] });
      await prisma.songTake.create({
        data: { songId: song.id, memberId: w.linh.id, liked: true },
      });
      const published = jest.spyOn(hub, 'publish');
      await remove(w);
      expect(published.mock.calls.map(([e]) => e.entity)).toContain('songs');
      const { version } = await prisma.spaceSong.findUniqueOrThrow({
        where: { id: song.id },
      });
      expect(version).toBe(song.version);
    });

    it('who left by themselves is not remembered', async () => {
      const w = await setup();
      const size = undo.size;
      const left = await w.linh.delete(person(w));
      expect(left.status).toBe(200);
      expect(left.body).toEqual({ undoId: null });
      expect(undo.size).toBe(size);
    });

    it('is forgotten when they leave the club, or when the show or the club is gone', async () => {
      const w = await setup();
      const size = undo.size;
      const linh = await remove(w);
      await w.linh.delete(`${w.clubPath}/members/${w.linh.id}`);
      expect(undo.size).toBe(size);
      expect((await restore(w, linh)).status).toBe(404);

      await remove(w, w.duy);
      expect(undo.size).toBe(size + 1);
      expect((await w.chu.delete(w.showPath)).status).toBe(204);
      expect(undo.size).toBe(size);

      const next = await createShow(prisma, w.club.id, { members: [w.hoa.id] });
      await w.chu.delete(`/api/spaces/${next.id}/members/${w.hoa.id}`);
      expect(undo.size).toBe(size + 1);
      await prisma.member.deleteMany({ where: { id: { not: w.chu.id } } });
      expect((await w.chu.delete(w.clubPath)).status).toBe(204);
      expect(undo.size).toBe(size);
    });

    it('comes back also when whoever wrote down an answer for them has left', async () => {
      const w = await setup();
      const { second } = await cast(w);
      const removed = (await w.chu.delete(person(w)))
        .body as RemoveSpaceMemberResultDto;
      await w.tam.delete(`${w.clubPath}/members/${w.tam.id}`);
      expect((await restore(w, removed, w.chu)).status).toBe(200);
      const reply = await prisma.rehearsalReply.findFirst({
        where: { rehearsalId: second.id },
      });
      const former = { setById: null, setByName: 'A former member' };
      expect(reply).toMatchObject({ reply: 'late', ...former });
      expect(
        await prisma.gearBringer.findFirst({
          where: { item: { name: 'Cajon' } },
        }),
      ).toMatchObject({ memberId: w.linh.id, answer: 'yes', ...former });
    });

    it('is never written to the log', async () => {
      const w = await setup();
      await cast(w);
      const lines = (['log', 'warn', 'error'] as const).map((level) =>
        jest.spyOn(Logger.prototype, level).mockImplementation(),
      );
      await restore(w, await remove(w));
      const text = JSON.stringify(lines.map((line) => line.mock.calls));
      expect(text).not.toMatch(/Exam|19:30/);
    });
  });

  describe('an answer for somebody else', () => {
    async function plan(w: World, inHours?: number) {
      const { id } = await rehearse(w.show.id, inHours);
      const path = `${w.showPath}/rehearsals/${id}`;
      const write = (
        who: World['tam'],
        reply: string | null,
        note?: string,
        by = w.tam,
      ) => by.put(`${path}/replies/${who.id}`, { reply, note });
      const own = (who: World['tam'], reply: string | null, note = '') =>
        who.put(`${path}/me`, { reply, note });
      const back = (who: World['tam'], { undoId }: SetReplyResultDto) =>
        w.tam.post(`${path}/replies/${who.id}/restore`, { undoId });
      const answers = async (reader = w.tam) => {
        const list = (await reader.get(`${w.showPath}/rehearsals`))
          .body as RehearsalDto[];
        return list.find((r) => r.id === id)?.replies;
      };
      return { id, path, write, own, back, answers };
    }
    const body = (res: { body: unknown }) => res.body as SetReplyResultDto;

    it('says who wrote it, to the show admins and to the person', async () => {
      const w = await setup();
      const { write, answers } = await plan(w);
      const published = jest.spyOn(hub, 'publish');
      const saved = await write(w.linh, 'late', '19:30');
      expect(saved.status).toBe(200);
      const told = {
        memberId: w.linh.id,
        reply: 'late',
        note: '19:30',
        setBy: w.tam.ref,
      };
      expect(body(saved).rehearsal.replies).toEqual([told]);
      expect(published.mock.calls.map(([e]) => e.entity)).toEqual([
        'rehearsals',
      ]);
      expect(await answers(w.chu)).toEqual([told]);
      expect(await answers(w.linh)).toEqual([told]);
      expect(await answers(w.duy)).toEqual([]);
      const home = (await w.linh.get(`${w.clubPath}/home`)).body as HomeDto;
      expect(home.shows[0].nextRehearsals[0].replies).toEqual([told]);
      expect(await kinds(w.club.id)).toEqual([]);
    });

    it('keeps no reason that somebody else wrote', async () => {
      const w = await setup();
      const { write, answers } = await plan(w);
      for (const reply of ['no', 'yes']) {
        await write(w.linh, reply, 'She is ill');
        expect(await answers()).toMatchObject([{ reply, note: '' }]);
      }
    });

    it('says with "late" only from when, never why', async () => {
      const w = await setup();
      const { write, own, answers } = await plan(w);
      for (const note of ['She is ill', '19:30 ill', '25:00', '7pm']) {
        const refused = await write(w.linh, 'late', note);
        expect(refused.status).toBe(422);
        expect((refused.body as ProblemDto).errors).toEqual([
          {
            path: 'body.note',
            message: 'Enter only the time, for example 19:30',
            reason: 'answer/only-time',
          },
        ]);
      }
      expect(await answers()).toEqual([]);
      for (const note of ['19:30', ''])
        expect((await write(w.linh, 'late', note)).status).toBe(200);
      // Their own words are theirs.
      expect((await own(w.linh, 'late', 'after my shift')).status).toBe(200);
    });

    it("stays somebody else's word when whoever wrote it has left the club", async () => {
      const w = await setup();
      const { write, answers } = await plan(w);
      await write(w.linh, 'no');
      await w.tam.delete(`${w.clubPath}/members/${w.tam.id}`);
      expect(await answers(w.chu)).toMatchObject([
        { reply: 'no', setBy: { memberId: null, name: 'A former member' } },
      ]);
    });

    it('is replaced by the word of the person, whose answer has no mark', async () => {
      const w = await setup();
      const { write, own, answers } = await plan(w);
      await write(w.linh, 'yes');
      await own(w.linh, 'no', 'Exam');
      const mine = { reply: 'no', note: 'Exam', setBy: null };
      expect(await answers()).toMatchObject([mine]);
      // Writing down what the person said already changes nothing, not even their reason.
      await write(w.linh, 'no');
      expect(await answers()).toMatchObject([mine]);
    });

    it('can be undone: the old answer is there again, as it was', async () => {
      const w = await setup();
      const { write, own, back, answers } = await plan(w);
      const first = body(await write(w.linh, 'yes'));
      expect((await back(w.linh, first)).status).toBe(200);
      expect(await answers()).toEqual([]);

      await own(w.linh, 'no', 'Exam');
      const before = await prisma.rehearsalReply.findMany();
      const replaced = body(await write(w.linh, 'late'));
      // A time added a moment later belongs to the same change.
      await write(w.linh, 'late', '19:30');
      const restored = await back(w.linh, replaced);
      expect((restored.body as RehearsalDto).replies).toEqual([
        { memberId: w.linh.id, reply: 'no', note: 'Exam', setBy: null },
      ]);
      expect(await prisma.rehearsalReply.findMany()).toEqual(before);
      expect((await back(w.linh, replaced)).status).toBe(404);
    });

    it('can be changed by others, but only the person can empty it', async () => {
      const w = await setup();
      const { write, own, answers } = await plan(w);
      const refused = async () => {
        const res = await write(w.linh, null);
        expect(res.status).toBe(422);
        expect((res.body as ProblemDto).errors).toEqual([
          {
            path: 'body.reply',
            message: 'Only they can remove their own answer',
            reason: 'answer/not-yours',
          },
        ]);
      };
      await own(w.linh, 'no', 'Exam');
      await refused();
      expect(await answers()).toMatchObject([{ reply: 'no', note: 'Exam' }]);
      await write(w.linh, 'yes');
      await refused();
      expect(await answers()).toMatchObject([{ reply: 'yes' }]);
      expect((await own(w.linh, null)).status).toBe(200);
      expect(await answers()).toEqual([]);
    });

    it('is not undone over a newer answer, or for another time', async () => {
      const w = await setup();
      const { id, write, own, back, answers } = await plan(w);
      const early = body(await write(w.linh, 'yes'));
      await own(w.linh, 'no', 'Exam');
      const refused = await back(w.linh, early);
      expect(refused.status).toBe(409);
      expect((refused.body as ProblemDto).code).toBe('conflict/stale-version');
      expect(await answers()).toMatchObject([{ reply: 'no', note: 'Exam' }]);

      const replaced = body(await write(w.linh, 'late'));
      await prisma.rehearsal.update({
        where: { id },
        data: { startsAt: new Date(Date.now() + 47 * HOUR) },
      });
      const moved = await back(w.linh, replaced);
      expect(moved.status).toBe(409);
      expect((moved.body as ProblemDto).current).toMatchObject({ id });
      expect(await answers()).toMatchObject([{ reply: 'late' }]);
    });

    it.each([
      ['another answer', 'no', 'Night shift'],
      ['taking it back', null, ''],
    ])(
      'is not undone over what the person said in between: %s',
      async (_, reply, note) => {
        const w = await setup();
        const { write, own, back, answers } = await plan(w);
        await own(w.linh, 'no', 'Exam');
        const early = body(await write(w.linh, 'late'));
        await own(w.linh, reply, note);
        const latest = body(await write(w.linh, 'yes'));

        expect((await back(w.linh, early)).status).toBe(409);
        expect(await answers()).toMatchObject([
          { reply: 'yes', note: '', setBy: w.tam.ref },
        ]);
        // The undo of the last change still works, and "Exam" stays gone.
        expect((await back(w.linh, latest)).status).toBe(200);
        expect(await answers()).toMatchObject(reply ? [{ reply, note }] : []);
      },
    );

    it('does not bring back a reason that the person has deleted', async () => {
      const w = await setup();
      const { path, write, own, back, answers } = await plan(w);
      await own(w.linh, 'no', 'Exam');
      const replaced = body(await write(w.linh, 'late', '19:30'));
      expect((await w.linh.delete(`${path}/me/note`)).status).toBe(200);
      expect((await back(w.linh, replaced)).status).toBe(409);
      expect(await answers()).toMatchObject([
        { reply: 'late', note: '', setBy: w.tam.ref },
      ]);
    });

    it('does not bring it back either when the person deletes it after the answer was replaced', async () => {
      const w = await setup();
      const { path, write, own, back, answers } = await plan(w);
      await own(w.linh, 'no', 'Exam');
      const replaced = body(await write(w.linh, 'late'));
      // Their page still shows the reason; the answer as it is now has none.
      expect((await w.linh.delete(`${path}/me/note`)).status).toBe(200);
      expect((await back(w.linh, replaced)).status).toBe(409);
      expect(await answers()).toMatchObject([
        { reply: 'late', note: '', setBy: w.tam.ref },
      ]);
    });

    it('follows the rules of an own answer: called, and not over', async () => {
      const w = await setup();
      const { id, write } = await plan(w);
      // In the club, but not called.
      const refused = await write(w.vi, 'yes');
      expect(refused.status).toBe(403);
      expect((refused.body as ProblemDto).detail).toBe(
        "This person isn't needed at this rehearsal.",
      );
      const kept = body(await write(w.linh, 'yes'));
      await prisma.rehearsal.update({
        where: { id },
        data: {
          startsAt: new Date(Date.now() - DAY),
          endsAt: new Date(Date.now() - DAY + 2 * HOUR),
        },
      });
      const over = await write(w.linh, 'no');
      expect(over.status).toBe(403);
      expect((over.body as ProblemDto).detail).toBe('This rehearsal is over.');
      const path = `${w.showPath}/rehearsals/${id}/replies/${w.linh.id}`;
      const late = await w.tam.post(`${path}/restore`, {
        undoId: kept.undoId,
      });
      expect(late.status).toBe(403);
    });

    it('is an ordinary answer when it is their own', async () => {
      const w = await setup();
      const { write, answers } = await plan(w);
      const own = await write(w.tam, 'no', 'Working late');
      expect(own.status).toBe(200);
      expect(await answers()).toEqual([
        {
          memberId: w.tam.id,
          reply: 'no',
          note: 'Working late',
          setBy: null,
        },
      ]);
      // Chu is not in the show, so there is nothing to answer.
      expect((await write(w.chu, 'yes', '', w.chu)).status).toBe(403);
    });

    it('counts as their own word also when they write it in the list of answers', async () => {
      const w = await setup();
      const { write, own, back, answers } = await plan(w);
      await own(w.tam, 'no', 'Exam');
      const byChu = body(await write(w.tam, 'yes', '', w.chu));
      // Two taps, one change: the first undo takes back both.
      const late = body(await write(w.tam, 'late'));
      await write(w.tam, 'late', 'after my shift');
      expect((await back(w.tam, late)).status).toBe(200);
      expect(await answers()).toMatchObject([
        { reply: 'yes', setBy: w.chu.ref },
      ]);
      expect((await back(w.tam, byChu)).status).toBe(409);
    });
  });

  describe('free time for somebody else', () => {
    type Person = World['tam'];
    const instant = (day: number, time: string) =>
      zonedToInstant(
        addDaysYmd(todayYmd('Asia/Ho_Chi_Minh'), day),
        time,
        'Asia/Ho_Chi_Minh',
      ).toISOString();
    /** Hours of a day, counted from today. */
    const time = (day: number, from: string, to: string): TimeRangeDto => ({
      startsAt: instant(day, from),
      endsAt: instant(day, to),
    });
    const evening = (day: number) => time(day, '18:00', '21:00');
    const range = () =>
      `from=${instant(0, '00:00')}&to=${instant(14, '00:00')}`;
    const statusOf = async (sent: Promise<{ status: number }>) =>
      (await sent).status;

    function freeTimeIn(w: World) {
      const path = ({ id }: { id: string }) =>
        freeTimePath({ id, workspaceId: w.club.id });
      const read = async (of: { id: string }, by: Person) =>
        (await by.get(`${path(of)}?${range()}`)).body as FreeTimeDto;
      return {
        path,
        read,
        add: (by: Person, of: { id: string }, ...add: TimeRangeDto[]) =>
          changeFreeTime(by, path(of), { add }),
        move: (
          by: Person,
          of: { id: string },
          from: TimeRangeDto,
          to: TimeRangeDto,
        ) => changeFreeTime(by, path(of), { remove: [from], add: [to] }),
        remove: (by: Person, of: { id: string }, ...remove: TimeRangeDto[]) =>
          changeFreeTime(by, path(of), { remove }),
        help: async (of: Person) => (await read(of, of)).help,
        times: async (of: Person) =>
          (await read(of, of)).slots.map(({ startsAt, endsAt }) => ({
            startsAt,
            endsAt,
          })),
        agree: (by: Person, help: Pick<FreeTimeHelpDto, 'at'> | null) =>
          by.post(`${w.clubPath}/availability/agree`, { at: help?.at }),
        putBack: async (by: Person, of: { id: string }) => {
          const res = await by.post(`${path(of)}/put-back`);
          expect(res.status).toBe(200);
          return res.body as PutBackFreeTimeResultDto;
        },
        restore: (by: Person, of: { id: string }, undone: UndoInput) =>
          by.post(`${path(of)}/restore`, undone),
        onHome: async (of: Person) =>
          ((await of.get(`${w.clubPath}/home`)).body as HomeDto).freeTimeHelp,
      };
    }

    it('is filled in by a show admin, and the person reads who did it and which times', async () => {
      const w = await setup();
      const { add, read, help, onHome } = freeTimeIn(w);
      const published = jest.spyOn(hub, 'publish');
      const saved = await add(w.tam, w.linh, evening(1), evening(2));
      expect(saved.status).toBe(204);
      const told: FreeTimeHelpDto = {
        by: [w.tam.ref],
        at: expect.any(String) as string,
        added: [evening(1), evening(2)],
        removed: [],
      };
      expect(await help(w.linh)).toEqual(told);
      expect(await onHome(w.linh)).toEqual(told);
      expect((await read(w.linh, w.tam)).help).toEqual(told);
      expect(await onHome(w.tam)).toBeNull();
      const inShow = (await w.chu.get(`${w.showPath}/availability?${range()}`))
        .body as SpaceAvailabilityDto;
      const helped = inShow.members.filter((m) => m.help !== null);
      expect(helped).toMatchObject([{ memberId: w.linh.id, help: told }]);
      expect(published.mock.calls.map(([e]) => e)).toEqual([
        expect.objectContaining({
          entity: 'availability',
          ids: [w.linh.id],
          showIds: [w.show.id],
        }),
      ]);
      expect(await kinds(w.club.id)).toEqual([]);
    });

    it('can be taken away as well, and is as before once the same times are there again', async () => {
      const w = await setup();
      const { add, remove, help, times } = freeTimeIn(w);
      await add(w.linh, w.linh, evening(1), evening(2));
      expect(await help(w.linh)).toBeNull();
      expect((await remove(w.tam, w.linh, evening(1))).status).toBe(204);
      await add(w.tam, w.linh, evening(3));
      expect(await help(w.linh)).toMatchObject({
        by: [w.tam.ref],
        added: [evening(3)],
        removed: [evening(1)],
      });
      // Put back in two steps, by somebody else.
      await add(w.chu, w.linh, evening(1));
      await remove(w.chu, w.linh, evening(3));
      expect(await times(w.linh)).toEqual([evening(1), evening(2)]);
      expect(await help(w.linh)).toBeNull();
      expect(await prisma.freeTimeHelp.count()).toBe(0);
    });

    it('that is there already changes nothing', async () => {
      const w = await setup();
      const { add, help } = freeTimeIn(w);
      await add(w.linh, w.linh, evening(1));
      expect((await add(w.tam, w.linh, evening(1))).status).toBe(204);
      expect(await prisma.freeTimeHelp.count()).toBe(0);
      await add(w.tam, w.linh, evening(2));
      const before = await help(w.linh);
      await add(w.chu, w.linh, evening(2));
      expect(await help(w.linh)).toEqual(before);
    });

    it('names everybody who helped, the latest last', async () => {
      const w = await setup();
      const { add, help } = freeTimeIn(w);
      await add(w.tam, w.linh, evening(1));
      await add(w.chu, w.linh, evening(2));
      expect((await help(w.linh))?.by).toEqual([w.tam.ref, w.chu.ref]);
      await add(w.tam, w.linh, evening(3));
      expect((await help(w.linh))?.by).toEqual([w.chu.ref, w.tam.ref]);
    });

    it('is the word of the person where they change it, and stays help everywhere else', async () => {
      const w = await setup();
      const { add, move, help, onHome } = freeTimeIn(w);
      await add(w.tam, w.linh, evening(1), evening(2));
      await add(w.linh, w.linh, evening(5));
      expect(await help(w.linh)).toMatchObject({
        added: [evening(1), evening(2)],
      });
      const shorter = time(1, '19:00', '21:00');
      expect((await move(w.linh, w.linh, evening(1), shorter)).status).toBe(
        204,
      );
      expect(await help(w.linh)).toMatchObject({
        by: [w.tam.ref],
        added: [evening(2)],
        removed: [],
      });
      await move(w.linh, w.linh, evening(2), time(2, '18:00', '20:00'));
      expect(await onHome(w.linh)).toBeNull();
      expect(await prisma.freeTimeHelp.count()).toBe(0);
    });

    it('is the word of the person when they agree, but only to what they saw', async () => {
      const w = await setup();
      const { add, agree, help, times } = freeTimeIn(w);
      await add(w.tam, w.linh, evening(1));
      const seen = await help(w.linh);
      await add(w.tam, w.linh, evening(2));
      const newer = await help(w.linh);
      const published = jest.spyOn(hub, 'publish');
      expect((await agree(w.linh, seen)).status).toBe(204);
      expect(await help(w.linh)).toEqual(newer);
      expect(published).not.toHaveBeenCalled();
      expect((await agree(w.linh, newer)).status).toBe(204);
      expect(await help(w.linh)).toBeNull();
      expect(await times(w.linh)).toEqual([evening(1), evening(2)]);
      expect(published.mock.calls).toMatchObject([
        [{ entity: 'availability', ids: [w.linh.id], showIds: [w.show.id] }],
      ]);
      // From here on a helper changes the person's own word.
      await add(w.tam, w.linh, evening(3));
      expect((await help(w.linh))?.added).toEqual([evening(3)]);
    });

    it('is put back at once, whoever helped, and Undo brings it back with all names', async () => {
      const w = await setup();
      const { add, remove, help, times, putBack, restore } = freeTimeIn(w);
      // Joined, the first is longer than one request may be.
      await add(w.linh, w.linh, time(1, '06:00', '14:00'), evening(2));
      await add(w.tam, w.linh, time(1, '14:00', '23:30'), evening(3));
      await remove(w.chu, w.linh, evening(2));
      const said = [time(1, '06:00', '14:00'), evening(2)];
      const helped = [time(1, '06:00', '23:30'), evening(3)];
      const told = {
        by: [w.tam.ref, w.chu.ref],
        added: [time(1, '14:00', '23:30'), evening(3)],
        removed: [evening(2)],
      };
      expect(await help(w.linh)).toMatchObject(told);
      // The person, and somebody who has no part in it.
      for (const by of [w.linh, w.chu]) {
        const undone = await putBack(by, w.linh);
        expect(await times(w.linh)).toEqual(said);
        expect(await help(w.linh)).toBeNull();
        expect((await restore(by, w.linh, undone)).status).toBe(204);
        expect(await times(w.linh)).toEqual(helped);
        expect(await help(w.linh)).toMatchObject(told);
        expect((await restore(by, w.linh, undone)).status).toBe(404);
      }
      await putBack(w.linh, w.linh);
      expect(await times(w.linh)).toEqual(said);
    });

    it('comes back with Undo beside what was said in between, and without the name of somebody who has left', async () => {
      const w = await setup();
      const { add, help, times, putBack, restore } = freeTimeIn(w);
      await add(w.tam, w.linh, evening(1));
      await add(w.chu, w.linh, evening(2));
      const undone = await putBack(w.linh, w.linh);
      await add(w.linh, w.linh, evening(5));
      await w.tam.delete(`${w.clubPath}/members/${w.tam.id}`);
      expect((await restore(w.linh, w.linh, undone)).status).toBe(204);
      expect(await times(w.linh)).toEqual([1, 2, 5].map(evening));
      expect(await help(w.linh)).toMatchObject({
        by: [{ memberId: null, name: 'A former member' }, w.chu.ref],
        added: [evening(1), evening(2)],
      });
    });

    it('is not agreed to by anybody else', async () => {
      const w = await setup();
      const { add, agree, help } = freeTimeIn(w);
      await add(w.tam, w.linh, evening(1));
      const seen = await help(w.linh);
      for (const other of [w.tam, w.chu, w.duy])
        expect((await agree(other, seen)).status).toBe(204);
      expect(await help(w.linh)).toEqual(seen);
    });

    it('is open to club admins for everybody in the club, and to show admins for the people of a show that is not over', async () => {
      const w = await setup();
      const { path, add, move, remove } = freeTimeIn(w);
      const refused = '403 free-time/only-admins';
      const nobody = { id: randomUUID() };
      expect(await statusOf(add(w.tam, w.duy, evening(1)))).toBe(204);
      // Vi runs another show.
      expect(reasonOf(await add(w.tam, w.vi, evening(1)))).toBe(refused);
      expect(reasonOf(await add(w.vi, w.linh, evening(1)))).toBe(refused);
      expect(reasonOf(await add(w.linh, w.duy, evening(1)))).toBe(refused);
      // Whoever runs a show cannot find out who is in the club by trying ids.
      expect(reasonOf(await add(w.tam, nobody, evening(1)))).toBe(refused);
      expect(await statusOf(add(w.chu, nobody, evening(1)))).toBe(404);

      await add(w.linh, w.linh, evening(4));
      const tries = async () => [
        await w.tam.get(`${path(w.linh)}?${range()}`),
        await add(w.tam, w.linh, evening(5)),
        await move(w.tam, w.linh, evening(4), time(4, '18:00', '20:00')),
        await remove(w.tam, w.linh, evening(4)),
      ];
      const began = (hoursAgo: number) =>
        prisma.space.update({
          where: { id: w.show.id },
          data: { eventAt: new Date(Date.now() - hoursAgo * HOUR) },
        });
      await began(25);
      expect((await tries()).map(reasonOf)).toEqual(Array(4).fill(refused));
      expect(await statusOf(add(w.chu, w.linh, evening(1)))).toBe(204);
      await began(23);
      expect((await tries()).map((r) => r.status)).toEqual([
        200, 204, 204, 204,
      ]);
    });

    it('is refused as soon as the right is gone, and what was filled in stays', async () => {
      const w = await setup();
      const { add, help } = freeTimeIn(w);
      const role = (to: string) =>
        w.chu.patch(`${w.showPath}/members/${w.tam.id}`, { role: to });
      await add(w.tam, w.linh, evening(1));
      await add(w.tam, w.duy, evening(1));
      await role('member');
      expect((await add(w.tam, w.linh, evening(2))).status).toBe(403);
      await role('admin');
      await w.chu.delete(`${w.showPath}/members/${w.linh.id}`);
      expect((await add(w.tam, w.linh, evening(2))).status).toBe(403);
      expect((await w.chu.delete(w.showPath)).status).toBe(204);
      expect((await add(w.tam, w.duy, evening(2))).status).toBe(403);
      for (const person of [w.linh, w.duy])
        expect(await help(person)).toMatchObject({
          by: [w.tam.ref],
          added: [evening(1)],
        });
    });

    it('is filled in by a club admin for somebody in no show and for an invited person, who reads it after joining', async () => {
      const w = await setup();
      const { add } = freeTimeIn(w);
      await prisma.space.delete({ where: { id: w.show.id } });
      expect((await add(w.chu, w.linh, evening(1))).status).toBe(204);
      const invited = await prisma.member.create({
        data: { workspaceId: w.club.id, email: 'new@x.dev', capabilities: [] },
      });
      expect((await add(w.chu, invited, evening(1))).status).toBe(204);
      const user = await prisma.user.create({
        data: { email: 'new@x.dev', name: 'New' },
      });
      const token = await app.get(SessionsService).create(prisma, user.id);
      const theirs = http(app, `lossify_sid=${token}`);
      const joined = await theirs.post(
        `/api/me/invitations/${invited.id}/accept`,
      );
      expect(joined.status).toBe(200);
      const home = (await theirs.get(`${w.clubPath}/home`)).body as HomeDto;
      expect(home.freeTimeHelp).toMatchObject({
        by: [w.chu.ref],
        added: [evening(1)],
      });
    });

    it('stays help when the helpers leave the club: once "a former member", never the word of the person', async () => {
      const w = await setup();
      const { add, help, onHome } = freeTimeIn(w);
      await w.chu.patch(`${w.clubPath}/members/${w.hoa.id}`, { role: 'admin' });
      await add(w.tam, w.linh, evening(1));
      await add(w.chu, w.linh, evening(2));
      await add(w.hoa, w.linh, evening(3));
      const former = { memberId: null, name: 'A former member' };
      await w.tam.delete(`${w.clubPath}/members/${w.tam.id}`);
      expect((await help(w.linh))?.by).toEqual([former, w.chu.ref, w.hoa.ref]);
      await w.chu.delete(`${w.clubPath}/members/${w.hoa.id}`);
      expect(await onHome(w.linh)).toMatchObject({
        by: [w.chu.ref, former],
        added: [evening(1), evening(2), evening(3)],
      });
    });

    it('goes with the person when they leave the club', async () => {
      const w = await setup();
      const { add } = freeTimeIn(w);
      await add(w.tam, w.linh, evening(1));
      await add(w.chu, w.duy, evening(1));
      await w.linh.delete(`${w.clubPath}/members/${w.linh.id}`);
      const rows = await prisma.freeTimeHelp.findMany();
      expect(rows.map((r) => r.memberId)).toEqual([w.duy.id]);
    });

    it('loses nothing when both change it at the same time', async () => {
      const w = await setup();
      const { add, help, times } = freeTimeIn(w);
      const days = [1, 2, 3, 4, 5, 6];
      const all = await Promise.all(
        days.map((day) => add(day % 2 ? w.linh : w.tam, w.linh, evening(day))),
      );
      expect(all.map((r) => r.status)).toEqual(days.map(() => 204));
      expect(await times(w.linh)).toEqual(days.map(evening));
      expect(await help(w.linh)).toMatchObject({
        by: [w.tam.ref],
        added: [evening(2), evening(4), evening(6)],
        removed: [],
      });
    });

    it('is not written by somebody who left while it was on its way', async () => {
      const w = await setup();
      const { add } = freeTimeIn(w);
      const start = prisma.$transaction.bind(prisma) as (
        run: unknown,
      ) => Promise<never>;
      jest.spyOn(prisma, '$transaction').mockImplementationOnce(async (run) => {
        await prisma.member.delete({ where: { id: w.tam.id } });
        return start(run);
      });
      expect((await add(w.tam, w.linh, evening(1))).status).toBe(404);
      expect(await prisma.freeTimeHelp.count()).toBe(0);
      expect(await prisma.availabilitySlot.count()).toBe(0);
    });

    it('is one hour of an evening corrected by the person, and the rest of it stays help', async () => {
      const w = await setup();
      const { add, remove, help, times, putBack, restore } = freeTimeIn(w);
      await add(w.linh, w.linh, time(1, '13:00', '18:00'));
      await add(w.tam, w.linh, time(1, '18:00', '22:00'));
      await remove(w.linh, w.linh, time(1, '19:00', '20:00'));
      const left = [time(1, '18:00', '19:00'), time(1, '20:00', '22:00')];
      expect(await help(w.linh)).toMatchObject({
        by: [w.tam.ref],
        added: left,
        removed: [],
      });
      const now = [time(1, '13:00', '19:00'), left[1]];
      expect(await times(w.linh)).toEqual(now);
      // Their own hours stay, also the one that they took out themselves.
      const undone = await putBack(w.linh, w.linh);
      expect(await times(w.linh)).toEqual([time(1, '13:00', '18:00')]);
      expect((await restore(w.linh, w.linh, undone)).status).toBe(204);
      expect(await times(w.linh)).toEqual(now);
      expect((await help(w.linh))?.added).toEqual(left);
    });

    it('loses nothing when both change the same evening at the same time, hour by hour', async () => {
      const w = await setup();
      const { add, remove, help, times } = freeTimeIn(w);
      const hour = (day: number, n: number) =>
        time(day, `${n}:00`, `${n + 1}:00`);
      const days = [1, 2, 3];
      await add(w.linh, w.linh, ...days.map((d) => time(d, '16:00', '22:00')));
      // The person takes out the even hours and the helper the odd ones, each hour a request of its own.
      const all = await Promise.all(
        days.flatMap((day) =>
          [16, 18, 19, 20, 21].map((n) =>
            remove(n % 2 === 0 ? w.linh : w.tam, w.linh, hour(day, n)),
          ),
        ),
      );
      expect(all.every((r) => r.status === 204)).toBe(true);
      expect(await times(w.linh)).toEqual(days.map((day) => hour(day, 17)));
      expect(await help(w.linh)).toMatchObject({
        by: [w.tam.ref],
        added: [],
        removed: days.flatMap((day) => [hour(day, 19), hour(day, 21)]),
      });
    });

    it('is not about what is over: that nobody changes any more', async () => {
      const w = await setup();
      const { add, move, remove } = freeTimeIn(w);
      const over = time(-7, '18:00', '21:00');
      await prisma.availabilitySlot.create({
        data: { memberId: w.linh.id, ...over },
      });
      for (const by of [w.linh, w.tam, w.chu])
        for (const tried of [
          await add(by, w.linh, over),
          await remove(by, w.linh, over),
          await move(by, w.linh, over, evening(1)),
        ])
          expect(tried.body).toMatchObject({ code: 'slot/in-past' });
      expect(await prisma.availabilitySlot.findMany()).toMatchObject([
        { startsAt: new Date(over.startsAt), endsAt: new Date(over.endsAt) },
      ]);
      expect(await prisma.freeTimeHelp.count()).toBe(0);
    });

    it('keeps no more of what the person had said than they can have, however often it is taken away', async () => {
      const w = await setup();
      const { add, help } = freeTimeIn(w);
      const said = Array.from({ length: LIMITS.slotsPerPerson }, (_, i) => ({
        start: Date.now() + (24 + i) * HOUR,
        end: Date.now() + (24 + i) * HOUR + HOUR / 2,
      }));
      await prisma.freeTimeHelp.create({
        data: {
          memberId: w.linh.id,
          writers: [w.tam.ref],
          before: said,
          at: new Date(),
        },
      });
      const more = await add(w.linh, w.linh, time(20, '18:00', '21:00'));
      expect(reasonOf(more)).toBe('409 free-time/max');
      expect(await prisma.availabilitySlot.count()).toBe(0);
      // Marking again what was taken away is always possible.
      const again = said.slice(0, 2).map(({ start, end }) => ({
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(end).toISOString(),
      }));
      expect((await add(w.linh, w.linh, ...again)).status).toBe(204);
      expect((await help(w.linh))?.removed).toHaveLength(said.length - 2);
    });

    it('has the limit of one person, said so that it fits whoever reads it', async () => {
      const w = await setup();
      const { add } = freeTimeIn(w);
      await prisma.availabilitySlot.createMany({
        data: Array.from({ length: LIMITS.slotsPerPerson }, (_, i) => ({
          memberId: w.linh.id,
          startsAt: new Date(Date.now() + (10 + i) * DAY),
          endsAt: new Date(Date.now() + (10 + i) * DAY + HOUR),
        })),
      });
      const full = await add(w.tam, w.linh, evening(1));
      expect(full.status).toBe(409);
      expect(full.body).toMatchObject({
        reason: 'free-time/max',
        detail: `One person can have up to ${LIMITS.slotsPerPerson} free times. Remove some, or mark fewer and longer ones.`,
      });
      expect(await prisma.freeTimeHelp.count()).toBe(0);
    });
  });
});
