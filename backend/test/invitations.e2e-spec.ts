import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { RequestContext } from '../src/common/request-context';
import { UndoMemory } from '../src/common/undo-memory';
import { LIMITS } from '../src/contracts/api';
import type {
  AddMembersResultDto,
  InvitationDto,
  MeDto,
  MemberDto,
  MembershipDto,
  ProblemDto,
  SpaceMemberDto,
  TakeBackResultDto,
} from '../src/contracts/api';
import { DAY } from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import { AccountCleanupService } from '../src/modules/identity/account-cleanup.service';
import { SessionsService } from '../src/modules/identity/sessions.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { InvitationsService } from '../src/modules/workspaces/invitations.service';
import { MembersService } from '../src/modules/workspaces/members.service';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http } from './helpers/http';
import { createTestApp } from './helpers/test-app';

/** A club adds an address, and the person with that address decides. */
describe('invitations by email (e2e)', () => {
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
  async function as(name: string) {
    const email = `${name.toLowerCase()}@x.dev`;
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name, avatarUrl: `https://pictures.test/${name}` },
    });
    const token = await app.get(SessionsService).create(prisma, user.id);
    const client = http(app, `lossify_sid=${token}`);
    const me = async () => (await client.get('/api/me')).body as MeDto;
    return Object.assign(client, { user, me });
  }
  type Person = Awaited<ReturnType<typeof as>>;
  const contextOf = ({ user }: Person): RequestContext => ({
    viewer: {
      userId: user.id,
      email: user.email,
      name: user.name,
      sessionId: '',
    },
    traceId: '',
  });

  /** Mai is the admin of a club. */
  async function setup(clubName = 'Club A', admin = 'Mai') {
    const { id } = await createClub(prisma, clubName);
    const { member } = await addPerson(prisma, id, {
      email: `${admin.toLowerCase()}@x.dev`,
      name: admin,
      role: 'admin',
    });
    const mai = await as(admin);
    const path = `/api/workspaces/${id}`;
    const invite = async (...emails: string[]) => {
      const res = await mai.post(`${path}/members`, { emails });
      expect(res.status).toBe(201);
      return res.body as AddMembersResultDto;
    };
    return { id, path, mai, member, invite };
  }
  const answer = (id: string) => `/api/me/invitations/${id}`;
  const history = async (workspaceId: string) =>
    (
      await prisma.clubEvent.findMany({
        where: { workspaceId },
        orderBy: { id: 'asc' },
      })
    ).map(({ actorName, kind, via }) =>
      [actorName, kind, via].filter(Boolean).join(' '),
    );
  /** The waiting person is in a show, sings one song there and may run it. */
  async function giveWork(workspaceId: string, memberId: string) {
    const show = await createShow(prisma, workspaceId, { admins: [memberId] });
    const song = await prisma.spaceSong.create({
      data: {
        spaceId: show.id,
        title: 'Song',
        dedupeKey: 'song',
        parts: [{ id: randomUUID(), name: 'Vocals', memberIds: [memberId] }],
      },
    });
    const onSong = async () => {
      const { parts } = await prisma.spaceSong.findUniqueOrThrow({
        where: { id: song.id },
      });
      return (parts as { memberIds: string[] }[])[0].memberIds;
    };
    return { show, onSong };
  }

  it('gives the club the same answer whether or not the address has an account', async () => {
    const nam = await as('Nam');
    const { id, path, mai, invite } = await setup();
    const { added, skipped } = await invite('nam@x.dev', 'nobody@x.dev');
    const [withAccount, without] = added;
    expect({ ...withAccount, id: '', name: '', email: '' }).toEqual({
      ...without,
      id: '',
      name: '',
      email: '',
    });
    expect(withAccount).toMatchObject({
      name: 'nam',
      status: 'invited',
      avatarUrl: null,
    });
    expect(skipped).toEqual([]);
    expect(
      await prisma.member.count({ where: { workspaceId: id, userId: null } }),
    ).toBe(2);

    // Nor does it learn anything when they sign in and look at the invitation.
    await http(app).post('/api/auth/google', { credential: 'good:nam@x.dev' });
    expect((await nam.me()).memberships).toEqual([]);
    const list = await mai.get(`${path}/members`);
    expect(list.text).not.toContain('pictures.test');
    expect(list.text).not.toContain('"Nam"');
    // A second time they are on the list already, both in the same way.
    const again = await invite('nam@x.dev', 'nobody@x.dev');
    expect(again.added).toEqual([]);
    expect(new Set(again.skipped.map((s) => s.reason)).size).toBe(1);
  });

  it('tells whoever runs a show, and nobody else, who has not accepted yet', async () => {
    const { id, member, mai, invite } = await setup();
    const { member: other } = await addPerson(prisma, id, {
      email: 'linh@x.dev',
    });
    const linh = await as('Linh');
    const { added } = await invite('nam@x.dev');
    const { show } = await giveWork(id, added[0].id);
    const people = `/api/spaces/${show.id}/members`;
    await mai.post(people, { memberIds: [member.id, other.id] });
    const waiting = async (who: Person) =>
      ((await who.get(people)).body as SpaceMemberDto[])
        .filter((m) => m.isInvited)
        .map((m) => m.memberId);
    expect(await waiting(mai)).toEqual([added[0].id]);
    expect(await waiting(linh)).toEqual([]);
    const nam = await as('Nam');
    await nam.post(`${answer(added[0].id)}/accept`);
    expect(await waiting(mai)).toEqual([]);
  });

  it('never looks for an account: adding an address asks the database the same either way', async () => {
    const nam = await as('Nam');
    const { invite } = await setup();
    const driver = jest.requireActual<{
      prototype: { prepare: (sql: string) => unknown };
    }>('better-sqlite3');
    const prepare = jest.spyOn(driver.prototype, 'prepare');
    const queriesFor = async (email: string) => {
      prepare.mockClear();
      expect((await invite(email)).added).toHaveLength(1);
      return prepare.mock.calls.map(([sql]) => sql);
    };
    const withAccount = await queriesFor(nam.user.email);
    expect(withAccount.some((sql) => sql.startsWith('INSERT'))).toBe(true);
    expect(await queriesFor('nobody@x.dev')).toEqual(withAccount);
    // Neither by the address nor by anything else about them: only whoever is signed in and whoever invites.
    const aboutUsers = withAccount.filter((sql) => sql.includes('`User`'));
    expect(aboutUsers.filter((sql) => /WHERE.*`email`/.test(sql))).toEqual([]);
  });

  it('shows the person who asks, right after signing in', async () => {
    const { invite } = await setup();
    const { added } = await invite('nam@x.dev', 'hoa@x.dev');
    const signedIn = await http(app).post('/api/auth/google', {
      credential: 'good:nam@x.dev',
    });
    const me = signedIn.body as MeDto;
    expect(me.memberships).toEqual([]);
    expect(me.canStartClub).toBe(true);
    expect(me.invitations).toEqual([
      { id: added[0].id, workspaceName: 'Club A', invitedByName: 'Mai' },
    ]);
  });

  it('names nobody when it is not known who asked, or when they have left', async () => {
    const { id, mai, member, path } = await setup();
    const linh = await addPerson(prisma, id, {
      email: 'linh@x.dev',
      role: 'admin',
    });
    await (await as('Linh')).post(`${path}/members`, { emails: ['nam@x.dev'] });
    const nam = await as('Nam');
    expect((await nam.me()).invitations[0].invitedByName).toBe('linh');
    await mai.delete(`${path}/members/${linh.member.id}`);
    expect((await nam.me()).invitations[0].invitedByName).toBeNull();
    expect(member.role).toBe('admin');
  });

  describe('yes', () => {
    it('makes them a member, with the shows and parts they were given meanwhile', async () => {
      const { id, path, mai, invite } = await setup();
      const { added } = await invite('nam@x.dev');
      const { show, onSong } = await giveWork(id, added[0].id);
      const nam = await as('Nam');
      const published = jest.spyOn(hub, 'publish');

      const res = await nam.post(`${answer(added[0].id)}/accept`);
      expect(res.status).toBe(200);
      const membership = res.body as MembershipDto;
      expect(membership).toMatchObject({
        memberId: added[0].id,
        workspaceId: id,
        workspaceName: 'Club A',
        role: 'member',
      });
      expect(await nam.me()).toMatchObject({
        memberships: [membership],
        invitations: [],
        canStartClub: false,
      });
      expect(await onSong()).toEqual([added[0].id]);
      expect(await prisma.spaceMember.count()).toBe(1);
      expect(published.mock.calls).toEqual([
        [
          expect.objectContaining({
            workspaceId: id,
            entity: 'members',
            action: 'created',
            ids: [added[0].id],
          }),
        ],
        // The others in the show see their name and picture now.
        [
          expect.objectContaining({
            workspaceId: id,
            spaceId: show.id,
            entity: 'space-members',
            action: 'updated',
          }),
        ],
      ]);
      expect(await history(id)).toEqual([
        'Mai members-added',
        'Nam member-joined email',
      ]);
      const list = await mai.get(`${path}/members`);
      expect(list.text).toContain('"Nam"');
      const row = await prisma.member.findUniqueOrThrow({
        where: { id: added[0].id },
      });
      expect(row.invitedById).toBeNull();
      expect(row.joinedAt).toBeInstanceOf(Date);
    });

    it('said twice is one yes', async () => {
      const { id, invite } = await setup();
      const { added } = await invite('nam@x.dev');
      const nam = contextOf(await as('Nam'));
      const accept = () => app.get(InvitationsService).accept(nam, added[0].id);
      const [first, second] = await Promise.all([accept(), accept()]);
      expect(second).toEqual(first);
      expect(await history(id)).toHaveLength(2);
    });

    it('works for somebody who is in another club, and they stay in both', async () => {
      const first = await setup();
      const second = await setup('Club B', 'Tam');
      const { added } = await second.invite('mai@x.dev');
      const before = await first.mai.me();
      expect(before.memberships).toHaveLength(1);
      expect(before.invitations.map((i) => i.workspaceName)).toEqual([
        'Club B',
      ]);
      await first.mai.post(`${answer(added[0].id)}/accept`);
      const after = await first.mai.me();
      expect(after.memberships.map((m) => m.workspaceName).sort()).toEqual([
        'Club A',
        'Club B',
      ]);
      expect(after.invitations).toEqual([]);
    });

    it('through the invite link takes the same place, and the invitation is gone', async () => {
      const { id, path, mai, invite } = await setup();
      const { added } = await invite('nam@x.dev');
      const { show } = await giveWork(id, added[0].id);
      const { code } = (await mai.post(`${path}/invite-link`)).body as {
        code: string;
      };
      const nam = await as('Nam');
      const published = jest.spyOn(hub, 'publish');
      const joined = (await nam.post(`/api/join/${code}`))
        .body as MembershipDto;
      expect(joined.memberId).toBe(added[0].id);
      expect(
        published.mock.calls.map(([e]) => [e.entity, e.action, e.spaceId]),
      ).toEqual([
        ['members', 'created', undefined],
        ['space-members', 'updated', show.id],
      ]);
      expect((await nam.me()).invitations).toEqual([]);
    });
  });

  describe('no', () => {
    it('takes them off the list, the shows and the songs, and tells nobody', async () => {
      const { id, invite } = await setup();
      const { added } = await invite('nam@x.dev');
      const { show, onSong } = await giveWork(id, added[0].id);
      const nam = await as('Nam');
      const published = jest.spyOn(hub, 'publish');

      expect((await nam.delete(answer(added[0].id))).status).toBe(204);
      expect(await nam.me()).toMatchObject({
        memberships: [],
        invitations: [],
        canStartClub: true,
      });
      expect(await prisma.member.count({ where: { workspaceId: id } })).toBe(1);
      expect(await prisma.spaceMember.count()).toBe(0);
      expect(await onSong()).toEqual([]);
      // Open pages load again, but there is no line about it.
      expect(
        published.mock.calls.map(([e]) => [e.entity, e.action, e.spaceId]),
      ).toEqual([
        ['members', 'deleted', undefined],
        ['space-members', 'deleted', show.id],
        ['songs', 'changed', show.id],
      ]);
      expect(await history(id)).toEqual(['Mai members-added']);

      // The answer is given, and the club can still ask again.
      expect((await nam.delete(answer(added[0].id))).status).toBe(404);
      expect((await nam.post(`${answer(added[0].id)}/accept`)).status).toBe(
        404,
      );
      expect((await invite('nam@x.dev')).added).toHaveLength(1);
    });

    it('also ends the undo of a show that took them out before', async () => {
      const { id, mai, invite } = await setup();
      const { added } = await invite('nam@x.dev');
      const { show } = await giveWork(id, added[0].id);
      const undo = app.get(UndoMemory);
      const size = undo.size;
      await mai.delete(`/api/spaces/${show.id}/members/${added[0].id}`);
      expect(undo.size).toBe(size + 1);
      await (await as('Nam')).delete(answer(added[0].id));
      expect(undo.size).toBe(size);
    });

    it('from the only person of a club made on the server deletes the club', async () => {
      const club = await createClub(prisma, 'New club');
      const boss = await prisma.member.create({
        data: {
          workspaceId: club.id,
          email: 'boss@x.dev',
          role: 'admin',
          capabilities: [],
        },
      });
      const person = await as('Boss');
      expect((await person.me()).invitations).toEqual([
        { id: boss.id, workspaceName: 'New club', invitedByName: null },
      ]);
      expect((await person.delete(answer(boss.id))).status).toBe(204);
      expect(await prisma.workspace.count()).toBe(0);
    });
  });

  it('belongs to one address: nobody else can see or answer it', async () => {
    const { mai, path, invite } = await setup();
    const { added } = await invite('nam@x.dev');
    const hoa = await as('Hoa');
    for (const person of [hoa, mai]) {
      expect((await person.me()).invitations).toEqual([]);
      const yes = await person.post(`${answer(added[0].id)}/accept`);
      const no = await person.delete(answer(added[0].id));
      expect([yes.status, no.status]).toEqual([404, 404]);
      expect((yes.body as ProblemDto).detail).toBe(
        "This invitation isn't open any more.",
      );
    }
    // The club took it back.
    await mai.delete(`${path}/members/${added[0].id}`);
    const nam = await as('Nam');
    expect((await nam.me()).invitations).toEqual([]);
    expect((await nam.post(`${answer(added[0].id)}/accept`)).status).toBe(404);
  });

  it('is not shown for a club they are in already', async () => {
    const { mai, invite } = await setup();
    await prisma.user.update({
      where: { id: mai.user.id },
      data: { email: 'mai.new@x.dev' },
    });
    const { added } = await invite('mai.new@x.dev');
    expect((await mai.me()).invitations).toEqual([]);
    expect((await mai.post(`${answer(added[0].id)}/accept`)).status).toBe(404);
  });

  it('shows the newest few of very many, and the next ones after an answer', async () => {
    const nam = await as('Nam');
    const count = LIMITS.invitationsAtOnce + 2;
    for (let i = 0; i < count; i++) {
      const club = await createClub(prisma, `Club ${i}`);
      await prisma.member.create({
        data: { workspaceId: club.id, email: 'nam@x.dev', capabilities: [] },
      });
    }
    const names = (all: InvitationDto[]) => all.map((i) => i.workspaceName);
    const { invitations } = await nam.me();
    expect(names(invitations)).toHaveLength(LIMITS.invitationsAtOnce);
    expect(names(invitations)[0]).toBe(`Club ${count - 1}`);
    await nam.delete(answer(invitations[0].id));
    const next = names((await nam.me()).invitations);
    expect(next).toHaveLength(LIMITS.invitationsAtOnce);
    expect(next.at(-1)).toBe('Club 1');
  });

  it('cannot be sent again and again by a script', async () => {
    const { mai, path } = await setup();
    const add = () => mai.post(`${path}/members`, { emails: ['nam@x.dev'] });
    for (let i = 0; i < 60; i++) expect((await add()).status).toBe(201);
    const stopped = await add();
    expect(stopped.status).toBe(429);
    expect((stopped.body as ProblemDto).detail).toMatch(
      /^Too many attempts\. Try again in \d+ minutes\.$/,
    );
  });

  describe('taken back by a club admin', () => {
    it('many at once: one line, off the shows, and whoever has joined stays', async () => {
      const { id, path, mai, invite } = await setup();
      const { added } = await invite('a@x.dev', 'b@x.dev', 'nam@x.dev');
      const { show, onSong } = await giveWork(id, added[0].id);
      await (await as('Nam')).post(`${answer(added[2].id)}/accept`);
      const published = jest.spyOn(hub, 'publish');

      const res = await mai.post(`${path}/invitations/take-back`, {
        memberIds: [...added.map((m) => m.id), randomUUID()],
      });
      expect(res.status).toBe(200);
      const { takenBackIds } = res.body as TakeBackResultDto;
      expect(takenBackIds.sort()).toEqual([added[0].id, added[1].id].sort());
      const left = await prisma.member.findMany({ where: { workspaceId: id } });
      expect(left.map((m) => m.email).sort()).toEqual([
        'mai@x.dev',
        'nam@x.dev',
      ]);
      expect(await onSong()).toEqual([]);
      expect(
        published.mock.calls.map(([e]) => [e.entity, e.action, e.spaceId]),
      ).toEqual([
        ['members', 'deleted', undefined],
        ['space-members', 'deleted', show.id],
        ['songs', 'changed', show.id],
      ]);
      const last = await prisma.clubEvent.findFirstOrThrow({
        where: { workspaceId: id },
        orderBy: { id: 'desc' },
      });
      expect(last).toMatchObject({ kind: 'invitations-taken-back', count: 2 });

      // Nobody of them is waiting any more: nothing happens, and nothing is written.
      const again = await mai.post(`${path}/invitations/take-back`, {
        memberIds: added.map((m) => m.id),
      });
      expect(again.body).toEqual({ takenBackIds: [] });
      expect(await history(id)).toHaveLength(3);
      expect(
        (await mai.post(`${path}/invitations/take-back`, { memberIds: [] }))
          .status,
      ).toBe(422);
    });

    it('also ends an undo: nobody comes back into a show without being in the club', async () => {
      const { id, path, mai, invite } = await setup();
      const { added } = await invite('nam@x.dev');
      const memberId = added[0].id;
      const show = await createShow(prisma, id, { members: [memberId] });
      const undo = app.get(UndoMemory);
      const size = undo.size;
      await mai.delete(`/api/spaces/${show.id}/members/${memberId}`);
      expect(undo.size).toBe(size + 1);
      const gone = await mai.post(`${path}/invitations/take-back`, {
        memberIds: [memberId],
      });
      expect(gone.body).toEqual({ takenBackIds: [memberId] });
      expect(undo.size).toBe(size);
    });

    it('one after another adds up to one line, and never uses up the lines of a day', async () => {
      const { id, path, mai, invite } = await setup();
      const { added } = await invite('a@x.dev', 'b@x.dev', 'c@x.dev');
      const lines = Array.from({ length: 300 }, () => ({
        workspaceId: id,
        kind: 'club-renamed',
        actorId: mai.user.id,
        actorName: 'Mai',
        createdAt: new Date(Date.now() - DAY / 2),
      }));
      await prisma.clubEvent.createMany({ data: lines });
      for (const { id: memberId } of added)
        expect((await mai.delete(`${path}/members/${memberId}`)).status).toBe(
          204,
        );
      expect(
        await prisma.clubEvent.findMany({
          where: { workspaceId: id, kind: 'invitations-taken-back' },
          select: { count: true },
        }),
      ).toEqual([{ count: 3 }]);
    });

    it('tells club admins who added an address, until the person joins', async () => {
      const { id, path, mai, member, invite } = await setup();
      const { added } = await invite('nam@x.dev');
      const inviter = async () => {
        const list = (await mai.get(`${path}/members`)).body as MemberDto[];
        const row = list.find((m) => m.id === added[0].id);
        return [row?.invitedById, row?.invitedByName];
      };
      expect(added[0].invitedByName).toBe('Mai');
      expect(await inviter()).toEqual([member.id, 'Mai']);
      await addPerson(prisma, id, { email: 'tam@x.dev' });
      const tam = await as('Tam');
      await createShow(prisma, id, {
        admins: [
          (
            await prisma.member.findFirstOrThrow({
              where: { userId: tam.user.id },
            })
          ).id,
        ],
      });
      const seen = (await tam.get(`${path}/members`)).body as MemberDto[];
      expect(seen.map((m) => m.invitedByName)).toEqual([null, null, null]);
      expect(seen.map((m) => m.invitedById)).toEqual([null, null, null]);
      await (await as('Nam')).post(`${answer(added[0].id)}/accept`);
      expect(await inviter()).toEqual([null, null]);
    });
  });

  it.each(['is removed', 'leaves'])(
    'is one to an ordinary member once the admin who sent it %s',
    async (how) => {
      const { id, path, mai, invite } = await setup();
      const linh = await addPerson(prisma, id, {
        email: 'linh@x.dev',
        role: 'admin',
      });
      const show = await createShow(prisma, id, { admins: [linh.member.id] });
      const asLinh = await as('Linh');
      const { added } = (
        await asLinh.post(`${path}/members`, { emails: ['linh.2@x.dev'] })
      ).body as AddMembersResultDto;
      const [second] = added;
      const [boss] = (await invite('boss@x.dev')).added;
      const makeAdmin = async (memberId: string) => {
        const people = `/api/spaces/${show.id}/members`;
        const role = { role: 'admin' };
        await asLinh.post(people, { memberIds: [memberId] });
        for (const base of [people, `${path}/members`])
          expect((await asLinh.patch(`${base}/${memberId}`, role)).status).toBe(
            200,
          );
      };
      await makeAdmin(second.id);
      await makeAdmin(boss.id);

      const published = jest.spyOn(hub, 'publish');
      const by = how === 'leaves' ? asLinh : mai;
      expect(
        (await by.delete(`${path}/members/${linh.member.id}`)).status,
      ).toBe(204);
      expect(published).toHaveBeenCalledWith(
        expect.objectContaining({
          entity: 'space-members',
          spaceId: show.id,
        }),
      );
      const joined = await (
        await as('Linh.2')
      ).post(`${answer(second.id)}/accept`);
      expect(joined.body).toMatchObject({
        role: 'member',
        managesShows: false,
      });
      // Whoever Mai invited is what the club made them.
      const other = await (await as('Boss')).post(`${answer(boss.id)}/accept`);
      expect(other.body).toMatchObject({ role: 'admin' });
      const inShow = await prisma.spaceMember.findMany({
        where: { spaceId: show.id, role: 'admin' },
      });
      expect(inShow.map((m) => m.memberId)).toEqual([boss.id]);
    },
  );

  /** Linh runs the show and is a club admin, or not. They invited somebody and made them an admin of all that they could. */
  async function invitedByLinh(role: 'admin' | 'member') {
    const { id, path, mai } = await setup();
    await prisma.workspace.update({
      where: { id },
      data: { showAdminsInvite: true },
    });
    const { member: linh } = await addPerson(prisma, id, {
      email: 'linh@x.dev',
      role,
    });
    const [run, other] = [
      await createShow(prisma, id, { admins: [linh.id] }),
      await createShow(prisma, id),
    ];
    const asLinh = await as('Linh');
    const { added } = (
      await asLinh.post(`${path}/members`, { emails: ['linh.2@x.dev'] })
    ).body as AddMembersResultDto;
    const second = added[0].id;
    const canAdd = role === 'admin' ? [run, other] : [run];
    for (const show of canAdd) {
      const people = `/api/spaces/${show.id}/members`;
      await asLinh.post(people, { memberIds: [second] });
      const made = await asLinh.patch(`${people}/${second}`, { role: 'admin' });
      expect(made.status).toBe(200);
    }
    if (role === 'admin')
      await asLinh.patch(`${path}/members/${second}`, { role: 'admin' });
    /** Where the invited person is an admin now. */
    const adminOf = async () => {
      const row = await prisma.member.findUniqueOrThrow({
        where: { id: second },
        include: { spaces: { where: { role: 'admin' } } },
      });
      return {
        club: row.role === 'admin',
        shows: row.spaces.map((s) => s.spaceId),
      };
    };
    return { path, mai, asLinh, linh, run, other, second, adminOf };
  }

  it('is one to an ordinary member too once the club admin who sent it is none any more, except in shows they still run', async () => {
    const w = await invitedByLinh('admin');
    expect((await w.adminOf()).club).toBe(true);
    expect((await w.adminOf()).shows).toHaveLength(2);
    const published = jest.spyOn(hub, 'publish');
    const person = `${w.path}/members/${w.linh.id}`;
    expect((await w.mai.patch(person, { role: 'member' })).status).toBe(200);
    expect(await w.adminOf()).toEqual({ club: false, shows: [w.run.id] });
    expect(published).toHaveBeenCalledWith(
      expect.objectContaining({
        entity: 'space-members',
        spaceId: w.other.id,
      }),
    );
  });

  it.each(['loses the role', 'is taken out of the show'])(
    'runs a show no more once the show admin who sent it %s',
    async (how) => {
      const w = await invitedByLinh('member');
      expect(await w.adminOf()).toEqual({ club: false, shows: [w.run.id] });
      const person = `/api/spaces/${w.run.id}/members/${w.linh.id}`;
      const res = await (how === 'loses the role'
        ? w.mai.patch(person, { role: 'member' })
        : w.mai.delete(person));
      expect(res.status).toBe(200);
      expect(await w.adminOf()).toEqual({ club: false, shows: [] });
    },
  );

  it('keeps the show when whoever sent it hands it over, or is a club admin anyway', async () => {
    const own = await invitedByLinh('member');
    const inShow = `/api/spaces/${own.run.id}/members/${own.linh.id}`;
    const gaveUp = await own.asLinh.patch(inShow, { role: 'member' });
    expect(gaveUp.status).toBe(200);
    expect((await own.adminOf()).shows).toEqual([own.run.id]);

    await resetDb(prisma);
    const boss = await invitedByLinh('admin');
    await boss.mai.delete(`/api/spaces/${boss.run.id}/members/${boss.linh.id}`);
    expect((await boss.adminOf()).shows).toHaveLength(2);
  });

  it('is answered once when the club takes it back at the same moment', async () => {
    const { id, mai, invite } = await setup();
    const { added } = await invite('nam@x.dev');
    const nam = contextOf(await as('Nam'));
    const [yes, removed] = await Promise.allSettled([
      app.get(InvitationsService).accept(nam, added[0].id),
      app.get(MembersService).remove(contextOf(mai), id, added[0].id),
    ]);
    expect(removed.status).toBe('fulfilled');
    if (yes.status === 'rejected')
      expect(yes.reason).toMatchObject({ code: 'common/not-found' });
    expect(await prisma.member.count({ where: { workspaceId: id } })).toBe(1);
  });

  it('is deleted after 90 days without an answer, unless they are in a show', async () => {
    const { id, invite } = await setup();
    const { added } = await invite('old@x.dev', 'planned@x.dev', 'new@x.dev');
    await giveWork(id, added[1].id);
    const waiting = await createClub(prisma, 'Waits for its first admin');
    await prisma.member.create({
      data: {
        workspaceId: waiting.id,
        email: 'boss@x.dev',
        role: 'admin',
        capabilities: [],
        createdAt: new Date(Date.now() - 91 * DAY),
      },
    });
    await prisma.member.updateMany({
      where: { id: { in: [added[0].id, added[1].id] } },
      data: { createdAt: new Date(Date.now() - 91 * DAY) },
    });
    await app.get(AccountCleanupService).purge();
    const left = await prisma.member.findMany({
      where: { userId: null },
      select: { email: true },
      orderBy: { email: 'asc' },
    });
    expect(left.map((m) => m.email)).toEqual([
      'boss@x.dev',
      'new@x.dev',
      'planned@x.dev',
    ]);
  });
});
