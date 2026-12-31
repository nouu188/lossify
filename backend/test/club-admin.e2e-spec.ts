/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment -- supertest response bodies are untyped JSON */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { asJson } from '../src/common/json-columns';
import type { RequestContext } from '../src/common/request-context';
import { ENV } from '../src/config/env';
import type { Env } from '../src/config/env';
import {
  CLUB_EVENT_GROUPS,
  DEFAULT_PARTS,
  HISTORY,
} from '../src/contracts/api';
import type {
  AddMembersResultDto,
  ClubEventDto,
  ClubHistoryDto,
  MembershipDto,
  NamedPartsDto,
  SpaceDto,
} from '../src/contracts/api';
import { DAY, HOUR, gearKey } from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import { AiSettingsService } from '../src/modules/ai/ai-settings.service';
import { AccountCleanupService } from '../src/modules/identity/account-cleanup.service';
import { SessionsService } from '../src/modules/identity/sessions.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { ClubsService } from '../src/modules/workspaces/clubs.service';
import { InvitationsService } from '../src/modules/workspaces/invitations.service';
import { MembersService } from '../src/modules/workspaces/members.service';
import { WorkspacesService } from '../src/modules/workspaces/workspaces.service';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http } from './helpers/http';
import { createTestApp } from './helpers/test-app';
import { everybodyLooks } from './helpers/turns';

/** Starting and deleting a club, and its history. Overview and charts have their own file. */
describe('club admin (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let env: Env;
  let settings: Env;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    env = app.get<Env>(ENV);
    settings = { ...env };
  });
  beforeEach(async () => {
    await resetDb(prisma);
    Object.assign(env, settings);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  const NEW_CLUB = {
    name: 'CLB Mới',
    timezone: 'Europe/Berlin',
    language: 'en' as 'en' | 'vi',
  };

  /** Requests of one person, who gets an account when there is none. */
  async function as(name: string) {
    const email = `${name.toLowerCase()}@x.dev`;
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name },
    });
    const token = await app.get(SessionsService).create(prisma, user.id);
    return Object.assign(http(app, `lossify_sid=${token}`), { user });
  }
  type Person = Awaited<ReturnType<typeof as>>;
  /**
   * For calling a service directly. SQLite answers without a pause, so requests that come over the network are
   * handled one after the other and would never show a race.
   */
  const contextOf = ({ user }: Person): RequestContext => ({
    viewer: {
      userId: user.id,
      email: user.email,
      name: user.name,
      sessionId: '',
    },
    traceId: '',
  });

  async function startClub(who: Person, body = NEW_CLUB) {
    const res = await who.post('/api/workspaces', body);
    expect(res.status).toBe(201);
    return res.body as MembershipDto;
  }
  const historyOf = async (who: Person, id: string, query = '') =>
    (await who.get(`/api/workspaces/${id}/history${query}`))
      .body as ClubHistoryDto;

  describe('the names of the first parts', () => {
    const partIds = [randomUUID(), randomUUID()];
    const partsOf = (names: string[]) =>
      names.map((name, i) => ({ id: partIds[i], name, memberIds: [] }));

    /** Mai runs a club that was started in English. */
    async function englishClub() {
      const mai = await as('Mai');
      const { workspaceId, memberId } = await startClub(mai);
      const nam = await addPerson(prisma, workspaceId, {
        email: 'nam@x.dev',
        capabilities: ['Drums', 'Sáo trúc'],
      });
      const show = await createShow(prisma, workspaceId);
      const song = async (title: string, names: string[]) =>
        prisma.spaceSong.create({
          data: {
            spaceId: show.id,
            title,
            dedupeKey: title,
            parts: partsOf(names),
          },
        });
      const songs = [
        await song('One', ['Vocals', 'Drums']),
        await song('Two', ['Bass', 'Sáo trúc']),
      ];
      const path = `/api/workspaces/${workspaceId}/parts/names`;
      const stored = async () => ({
        club: (
          await prisma.workspace.findUniqueOrThrow({
            where: { id: workspaceId },
          })
        ).parts,
        nam: (
          await prisma.member.findUniqueOrThrow({
            where: { id: nam.member.id },
          })
        ).capabilities,
        songs: await prisma.spaceSong.findMany({
          where: { id: { in: songs.map((s) => s.id) } },
          orderBy: { title: 'asc' },
          select: { parts: true, version: true, updatedById: true },
        }),
      });
      return { mai, workspaceId, memberId, nam, show, path, stored };
    }

    it('become those of the other language everywhere, and come back', async () => {
      const { mai, workspaceId, memberId, nam, show, path, stored } =
        await englishClub();
      const preview = await mai.get(`${path}?language=vi`);
      expect(preview.body).toEqual([
        { from: 'Vocals', to: 'Hát chính', joins: false },
        { from: 'Backing vocals', to: 'Hát bè', joins: false },
        { from: 'Acoustic guitar', to: 'Guitar acoustic', joins: false },
        { from: 'Electric guitar', to: 'Guitar điện', joins: false },
        { from: 'Drums', to: 'Trống', joins: false },
      ]);
      expect((await mai.get(`${path}?language=en`)).body).toEqual([]);

      const publish = jest.spyOn(hub, 'publish');
      const res = await mai.post(path, { language: 'vi' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        undoable: [
          { from: 'Hát chính', to: 'Vocals' },
          { from: 'Hát bè', to: 'Backing vocals' },
          { from: 'Guitar acoustic', to: 'Acoustic guitar' },
          { from: 'Guitar điện', to: 'Electric guitar' },
          { from: 'Trống', to: 'Drums' },
        ],
        changed: true,
      });
      // Only the song that is different now has a new version.
      expect(await stored()).toEqual({
        club: DEFAULT_PARTS.vi,
        nam: ['Trống', 'Sáo trúc'],
        songs: [
          {
            parts: partsOf(['Hát chính', 'Trống']),
            version: 2,
            updatedById: memberId,
          },
          {
            parts: partsOf(['Bass', 'Sáo trúc']),
            version: 1,
            updatedById: null,
          },
        ],
      });
      expect(
        publish.mock.calls.map(([e]) => [e.entity, e.spaceId, e.ids]),
      ).toEqual([
        ['workspace', undefined, undefined],
        ['members', undefined, [nam.member.id]],
        ['songs', show.id, undefined],
      ]);

      const { undoable: only } = res.body as NamedPartsDto;
      const back = await mai.post(path, { language: 'en', only });
      expect(back.body).toMatchObject({ changed: true });
      expect(await stored()).toMatchObject({
        club: DEFAULT_PARTS.en,
        nam: ['Drums', 'Sáo trúc'],
        songs: [
          { parts: partsOf(['Vocals', 'Drums']), version: 3 },
          { parts: partsOf(['Bass', 'Sáo trúc']), version: 1 },
        ],
      });
      const { events } = await historyOf(mai, workspaceId, '?group=club');
      expect(events.map((e) => e.kind)).toEqual([
        'parts-in-english',
        'parts-in-vietnamese',
        'club-started',
      ]);
    });

    it('are also those of a song that was deleted before and is brought back', async () => {
      const { mai, show, path } = await englishClub();
      const songs = `/api/spaces/${show.id}/songs`;
      const { id } = await prisma.spaceSong.findFirstOrThrow({
        where: { spaceId: show.id, title: 'One' },
      });
      const { undoId } = (await mai.delete(`${songs}/${id}`)).body as {
        undoId: string;
      };
      await mai.post(path, { language: 'vi' });
      const back = await mai.post(`${songs}/${id}/restore`, { undoId });
      expect(back.status).toBe(200);
      expect(back.body.parts).toEqual(partsOf(['Hát chính', 'Trống']));
    });

    it('stay as they are when there is nothing to rename', async () => {
      const { mai, workspaceId, path, stored } = await englishClub();
      const before = await stored();
      const publish = jest.spyOn(hub, 'publish');
      const res = await mai.post(path, { language: 'en' });
      expect(res.body).toEqual({ undoable: [], changed: false });
      expect(await stored()).toEqual(before);
      expect(publish).not.toHaveBeenCalled();
      const { events } = await historyOf(mai, workspaceId, '?group=club');
      expect(events.map((e) => e.kind)).toEqual(['club-started']);
    });

    it('may be the singular ones that clubs had before, which Undo gives back', async () => {
      const { mai, workspaceId, nam, path, stored } = await englishClub();
      const club = ['Vocal', 'Backing vocal', 'Drums'];
      const [first, second] = await prisma.spaceSong.findMany({
        where: { space: { workspaceId } },
        orderBy: { title: 'asc' },
      });
      await prisma.workspace.update({
        where: { id: workspaceId },
        data: { parts: club },
      });
      await prisma.member.update({
        where: { id: nam.member.id },
        data: { capabilities: ['Backing vocal'] },
      });
      for (const { id } of [first, second])
        await prisma.spaceSong.update({
          where: { id },
          data: { parts: asJson(partsOf(['Vocal'])) },
        });
      const { undoable } = (await mai.post(path, { language: 'vi' })).body;
      expect(await stored()).toMatchObject({
        club: ['Hát chính', 'Hát bè', 'Trống'],
        nam: ['Hát bè'],
        songs: [
          { parts: partsOf(['Hát chính']) },
          { parts: partsOf(['Hát chính']) },
        ],
      });
      await mai.post(path, { language: 'en', only: undoable });
      expect(await stored()).toMatchObject({
        club,
        nam: ['Backing vocal'],
        songs: [{ parts: partsOf(['Vocal']) }, { parts: partsOf(['Vocal']) }],
      });
    });

    it('are one name afterwards where the club had both, and Undo leaves that one alone', async () => {
      const { mai, workspaceId, nam, path, stored } = await englishClub();
      await prisma.workspace.update({
        where: { id: workspaceId },
        data: { parts: ['Drums', 'Vocals', 'Trống'] },
      });
      await prisma.member.update({
        where: { id: nam.member.id },
        data: { capabilities: ['Trống', 'Drums'] },
      });
      expect((await mai.get(`${path}?language=vi`)).body).toEqual([
        { from: 'Vocals', to: 'Hát chính', joins: false },
        { from: 'Drums', to: 'Trống', joins: true },
      ]);
      const { undoable } = (await mai.post(path, { language: 'vi' })).body;
      expect(undoable).toEqual([{ from: 'Hát chính', to: 'Vocals' }]);
      expect(await stored()).toMatchObject({
        club: ['Trống', 'Hát chính'],
        nam: ['Trống'],
      });
      await mai.post(path, { language: 'en', only: undoable });
      expect(await stored()).toMatchObject({
        club: ['Trống', 'Vocals'],
        nam: ['Trống'],
        songs: [{ parts: partsOf(['Vocals', 'Trống']) }, {}],
      });
    });

    it('are the names of what to bring, too: one thing where both were on a list, and Undo leaves that one', async () => {
      const { mai, workspaceId, memberId, nam, show, path } =
        await englishClub();
      const other = await createShow(prisma, workspaceId, { name: 'Other' });
      const bring = (spaceId: string, name: string, more: object = {}) =>
        prisma.gearItem.create({
          data: { spaceId, name, key: gearKey(name), ...more },
        });
      const who = (id: string, more: object = {}) => ({
        bringers: { create: { memberId: id, ...more } },
      });
      const answered = { answer: 'yes', answerFor: '2030-01-01' };
      await bring(show.id, 'Electric guitar', who(nam.member.id, answered));
      await bring(show.id, 'Drums', { note: 'kèm ghế', ...who(nam.member.id) });
      await bring(show.id, 'Trống', { atVenue: 'Hall', ...who(memberId) });
      await bring(show.id, 'Micro', { isAdded: true });
      await bring(other.id, 'Micro', { isAdded: true });
      // The guitar is only on the list by now.
      await prisma.workspace.update({
        where: { id: workspaceId },
        data: { parts: ['Drums'] },
      });
      expect((await mai.get(`${path}?language=vi`)).body).toEqual([
        { from: 'Vocals', to: 'Hát chính', joins: false },
        { from: 'Electric guitar', to: 'Guitar điện', joins: false },
        { from: 'Drums', to: 'Trống', joins: true },
      ]);

      const list = async () => {
        const rows = await prisma.gearItem.findMany({
          where: { spaceId: show.id },
          include: { bringers: { orderBy: { createdAt: 'asc' } } },
          orderBy: { createdAt: 'asc' },
        });
        return rows.map((row) => [
          row.name,
          row.key,
          row.note,
          row.atVenue,
          row.version,
          row.bringers.map((b) => [b.memberId, b.answer]),
        ]);
      };
      const publish = jest.spyOn(hub, 'publish');
      const { undoable } = (await mai.post(path, { language: 'vi' })).body;
      expect(undoable).toEqual([
        { from: 'Hát chính', to: 'Vocals' },
        { from: 'Guitar điện', to: 'Electric guitar' },
      ]);
      const guitar = [[nam.member.id, 'yes']];
      const drums = [
        [nam.member.id, null],
        [memberId, null],
      ];
      expect(await list()).toEqual([
        ['Guitar điện', 'guitar điện', '', null, 2, guitar],
        ['Trống', 'trống', 'kèm ghế', null, 2, drums],
        ['Micro', 'micro', '', null, 1, []],
      ]);
      const lists = publish.mock.calls.filter(([e]) => e.entity === 'gear');
      expect(lists.map(([e]) => e.spaceId)).toEqual([show.id]);

      await mai.post(path, { language: 'en', only: undoable });
      expect((await list()).map(([name]) => name)).toEqual([
        'Electric guitar',
        'Trống',
        'Micro',
      ]);

      // An undo from before would bring back a second row under the old name.
      const gear = `/api/spaces/${show.id}/gear`;
      const { undoId } = (await mai.post(gear, { name: 'Drums' })).body;
      await mai.post(path, { language: 'vi' });
      expect((await mai.post(`${gear}/undo`, { undoId })).body).toMatchObject({
        status: 409,
        reason: 'changed-meanwhile',
      });
    });

    it('refuse a change that was made to a song before', async () => {
      const { mai, show, path } = await englishClub();
      const url = `/api/spaces/${show.id}/songs`;
      const one = await prisma.spaceSong.findFirstOrThrow({
        where: { title: 'One' },
      });
      await mai.post(path, { language: 'vi' });
      const late = await mai.put(`${url}/${one.id}`, {
        version: 1,
        title: 'One',
        artist: '',
        recordingUrl: null,
        durationSec: null,
        recordingTone: null,
        chartUrl: null,
        tone: null,
        toneChange: null,
        notes: '',
        parts: partsOf(['Vocals', 'Drums']),
      });
      expect(late.status).toBe(409);
      expect(late.body).toMatchObject({
        code: 'conflict/stale-version',
        current: {
          parts: [{ name: 'Hát chính' }, { name: 'Trống' }],
          updatedBy: { name: 'Mai' },
        },
      });
    });
  });

  describe('starting a club', () => {
    it('makes the person its first admin, with the usual parts and nothing else', async () => {
      const mai = await as('Mai');
      expect((await mai.get('/api/me')).body.canStartClub).toBe(true);

      const membership = await startClub(mai);
      expect(membership).toMatchObject({
        workspaceName: 'CLB Mới',
        timezone: 'Europe/Berlin',
        role: 'admin',
        capabilities: [],
        parts: DEFAULT_PARTS.en,
      });
      const club = await prisma.workspace.findUniqueOrThrow({
        where: { id: membership.workspaceId },
        include: { members: true },
      });
      expect(club).toMatchObject({
        inviteCode: null,
        aiEnabled: false,
        aiAllowed: false,
        members: [{ userId: mai.user.id, email: 'mai@x.dev', role: 'admin' }],
      });
      expect(club.members[0].joinedAt).toBeInstanceOf(Date);

      const me = (await mai.get('/api/me')).body;
      expect(me).toMatchObject({
        memberships: [membership],
        canStartClub: false,
      });
    });

    it('is refused for somebody who is in a club, whatever their role', async () => {
      const club = await createClub(prisma);
      await addPerson(prisma, club.id, { email: 'mai@x.dev' });
      const mai = await as('Mai');
      expect((await mai.get('/api/me')).body.canStartClub).toBe(false);
      const res = await mai.post('/api/workspaces', NEW_CLUB);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('workspace/already-in');
      expect(await prisma.workspace.count()).toBe(1);
    });

    it('makes one club when two requests come at the same moment', async () => {
      const ctx = contextOf(await as('Mai'));
      const clubs = app.get(ClubsService);
      const answers = await Promise.allSettled([
        clubs.start(ctx, NEW_CLUB),
        clubs.start(ctx, NEW_CLUB),
      ]);
      expect(answers).toEqual([
        expect.objectContaining({ status: 'fulfilled' }),
        expect.objectContaining({
          reason: expect.objectContaining({ code: 'workspace/already-in' }),
        }),
      ]);
      expect(await prisma.workspace.count()).toBe(1);
      expect(await prisma.member.count()).toBe(1);
    });

    it('says nothing about a club that has the same name', async () => {
      await startClub(await as('Mai'));
      expect((await startClub(await as('Nam'))).workspaceName).toBe('CLB Mới');
    });

    it.each([
      [{ name: '  ', timezone: 'Asia/Tokyo' }, 'body.name'],
      [{ name: '\u200b\u202e\u2800', timezone: 'Asia/Tokyo' }, 'body.name'],
      [{ name: 'x'.repeat(81), timezone: 'Asia/Tokyo' }, 'body.name'],
      [{ name: 'Club', timezone: 'Mars/Olympus' }, 'body.timezone'],
      [{ name: 'Club', timezone: '+07:00' }, 'body.timezone'],
      [{ name: 'Club' }, 'body.timezone'],
    ])('refuses %j', async (body, path) => {
      const res = await (await as('Mai')).post('/api/workspaces', body);
      expect(res.status).toBe(422);
      expect(res.body.errors).toEqual([expect.objectContaining({ path })]);
    });

    it('is closed when the person who runs the server says so', async () => {
      env.CLUB_SIGN_UP = 'closed';
      const mai = await as('Mai');
      expect((await mai.get('/api/me')).body.canStartClub).toBe(false);
      expect((await mai.get('/api/auth/config')).body.clubSignUp).toBe(false);
      const res = await mai.post('/api/workspaces', NEW_CLUB);
      expect(res.status).toBe(403);
      expect(res.body.detail).toMatch(/Ask the person who runs this server/);
      expect(await prisma.workspace.count()).toBe(0);
    });

    it('stops when the server is full, and after enough new clubs in a day', async () => {
      env.CLUBS_MAX = 3;
      env.CLUBS_PER_DAY = 2;
      const old = await createClub(prisma);
      await prisma.workspace.update({
        where: { id: old.id },
        data: { createdAt: new Date(Date.now() - DAY - 1000) },
      });
      await startClub(await as('Mai'));
      await createClub(prisma);
      const nam = await as('Nam');
      const full = await nam.post('/api/workspaces', NEW_CLUB);
      expect(full.status).toBe(409);
      expect(full.body).toMatchObject({
        code: 'limit/reached',
        detail: expect.stringMatching(/no room for another club/),
      });
      env.CLUBS_MAX = 100;
      const enough = await nam.post('/api/workspaces', NEW_CLUB);
      expect(enough.status).toBe(409);
      expect(enough.body).toMatchObject({
        code: 'limit/reached',
        detail: expect.stringMatching(/Try again tomorrow/),
      });
      env.CLUBS_PER_DAY = 3;
      await startClub(nam);
    });

    it('lets one person try five times an hour, and says how long to wait', async () => {
      const mai = await as('Mai');
      for (let i = 0; i < 5; i++)
        expect((await mai.post('/api/workspaces', {})).status).toBe(422);
      const res = await mai.post('/api/workspaces', NEW_CLUB);
      expect(res.status).toBe(429);
      expect(res.body).toMatchObject({
        code: 'rate-limited',
        detail: 'Too many attempts. Try again in 60 minutes.',
      });
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(3500);
      await startClub(await as('Nam'));
    });
  });

  describe('deleting a club', () => {
    it('takes everything with it, and the person can start again', async () => {
      const mai = await as('Mai');
      const { workspaceId, memberId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      // Whoever never signed in does not count.
      await mai.post(`${path}/members`, { emails: ['invited@x.dev'] });
      await createShow(prisma, workspaceId, { admins: [memberId] });
      await prisma.aiRun.create({
        data: {
          workspaceId,
          messageId: randomUUID(),
          model: 'test',
          promptVersion: 1,
          consentVersion: 1,
          requestIds: [],
          tools: [],
          proposals: [],
          outcome: 'complete',
        },
      });
      const published = jest.spyOn(hub, 'publish');
      const kicked = jest.spyOn(hub, 'disconnectMember');

      expect((await mai.delete(path)).status).toBe(204);
      for (const rows of [
        prisma.workspace.count(),
        prisma.member.count(),
        prisma.space.count(),
        prisma.aiRun.count(),
        prisma.clubEvent.count(),
      ])
        expect(await rows).toBe(0);
      expect(published.mock.calls).toEqual([
        [expect.objectContaining({ workspaceId, action: 'deleted' })],
      ]);
      expect(kicked).toHaveBeenCalledWith(memberId);
      expect((await mai.delete(path)).status).toBe(404);
      expect((await mai.get('/api/me')).body.canStartClub).toBe(true);
      await startClub(mai);
    });

    it('is refused while somebody else is in it, also for its only admin', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      const nam = await addPerson(prisma, workspaceId, { email: 'nam@x.dev' });
      const res = await mai.delete(path);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('workspace/not-empty');
      expect((await (await as('Nam')).delete(path)).status).toBe(403);
      expect((await (await as('Stranger')).delete(path)).status).toBe(404);

      await mai.delete(`${path}/members/${nam.member.id}`);
      expect((await mai.delete(path)).status).toBe(204);
    });

    it.each(['joins', 'says yes to an invitation'])(
      'never takes a club from somebody who %s at the same moment',
      async (how) => {
        const mai = contextOf(await as('Mai'));
        const nam = contextOf(await as('Nam'));
        const { workspaceId } = await app
          .get(ClubsService)
          .start(mai, NEW_CLUB);
        const { code } = await app
          .get(WorkspacesService)
          .createInvite(mai, workspaceId);
        const { added } = await app
          .get(MembersService)
          .addByEmail(mai, workspaceId, { emails: ['nam@x.dev'] });
        const comeIn = () =>
          how === 'joins'
            ? app.get(WorkspacesService).join(nam, code)
            : app.get(InvitationsService).accept(nam, added[0].id);
        const remove = () => app.get(ClubsService).remove(mai, workspaceId);

        const [cameIn, removed] = await Promise.allSettled([
          comeIn(),
          remove(),
        ]);
        const people = await prisma.member.count({
          where: { workspaceId, userId: { not: null } },
        });
        // Whoever is first wins, and the other one gets an answer that fits.
        expect(removed.status === 'fulfilled' ? 0 : 2).toBe(people);
        if (removed.status === 'rejected')
          expect(removed.reason).toMatchObject({ code: 'workspace/not-empty' });
        else if (how === 'joins')
          expect(cameIn).toMatchObject({ reason: { code: 'invite/invalid' } });
        else expect(cameIn).toMatchObject({ reason: { status: 404 } });
        expect(await prisma.workspace.count()).toBe(people ? 1 : 0);
        expect(await prisma.clubEvent.count()).toBe(people ? 4 : 0);
      },
    );

    it('is in the security log, like the start, with ids only', async () => {
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      await mai.delete(`/api/workspaces/${workspaceId}`);
      const facts = {
        userId: mai.user.id,
        targetId: workspaceId,
        traceId: expect.any(String),
      };
      expect(log.mock.calls).toEqual([
        [{ event: 'club-started', ...facts }],
        [{ event: 'club-deleted', ...facts }],
      ]);
    });
  });

  describe('history', () => {
    /** The entries without what is different in every run, oldest first. */
    const told = (events: ClubEventDto[]) =>
      events.toReversed().map(({ kind, actorName, subject, ...rest }) => ({
        line: [actorName, kind, subject].filter(Boolean).join(' '),
        ...Object.fromEntries(
          Object.entries({
            showName: rest.showName,
            count: rest.count,
            via: rest.via,
            changes: rest.changes.length ? rest.changes : null,
          }).filter(([, value]) => value !== null),
        ),
      }));

    it('tells about people, however they came and went', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      const nam = await as('Nam');
      const { code } = (await mai.post(`${path}/invite-link`)).body;
      const joined = (await nam.post(`/api/join/${code}`))
        .body as MembershipDto;
      await nam.post(`/api/join/${code}`); // again: nothing happens
      const added = await mai.post(`${path}/members`, {
        emails: ['hoa@x.dev', 'lan@x.dev', 'quy@x.dev', 'nam@x.dev'],
      });
      await mai.post(`${path}/members`, { emails: ['vy@x.dev'] });
      await mai.post(`${path}/members`, { emails: ['vy@x.dev'] });
      const [hoaRow, lanRow, quyRow] = added.body.added as { id: string }[];
      const invitation = (row: { id: string }) =>
        `/api/me/invitations/${row.id}`;
      await (await as('Hoa')).post(`${invitation(hoaRow)}/accept`);
      // Saying no leaves no line.
      const quy = await (await as('Quy')).delete(invitation(quyRow));
      expect(quy.status).toBe(204);

      const member = (id: string) => `${path}/members/${id}`;
      await mai.patch(member(joined.memberId), { role: 'admin' });
      await mai.patch(member(joined.memberId), { role: 'admin' });
      await mai.patch(member(joined.memberId), { capabilities: ['Bass'] });
      await mai.patch(member(joined.memberId), { role: 'member' });
      await nam.delete(member(joined.memberId));
      await mai.delete(member(lanRow.id));
      await mai.delete(member(hoaRow.id));

      const { events, next } = await historyOf(mai, workspaceId);
      expect(next).toBeNull();
      expect(told(events)).toEqual([
        { line: 'Mai club-started' },
        { line: 'Mai invite-on' },
        { line: 'Nam member-joined', via: 'link' },
        { line: 'Mai members-added', count: 3 },
        { line: 'Mai members-added', count: 1 },
        { line: 'Hoa member-joined', via: 'email' },
        { line: 'Mai admin-added Nam' },
        { line: 'Mai admin-removed Nam' },
        { line: 'Nam member-left' },
        // She never signed in, and her name would be half her address.
        { line: 'Mai invitations-taken-back', count: 1 },
        { line: 'Mai member-removed Hoa' },
        // Removing somebody turns the link off as well.
        { line: 'Mai invite-off' },
      ]);
      expect(events.map((e) => e.actorIsYou)).toEqual(
        events.map((e) => e.actorName === 'Mai'),
      );
      const rows = JSON.stringify(await prisma.clubEvent.findMany());
      expect(rows).not.toContain('@');
      expect(rows).not.toContain(code);
    });

    it('tells about shows, and still names one that is gone', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const nam = await addPerson(prisma, workspaceId, {
        email: 'nam@x.dev',
        name: 'Nam',
      });
      const create = async (name: string) =>
        (
          await mai.post(`/api/workspaces/${workspaceId}/spaces`, {
            name,
            eventAt: '2027-05-01T12:00:00.000Z',
          })
        ).body as SpaceDto;
      const spring = await create('Spring');
      const autumn = await create('Autumn');
      const refused = await mai.post(`/api/workspaces/${workspaceId}/spaces`, {
        name: 'spring',
        eventAt: '2027-05-01T12:00:00.000Z',
      });
      expect(refused.status).toBe(409);

      const path = `/api/spaces/${spring.id}`;
      const details = {
        name: 'Spring',
        eventAt: '2027-05-01T12:00:00.000Z',
        venue: '',
        description: '',
      };
      // Words for the audience are nobody's business here.
      await mai.patch(path, { ...details, version: 1, description: 'Secret' });
      await mai.patch(path, {
        name: 'Spring Night',
        eventAt: '2027-05-02T12:00:00.000Z',
        venue: 'Hall A',
        description: '',
        version: 2,
      });
      const stale = await mai.patch(path, { ...details, version: 1 });
      expect(stale.status).toBe(409);
      for (const { id } of [spring, autumn]) {
        const people = `/api/spaces/${id}/members`;
        await mai.post(people, { memberIds: [nam.member.id] });
        await mai.patch(`${people}/${nam.member.id}`, { role: 'admin' });
        await mai.patch(`${people}/${nam.member.id}`, { role: 'admin' });
      }
      await mai.patch(`${path}/members/${nam.member.id}`, { role: 'member' });
      await mai.delete(`/api/spaces/${autumn.id}/members/${nam.member.id}`);
      expect((await mai.delete(path)).status).toBe(204);
      expect((await mai.delete(path)).status).toBe(404);

      const { events } = await historyOf(mai, workspaceId, '?group=shows');
      expect(told(events)).toEqual([
        { line: 'Mai show-created Spring' },
        { line: 'Mai show-created Autumn' },
        {
          line: 'Mai show-changed Spring Night',
          changes: [
            { field: 'name', before: 'Spring', after: 'Spring Night' },
            {
              field: 'date',
              before: '2027-05-01T12:00:00.000Z',
              after: '2027-05-02T12:00:00.000Z',
            },
            { field: 'venue', before: '', after: 'Hall A' },
          ],
        },
        { line: 'Mai show-admin-added Nam', showName: 'Spring Night' },
        { line: 'Mai show-admin-added Nam', showName: 'Autumn' },
        { line: 'Mai show-admin-removed Nam', showName: 'Spring Night' },
        { line: 'Mai show-admin-removed Nam', showName: 'Autumn' },
        { line: 'Mai show-deleted Spring Night' },
      ]);
      const linked = events.map((e) => e.spaceId);
      expect(new Set(linked)).toEqual(new Set([autumn.id, null]));
      expect(JSON.stringify(events)).not.toContain('Secret');
    });

    it('tells about the club, once for each thing that is different now', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      await mai.patch(path, { name: 'CLB Mới', parts: [...DEFAULT_PARTS.en] });
      await mai.patch(path, { name: 'CLB Cũ', parts: ['Bass'] });
      await prisma.workspace.updateMany({ data: { aiAllowed: true } });
      await mai.patch(path, { aiEnabled: true });
      await mai.patch(path, { aiEnabled: true });
      await mai.patch(path, { aiEnabled: false });
      await mai.patch(path, { showAdminsInvite: true });
      await mai.patch(path, { showAdminsInvite: true });
      await mai.patch(path, { showAdminsInvite: false });
      await mai.patch(path, { membersAddPictures: true });
      await mai.patch(path, { membersAddPictures: false });
      await mai.patch(path, { membersAddPictures: false });
      await mai.patch(path, { membersAddPictures: true });
      await mai.post(`${path}/invite-link`);
      await mai.post(`${path}/invite-link`);
      await prisma.workspace.update({
        where: { id: workspaceId },
        data: { inviteExpiresAt: new Date(Date.now() - 1000) },
      });
      await mai.post(`${path}/invite-link`); // the old one did not work any more
      await mai.delete(`${path}/invite-link`);
      await mai.delete(`${path}/invite-link`);

      const { events } = await historyOf(mai, workspaceId, '?group=club');
      expect(told(events)).toEqual([
        { line: 'Mai club-started' },
        {
          line: 'Mai club-renamed',
          changes: [{ field: 'name', before: 'CLB Mới', after: 'CLB Cũ' }],
        },
        { line: 'Mai parts-changed' },
        { line: 'Mai ai-on' },
        { line: 'Mai ai-off' },
        { line: 'Mai show-admins-invite-on' },
        { line: 'Mai show-admins-invite-off' },
        // On from the start.
        { line: 'Mai members-pictures-off' },
        { line: 'Mai members-pictures-on' },
        { line: 'Mai invite-reset' },
        // Turned on twice within minutes: one line, at the later time.
        { line: 'Mai invite-on' },
        { line: 'Mai invite-off' },
      ]);
    });

    it('is not filled by somebody who does the same things over and over', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      const { code } = (await mai.post(`${path}/invite-link`)).body;
      const nam = await as('Nam');
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) {
        const res = await nam.post(`/api/join/${code}`);
        statuses.push(res.status);
        if (res.status === 201)
          await nam.delete(`${path}/members/${res.body.memberId}`);
      }
      expect(statuses).toEqual([...Array<number>(10).fill(201), 429]);
      for (const name of ['One', 'Two', 'Three'])
        await mai.patch(path, { name });

      const lines = async (group: string) =>
        told((await historyOf(mai, workspaceId, `?group=${group}`)).events);
      expect(await lines('people')).toEqual([
        { line: 'Nam member-joined', via: 'link' },
        { line: 'Nam member-left' },
      ]);
      expect((await lines('club')).at(-1)).toEqual({
        line: 'Mai club-renamed',
        changes: [{ field: 'name', before: 'CLB Mới', after: 'Three' }],
      });
      // Back to how it was: that somebody touched it stays.
      await mai.patch(path, { name: 'CLB Mới' });
      expect((await lines('club')).at(-1)).toEqual({
        line: 'Mai club-renamed',
      });
      // Later it is news again.
      await prisma.clubEvent.updateMany({
        data: { createdAt: new Date(Date.now() - HOUR) },
      });
      await mai.patch(path, { name: 'One' });
      expect((await lines('club')).at(-1)).toMatchObject({
        changes: [{ before: 'CLB Mới', after: 'One' }],
      });
    });

    it('stops one person after hundreds of changes a day, but lets them leave', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const nam = await addPerson(prisma, workspaceId, {
        email: 'nam@x.dev',
        name: 'Nam',
        role: 'admin',
      });
      await prisma.clubEvent.createMany({
        data: Array.from({ length: 300 }, () => ({
          workspaceId,
          kind: 'show-created',
          actorId: nam.user.id,
          actorName: 'Nam',
        })),
      });
      const path = `/api/workspaces/${workspaceId}`;
      const he = await as('Nam');
      const refused = await he.patch(path, { name: 'Nam was here' });
      expect(refused.status).toBe(409);
      expect(refused.body.code).toBe('limit/reached');
      expect((await mai.get(path)).body.name).toBe('CLB Mới');
      expect((await mai.patch(path, { name: 'Ours' })).status).toBe(200);
      const left = await he.delete(`${path}/members/${nam.member.id}`);
      expect(left.status).toBe(204);
    });

    it('never makes anybody wait to take rights away or to change the link, and writes it down', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      const [admin, lead, gone] = await Promise.all(
        [
          { name: 'Nam', role: 'admin' as const },
          { name: 'Lan' },
          { name: 'Vy' },
        ].map(({ name, ...more }) =>
          addPerson(prisma, workspaceId, {
            email: `${name.toLowerCase()}@x.dev`,
            name,
            ...more,
          }),
        ),
      );
      const show = await createShow(prisma, workspaceId, {
        name: 'Spring',
        admins: [lead.member.id],
      });
      await mai.post(`${path}/invite-link`);
      await mai.patch(path, { showAdminsInvite: true });
      // The day before, so that none of the lines below joins one of these.
      await prisma.clubEvent.updateMany({
        data: { createdAt: new Date(Date.now() - 12 * 3_600_000) },
      });
      await prisma.clubEvent.createMany({
        data: Array.from({ length: 300 }, () => ({
          workspaceId,
          kind: 'show-created',
          actorId: mai.user.id,
          actorName: 'Mai',
          createdAt: new Date(Date.now() - 6 * 3_600_000),
        })),
      });
      const before = await prisma.clubEvent.count();

      const steps = [
        () => mai.post(`${path}/invite-link`),
        () => mai.patch(path, { showAdminsInvite: false }),
        () => mai.patch(path, { membersAddPictures: false }),
        () =>
          mai.patch(`${path}/members/${admin.member.id}`, { role: 'member' }),
        () =>
          mai.patch(`/api/spaces/${show.id}/members/${lead.member.id}`, {
            role: 'member',
          }),
        // Turns the link off as well.
        () => mai.delete(`${path}/members/${gone.member.id}`),
        () => mai.post(`${path}/invite-link`),
      ];
      for (const step of steps) expect((await step()).status).toBeLessThan(300);
      const written = await prisma.clubEvent.findMany({
        orderBy: { id: 'asc' },
        skip: before,
      });
      expect(written.map((e) => e.kind)).toEqual([
        'invite-reset',
        'show-admins-invite-off',
        'members-pictures-off',
        'admin-removed',
        'show-admin-removed',
        'member-removed',
        'invite-off',
        'invite-on',
      ]);
      // Giving a role waits like everything else.
      const refused = await mai.patch(`${path}/members/${admin.member.id}`, {
        role: 'admin',
      });
      expect(refused.status).toBe(409);
    });

    it('never holds half an address, also when somebody is an admin before they have joined', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      const added = await mai.post(`${path}/members`, {
        emails: ['tran.van.kin@x.dev'],
      });
      const { id } = (added.body as AddMembersResultDto).added[0];
      const show = await createShow(prisma, workspaceId, { members: [id] });
      for (const person of [
        `${path}/members/${id}`,
        `/api/spaces/${show.id}/members/${id}`,
      ])
        for (const role of ['admin', 'member'])
          expect((await mai.patch(person, { role })).status).toBe(200);
      const { events } = await historyOf(mai, workspaceId);
      expect(events.map((e) => [e.kind, e.subject])).toEqual([
        ['show-admin-removed', null],
        ['show-admin-added', null],
        ['admin-removed', null],
        ['admin-added', null],
        ['members-added', null],
        ['club-started', null],
      ]);
      const rows = JSON.stringify(await prisma.clubEvent.findMany());
      expect(rows).not.toContain('tran.van.kin');
    });

    it('comes in pages that neither repeat nor skip an entry', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      await prisma.clubEvent.deleteMany();
      const kinds = Object.values(CLUB_EVENT_GROUPS).flat();
      const total = HISTORY.perPage * 2 + 5;
      // Seven entries at each moment, and the ids are not in the order of the times.
      const start = Date.now() - DAY;
      await prisma.clubEvent.createMany({
        data: Array.from({ length: total }, (_, i) => ({
          id: randomUUID(),
          workspaceId,
          kind: kinds[i % kinds.length],
          actorName: 'Mai',
          createdAt: new Date(start + Math.floor(i / 7) * 1000),
        })),
      });
      const read = async (group: string) => {
        const pages: ClubEventDto[][] = [];
        for (let before = ''; ;) {
          const page = await historyOf(mai, workspaceId, `?${group}${before}`);
          pages.push(page.events);
          if (!page.next) return pages;
          before = `&before=${page.next}`;
          // Something new at the top does not move the rest.
          await prisma.clubEvent.create({
            data: { workspaceId, kind: 'parts-changed', actorName: 'New' },
          });
        }
      };
      const pages = await read('');
      expect(pages.map((p) => p.length)).toEqual([30, 30, 5]);
      const all = pages.flat();
      expect(new Set(all.map((e) => e.id)).size).toBe(total);
      expect(all.map((e) => e.at)).toEqual(
        all
          .map((e) => e.at)
          .sort()
          .toReversed(),
      );
      const people = (await read('group=people')).flat();
      expect(people.length).toBe(
        all.filter((e) =>
          (CLUB_EVENT_GROUPS.people as readonly string[]).includes(e.kind),
        ).length,
      );

      const other = await createClub(prisma);
      const elsewhere = await prisma.clubEvent.create({
        data: { workspaceId: other.id, kind: 'ai-on', actorName: 'X' },
      });
      for (const before of [randomUUID(), elsewhere.id])
        expect(await historyOf(mai, workspaceId, `?before=${before}`)).toEqual({
          events: [],
          next: null,
        });
      const bad = await mai.get(
        `/api/workspaces/${workspaceId}/history?group=secrets`,
      );
      expect(bad.status).toBe(422);
    });

    it('is only for club admins, and is deleted after a year', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      await addPerson(prisma, workspaceId, { email: 'nam@x.dev' });
      const refused = await (
        await as('Nam')
      ).get(`/api/workspaces/${workspaceId}/history`);
      expect(refused.status).toBe(403);

      const line = { workspaceId, kind: 'ai-on', actorName: 'Mai' };
      const ago = (days: number) => new Date(Date.now() - days * DAY);
      await prisma.clubEvent.createMany({
        data: [
          { ...line, createdAt: ago(HISTORY.days - 1) },
          { ...line, createdAt: ago(HISTORY.days + 1) },
        ],
      });
      await app.get(AccountCleanupService).purge();
      const { events } = await historyOf(mai, workspaceId);
      expect(events.map((e) => e.kind)).toEqual(['club-started', 'ai-on']);
    });

    it('names somebody who left until their account is deleted', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const nam = await addPerson(prisma, workspaceId, {
        email: 'nam@x.dev',
        name: 'Nam',
      });
      for (const role of ['admin', 'member'])
        await mai.patch(
          `/api/workspaces/${workspaceId}/members/${nam.member.id}`,
          { role },
        );
      await (
        await as('Nam')
      ).delete(`/api/workspaces/${workspaceId}/members/${nam.member.id}`);
      const lines = async () =>
        told((await historyOf(mai, workspaceId)).events).map((e) => e.line);
      const purgeAfter = async (days: number) => {
        const lastLoginAt = new Date(Date.now() - days * DAY);
        await prisma.user.update({
          where: { id: nam.user.id },
          data: { lastLoginAt },
        });
        await app.get(AccountCleanupService).purge();
      };
      const named = [
        'Mai club-started',
        'Mai admin-added Nam',
        'Mai admin-removed Nam',
        'Nam member-left',
      ];
      await purgeAfter(29);
      expect(await lines()).toEqual(named);
      await purgeAfter(31);
      expect(await prisma.user.count()).toBe(1);
      expect(await lines()).toEqual([
        'Mai club-started',
        'Mai admin-added',
        'Mai admin-removed',
        'A former member member-left',
      ]);
      const rows = JSON.stringify(await prisma.clubEvent.findMany());
      expect(rows).not.toContain('"Nam"');
      expect(rows).not.toContain(nam.user.id);
    });
  });

  it('takes the likes and keys of a former club admin out of the shows they are not in', async () => {
    const mai = await as('Mai');
    const { workspaceId, memberId: maiId } = await startClub(mai);
    const nam = await addPerson(prisma, workspaceId, {
      email: 'nam@x.dev',
      role: 'admin',
    });
    const songIn = async (members: string[]) => {
      const show = await createShow(prisma, workspaceId, { members });
      await prisma.spaceSong.create({
        data: {
          spaceId: show.id,
          title: 'Song',
          dedupeKey: 'song',
          parts: [],
          takes: {
            create: [
              { memberId: nam.member.id, liked: true, tone: 'C' },
              { memberId: maiId, liked: true },
            ],
          },
        },
      });
      return show.id;
    };
    const own = await songIn([nam.member.id]);
    const other = await songIn([]);
    const published = jest.spyOn(hub, 'publish');
    const path = `/api/workspaces/${workspaceId}/members/${nam.member.id}`;
    expect((await mai.patch(path, { role: 'member' })).status).toBe(200);

    const takes = await prisma.songTake.findMany({
      select: { memberId: true, song: { select: { spaceId: true } } },
    });
    const where = (id: string) =>
      takes.filter((t) => t.memberId === id).map((t) => t.song.spaceId);
    expect(where(nam.member.id)).toEqual([own]);
    expect(where(maiId).sort()).toEqual([own, other].sort());
    // Open pages of that show count again.
    expect(
      published.mock.calls.flatMap(([e]) =>
        e.entity === 'songs' ? [e.spaceId] : [],
      ),
    ).toEqual([other]);
  });

  describe('clubs nobody uses', () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

    /** Started by `name` and quiet for 61 days, until `change` makes a difference. */
    async function quietClub(
      name: string,
      change?: (club: { id: string; userId: string }) => Promise<unknown>,
    ) {
      const { user } = await as(name);
      const { id } = await prisma.workspace.create({
        data: {
          name,
          parts: [],
          createdAt: daysAgo(61),
          members: {
            create: [
              { userId: user.id, email: user.email, capabilities: [] },
              { email: `friend-of-${user.email}`, capabilities: [] },
            ],
          },
        },
      });
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: daysAgo(61) },
      });
      await change?.({ id, userId: user.id });
    }

    it('go with the daily clean-up, and so does the account behind them', async () => {
      const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      await quietClub('Tried');
      await quietClub('Show', ({ id }) => createShow(prisma, id));
      await quietClub('Past', ({ id }) =>
        createShow(prisma, id, { eventAt: daysAgo(70) }),
      );
      await quietClub('Two', ({ id }) =>
        addPerson(prisma, id, { email: 'second@x.dev' }).then(({ user }) =>
          prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: daysAgo(61) },
          }),
        ),
      );
      await quietClub('Back', ({ userId }) =>
        prisma.user.update({
          where: { id: userId },
          data: { lastLoginAt: daysAgo(59) },
        }),
      );
      await quietClub('Open', ({ userId }) =>
        app.get(SessionsService).create(prisma, userId),
      );
      await quietClub('Chosen', ({ id }) =>
        prisma.workspace.update({ where: { id }, data: { aiAllowed: true } }),
      );
      await quietClub('New', ({ id }) =>
        prisma.workspace.update({
          where: { id },
          data: { createdAt: daysAgo(59) },
        }),
      );
      // From club:create, and its admin has not come yet.
      await quietClub('Waiting', ({ id }) =>
        prisma.member.deleteMany({
          where: { workspaceId: id, userId: { not: null } },
        }),
      );
      const { id } = await prisma.workspace.findFirstOrThrow({
        where: { name: 'Tried' },
      });

      await app.get(AccountCleanupService).purge();
      const left = await prisma.workspace.findMany({ select: { name: true } });
      expect(left.map((c) => c.name).sort()).toEqual([
        'Back',
        'Chosen',
        'New',
        'Open',
        'Past',
        'Show',
        'Two',
        'Waiting',
      ]);
      expect(await prisma.user.count({ where: { email: 'tried@x.dev' } })).toBe(
        0,
      );
      expect(log).toHaveBeenCalledWith({ event: 'club-deleted', targetId: id });
    });
  });

  describe('commands for whoever runs the server', () => {
    const command =
      (script: string) =>
      (...args: string[]) =>
        promisify(execFile)('npx', ['tsx', `scripts/${script}.ts`, ...args], {
          env: { ...process.env, ANTHROPIC_API_KEY: '' },
        })
          .then(
            ({ stdout }) => ({ ok: true, output: stdout }),
            (e: { stderr: string }) => ({ ok: false, output: e.stderr }),
          )
          .finally(everybodyLooks);
    const allowAi = command('allow-ai');
    const listClubs = command('list-clubs');
    const deleteClub = command('delete-club');
    const demoClub = command('demo-club');

    it('fills a club with a demo, and takes out no more than that', async () => {
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai, {
        ...NEW_CLUB,
        timezone: 'Asia/Ho_Chi_Minh',
        language: 'vi',
      });
      const path = `/api/workspaces/${workspaceId}`;
      const counts = async () => ({
        users: await prisma.user.count(),
        members: await prisma.member.count(),
        shows: await prisma.space.count(),
        requests: await prisma.joinRequest.count(),
        slots: await prisma.availabilitySlot.count(),
        events: await prisma.clubEvent.count(),
      });
      const own = await mai.post(`${path}/spaces`, {
        name: 'Của Mai',
        eventAt: '2027-05-01T12:00:00.000Z',
      });
      expect(own.status).toBe(201);
      const before = await counts();

      const asked = await demoClub(workspaceId);
      expect(asked.output).toContain('Nothing is added yet');
      expect(await counts()).toEqual(before);

      const added = await demoClub(workspaceId, '--yes');
      expect(added.output).toContain('has now');
      const full = await counts();
      expect(full.shows).toBe(before.shows + 5);
      const twice = await demoClub(workspaceId, '--yes');
      expect(twice).toMatchObject({ ok: false });
      expect(twice.output).toContain('already');
      expect(await counts()).toEqual(full);

      // One who asked is let in, one is declined, and one is taken out of the club.
      const [first, second] = await prisma.joinRequest.findMany({
        where: { workspaceId },
      });
      for (const [{ id }, answer] of [
        [first, 'accept'],
        [second, 'decline'],
      ] as const) {
        const done = await mai.post(`${path}/join-requests/answer`, {
          ids: [id],
          answer,
        });
        expect(done.body.ids).toEqual([id]);
      }
      const someone = await prisma.member.findFirstOrThrow({
        where: { workspaceId, email: { startsWith: 'yen@' } },
      });
      const gone = await mai.delete(`${path}/members/${someone.id}`);
      expect(gone.status).toBeLessThan(300);

      const warned = await demoClub(workspaceId, '--remove');
      expect(warned.output).toContain('Nothing is removed yet');
      expect(await demoClub(workspaceId, '--remove', '--yes')).toMatchObject({
        ok: true,
      });
      const { events, ...after } = await counts();
      expect({ ...after, events: before.events }).toEqual(before);
      expect(events).toBeGreaterThanOrEqual(before.events);
      expect(
        (await mai.get(`/api/spaces/${own.body.id as string}`)).status,
      ).toBe(200);
    });

    it('stays off in a club that somebody started, until club:ai allows it', async () => {
      // The answer of a server that has a key.
      Object.assign(app.get(AiSettingsService), { client: {} });
      const mai = await as('Mai');
      const { workspaceId } = await startClub(mai);
      const path = `/api/workspaces/${workspaceId}`;
      const turnOn = () => mai.patch(path, { aiEnabled: true });
      const tooEarly = await turnOn();
      expect(tooEarly.status).toBe(403);
      expect(tooEarly.body.code).toBe('ai/unavailable');
      expect((await historyOf(mai, workspaceId)).events).toHaveLength(1);
      const configured = async () =>
        (await mai.get(`${path}/ai`)).body.configured as boolean;
      expect(await configured()).toBe(false);
      const run = await mai.post(`${path}/ai/runs`, { message: 'Hi' });
      expect(run.status).toBe(403);
      expect(run.body.code).toBe('ai/unavailable');

      const on = await allowAi('clb mới', 'on');
      expect(on).toMatchObject({ ok: true });
      expect(on.output).toContain('“CLB Mới” may use Lossify AI');
      expect(on.output).toContain('no ANTHROPIC_API_KEY');
      expect(await configured()).toBe(true);
      expect((await turnOn()).status).toBe(200);
      expect((await allowAi(workspaceId, 'off')).ok).toBe(true);
      expect(await configured()).toBe(false);
      // Turning it off is always possible.
      const off = await mai.patch(path, { aiEnabled: false });
      expect(off.status).toBe(200);
    });

    it('club:ai asks for the id when several clubs have the name', async () => {
      const [one, two] = [
        await createClub(prisma, 'Twins'),
        await createClub(prisma, 'twins'),
      ];
      const which = await allowAi('Twins', 'on');
      expect(which.ok).toBe(false);
      for (const { id, createdAt } of [one, two])
        expect(which.output).toMatch(
          new RegExp(
            `${id} .*\n.*started ${createdAt.toISOString().slice(0, 10)}`,
          ),
        );
      expect(await prisma.workspace.count({ where: { aiAllowed: true } })).toBe(
        0,
      );
      expect((await allowAi(two.id, 'on')).ok).toBe(true);
      const allowed = await prisma.workspace.findMany({
        where: { aiAllowed: true },
      });
      expect(allowed.map((c) => c.id)).toEqual([two.id]);
      expect((await allowAi('Nobody', 'on')).output).toContain('no club');
      expect((await allowAi('Twins')).output).toContain('Usage:');
      expect((await allowAi('Twins', 'maybe')).output).toContain('Usage:');
    });

    it('an id always means that club, also when another one is called like it', async () => {
      const real = await createClub(prisma, 'Real');
      await createClub(prisma, real.id);
      expect((await allowAi(real.id, 'on')).ok).toBe(true);
      const allowed = await prisma.workspace.findMany({
        where: { aiAllowed: true },
      });
      expect(allowed.map((c) => c.id)).toEqual([real.id]);
    });

    it('club:list shows who uses which club, and club:delete ends one after a second look', async () => {
      expect((await listClubs()).output).toContain('no club yet');
      // From before names were cleaned: it would empty the screen.
      const club = await createClub(prisma, '\u001b[2JTried');
      const { user } = await addPerson(prisma, club.id, { email: 'a@x.dev' });
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date('2026-12-01T10:00:00.000Z') },
      });
      await prisma.member.create({
        data: { workspaceId: club.id, email: 'b@x.dev', capabilities: [] },
      });
      const empty = await createClub(prisma, 'Empty');
      const list = await listClubs();
      expect(list.output).toContain(
        `${club.id}  “[2JTried”\n    1 person, 1 invited, 0 shows, started `,
      );
      expect(list.output).toContain('last sign-in 2026-12-01');
      expect(list.output).toContain('last sign-in never');
      for (const secret of ['\u001b', '@'])
        expect(list.output).not.toContain(secret);

      for (const args of [['Empty'], ['Empty', '--yes'], [empty.id]]) {
        const { output } = await deleteClub(...args);
        expect(output).toContain('Nothing is deleted yet');
        expect(output).toContain(`yarn club:delete ${empty.id} --yes`);
      }
      expect((await deleteClub()).output).toContain('Usage:');
      expect((await deleteClub(randomUUID(), '--yes')).ok).toBe(false);
      expect(await prisma.workspace.count()).toBe(2);
      expect((await deleteClub(club.id, '--yes')).output).toContain(
        'is deleted',
      );
      expect(await prisma.workspace.findMany()).toHaveLength(1);
      expect(await prisma.user.count()).toBe(1);
    }, 30_000);
  });
});
