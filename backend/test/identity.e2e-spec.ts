/* eslint-disable @typescript-eslint/no-unsafe-member-access -- supertest response bodies are untyped JSON */
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { changeFreeTime, freeTimePath } from './helpers/free-time';
import { http, TEST_CODE, TEST_ORIGIN } from './helpers/http';
import { ENV, loadEnv } from '../src/config/env';
import type { JoinPreviewDto } from '../src/contracts/api';
import { CLIENT_ID_HEADER } from '../src/contracts/constants';
import { DAY, HOUR } from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import { AccountCleanupService } from '../src/modules/identity/account-cleanup.service';
import {
  hashToken,
  sessionCookieName,
  SessionsService,
} from '../src/modules/identity/sessions.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';

const NAME = sessionCookieName(loadEnv());
const ago = (days: number) => new Date(Date.now() - days * DAY);
const setCookies = (res: { headers: Record<string, unknown> }) =>
  (res.headers['set-cookie'] ?? []) as string[];
const tokenOf = (cookie: string) => cookie.split(/[=;]/)[1];

describe('identity (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let sessions: SessionsService;
  let openStreams: AbortController[] = [];

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    sessions = app.get(SessionsService);
    await app.listen(0);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    openStreams.forEach((stream) => stream.abort());
    openStreams = [];
    await until(() => hub.connectionCount === 0);
  });

  afterAll(async () => {
    await app.close();
  });

  /** A session of its own, as another browser of the same person would have. */
  const signIn = async (userId: string) =>
    `${NAME}=${await sessions.create(prisma, userId)}`;

  const meStatus = async (cookie: string) =>
    (await http(app, cookie).get('/api/me')).status;

  async function person(email = 'mai@lossify.local') {
    const club = await createClub(prisma);
    return { club, ...(await addPerson(prisma, club.id, { email })) };
  }

  /** Opens the event stream over a real connection and collects what arrives. */
  async function openEvents(workspaceId: string, cookie: string) {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const abort = new AbortController();
    openStreams.push(abort);
    const res = await fetch(
      `http://127.0.0.1:${port}/api/events?workspaceId=${workspaceId}`,
      { headers: { cookie, origin: TEST_ORIGIN }, signal: abort.signal },
    );
    const stream = { res, text: '', ended: false };
    if (res.status !== 200) return stream;
    const decoder = new TextDecoder();
    void (async () => {
      for await (const chunk of res.body!) stream.text += decoder.decode(chunk);
      stream.ended = true;
    })().catch(() => undefined);
    await until(() => stream.text.includes('event: hello'));
    return stream;
  }

  async function until(done: () => boolean) {
    for (let i = 0; i < 100 && !done(); i++)
      await new Promise((r) => setTimeout(r, 20));
    expect(done()).toBe(true);
  }

  describe('session cookie', () => {
    it('ignores a value that is not a token we made', async () => {
      const errors = jest.spyOn(Logger.prototype, 'error');
      for (const value of [
        'j:{"a":1}',
        'j:[1]',
        'short',
        'a'.repeat(44),
        `${'a'.repeat(42)}!`,
      ]) {
        const odd = http(app, `${NAME}=${encodeURIComponent(value)}`);
        const me = await odd.get('/api/me');
        expect(me.status).toBe(401);
        expect(me.body.code).toBe('auth/required');
        expect((await odd.get('/api/auth/config')).status).toBe(200);
        expect((await odd.post('/api/auth/logout')).status).toBe(204);
      }
      expect(errors).not.toHaveBeenCalled();
    });

    it('is a __Host- cookie over https, and a planted plain one is ignored', async () => {
      const secure = await createTestApp((b) =>
        b.overrideProvider(ENV).useValue({ ...loadEnv(), COOKIE_SECURE: true }),
      );
      try {
        const { user } = await person('thief@lossify.local');
        const planted = await signIn(user.id);
        const res = await http(secure.app, planted).post('/api/auth/google', {
          credential: 'good:owner@x.dev',
        });
        const [cookie] = setCookies(res);
        expect(cookie).toMatch(/^__Host-lossify_sid=[A-Za-z0-9_-]{43};/);
        expect(cookie).toMatch(/; Path=\/;/);
        expect(cookie).toMatch(/; Secure/);
        expect(cookie).not.toMatch(/Domain/i);

        expect((await http(secure.app, planted).get('/api/me')).status).toBe(
          401,
        );
        const both = `${planted}; ${cookie.split(';')[0]}`;
        const me = await http(secure.app, both).get('/api/me');
        expect(me.body.user.email).toBe('owner@x.dev');
        const out = await http(secure.app, both).post('/api/auth/logout');
        expect(setCookies(out)[0]).toMatch(/^__Host-lossify_sid=;.*Secure/);
        expect(await prisma.session.count()).toBe(1); // the planted one
      } finally {
        await secure.app.close();
      }
    });
  });

  describe('session lifetime', () => {
    it('ends 180 days after the sign-in, however often it is used', async () => {
      const { user } = await person();
      const cookie = await signIn(user.id);
      const where = { id: hashToken(tokenOf(cookie)) };
      const soon = new Date(Date.now() + DAY);

      const createdAt = ago(170);
      await prisma.session.update({
        where,
        data: { createdAt, expiresAt: soon },
      });
      expect(await meStatus(cookie)).toBe(200);
      const capped = await prisma.session.findUniqueOrThrow({ where });
      expect(capped.expiresAt.getTime()).toBe(createdAt.getTime() + 180 * DAY);
      // At the limit there is nothing left to renew.
      expect(setCookies(await http(app, cookie).get('/api/me'))).toEqual([]);

      await prisma.session.update({ where, data: { createdAt: ago(181) } });
      const late = await http(app, cookie).get('/api/me');
      expect(late.status).toBe(401);
      expect(late.body.code).toBe('auth/session-expired');
      expect(await prisma.session.count({ where })).toBe(0);
    });

    it('still renews a session that is used before the idle limit', async () => {
      const { user } = await person();
      const cookie = await signIn(user.id);
      const where = { id: hashToken(tokenOf(cookie)) };
      await prisma.session.update({
        where,
        data: { createdAt: ago(29), expiresAt: new Date(Date.now() + DAY) },
      });
      const res = await http(app, cookie).get('/api/me');
      expect(setCookies(res)[0]).toContain(tokenOf(cookie));
      const row = await prisma.session.findUniqueOrThrow({ where });
      expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
    });

    it('signing in ends the session the browser came with, and no other', async () => {
      const { club, user } = await person('mai@x.dev');
      const laptop = await signIn(user.id);
      const phone = await signIn(user.id);
      const events = await openEvents(club.id, laptop);

      const res = await http(app, laptop).post('/api/auth/google', {
        credential: 'good:mai@x.dev',
      });
      expect(res.status).toBe(200);
      expect(await meStatus(laptop)).toBe(401);
      expect(await meStatus(setCookies(res).at(-1)!.split(';')[0])).toBe(200);
      expect(await meStatus(phone)).toBe(200);
      await until(() => events.ended);
    });

    it('a refused sign-in leaves the session alone', async () => {
      const { user } = await person();
      const cookie = await signIn(user.id);
      const res = await http(app, cookie).post('/api/auth/google', {
        credential: 'bad-credential-token',
      });
      expect(res.status).toBe(401);
      expect(await meStatus(cookie)).toBe(200);
    });
  });

  describe('logging out', () => {
    it('ends the event stream of that session and keeps the one on the phone', async () => {
      const { club, user } = await person();
      const laptop = await signIn(user.id);
      const phone = await signIn(user.id);
      const onLaptop = await openEvents(club.id, laptop);
      const onPhone = await openEvents(club.id, phone);

      const out = await http(app, laptop).post('/api/auth/logout').expect(204);
      // Backstage pictures are the only thing of the API that a browser keeps.
      expect(out.headers['clear-site-data']).toBe('"cache"');
      await until(() => onLaptop.ended);
      hub.publish({
        workspaceId: club.id,
        entity: 'workspace',
        action: 'updated',
      });
      await until(() => onPhone.text.includes('"entity":"workspace"'));
      expect(onLaptop.text).not.toContain('"entity":"workspace"');
      expect(await meStatus(phone)).toBe(200);
    });

    it('everywhere ends every session and stream of the person, not of others', async () => {
      const { club, user } = await person();
      const other = await addPerson(prisma, club.id, {
        email: 'linh@lossify.local',
      });
      const [laptop, phone, others] = await Promise.all(
        [user.id, user.id, other.user.id].map(signIn),
      );
      const streams = await Promise.all(
        [laptop, phone, others].map((cookie) => openEvents(club.id, cookie)),
      );
      const log = jest.spyOn(Logger.prototype, 'log');

      const res = await http(app, laptop).post('/api/auth/logout-everywhere');
      expect(res.status).toBe(204);
      expect(res.headers['clear-site-data']).toBe('"cache"');
      expect(setCookies(res)[0]).toMatch(new RegExp(`^${NAME}=;`));
      expect(await meStatus(laptop)).toBe(401);
      expect(await meStatus(phone)).toBe(401);
      expect(await meStatus(others)).toBe(200);
      await until(() => streams[0].ended && streams[1].ended);
      expect(streams[2].ended).toBe(false);
      expect(log).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'signed-out-everywhere',
          userId: user.id,
        }),
      );
    });

    it('everywhere needs a session', async () => {
      const res = await http(app).post('/api/auth/logout-everywhere');
      expect(res.status).toBe(401);
    });
  });

  describe('signing in', () => {
    it('keeps the old membership when the club invited the new address of a member', async () => {
      const { club, user, member } = await person('old.name@x.dev');
      await prisma.user.update({
        where: { id: user.id },
        data: { googleSub: 'g-new.name@x.dev' },
      });
      const invite = (workspaceId: string) =>
        prisma.member.create({
          data: {
            workspaceId,
            email: 'new.name@x.dev',
            role: 'admin',
            capabilities: [],
          },
        });
      const leftover = await invite(club.id);
      const second = await invite((await createClub(prisma, 'Second')).id);

      const res = await http(app).post('/api/auth/google', {
        credential: 'good:new.name@x.dev',
      });
      expect(res.status).toBe(200);
      expect(res.body.user.id).toBe(user.id);
      expect(res.body.memberships).toEqual([
        expect.objectContaining({ memberId: member.id, role: 'member' }),
      ]);
      // They are asked about the other club only.
      expect(res.body.invitations).toEqual([
        { id: second.id, workspaceName: 'Second', invitedByName: null },
      ]);
      const row = await prisma.member.findUnique({
        where: { id: leftover.id },
      });
      expect(row?.userId).toBeNull();
      expect(await addressIn(member.id)).toBe('old.name@x.dev');
    });

    const addressIn = async (memberId: string) =>
      (await prisma.member.findUniqueOrThrow({ where: { id: memberId } }))
        .email;
    const signInAs = (email: string) =>
      http(app).post('/api/auth/google', { credential: `good:${email}` });
    /** The Google account that has `email` by now. */
    const hasBecome = (userId: string, email: string) =>
      prisma.user.update({
        where: { id: userId },
        data: { googleSub: `g-${email}` },
      });

    it('takes a changed Google address along into the clubs, and frees the old one', async () => {
      const { club, user, member } = await person('old.name@x.dev');
      await hasBecome(user.id, 'new.name@x.dev');
      const res = await signInAs('new.name@x.dev');
      expect(res.body.user).toMatchObject({
        id: user.id,
        email: 'new.name@x.dev',
      });
      expect(await addressIn(member.id)).toBe('new.name@x.dev');

      await prisma.workspace.update({
        where: { id: club.id },
        data: {
          inviteCode: 'come-in',
          inviteExpiresAt: new Date(Date.now() + DAY),
        },
      });
      const other = await addPerson(
        prisma,
        (await createClub(prisma, 'Other')).id,
        { email: 'old.name@x.dev' },
      );
      const joined = await http(app, await signIn(other.user.id)).post(
        '/api/join/come-in',
      );
      expect(joined.status).toBe(201);
    });

    it('lets somebody in whose new address another account still has', async () => {
      const { club, user, member } = await person('old.name@x.dev');
      const other = await addPerson(prisma, club.id, {
        email: 'new.name@x.dev',
      });
      await hasBecome(user.id, 'new.name@x.dev');
      const first = await signInAs('new.name@x.dev');
      expect(first.status).toBe(200);
      expect(first.body.user).toMatchObject({
        id: user.id,
        email: 'old.name@x.dev',
      });
      expect(first.body.memberships).toHaveLength(1);
      expect(await addressIn(member.id)).toBe('old.name@x.dev');
      expect(await addressIn(other.member.id)).toBe('new.name@x.dev');

      // Once the other account has moved on, the next sign-in puts it right.
      await hasBecome(other.user.id, 'moved.on@x.dev');
      expect((await signInAs('moved.on@x.dev')).status).toBe(200);
      const second = await signInAs('new.name@x.dev');
      expect(second.body.user.email).toBe('new.name@x.dev');
      expect(await addressIn(member.id)).toBe('new.name@x.dev');
    });

    it('lets a whole club in from one address', async () => {
      for (let i = 0; i < 15; i++) {
        const res = await http(app).post('/api/auth/google', {
          credential: `good:newcomer${i}@x.dev`,
        });
        expect(res.status).toBe(200);
      }
    });

    it('is written to the security log without email or token', async () => {
      const log = jest.spyOn(Logger.prototype, 'log');
      const google = await http(app).post('/api/auth/google', {
        credential: 'good:logged@x.dev',
      });
      const dev = await http(app).post('/api/auth/dev-login', {
        email: 'logged.dev@x.dev',
        code: TEST_CODE,
      });
      const lines = log.mock.calls
        .map(([line]) => line as { event?: string })
        .filter((line) => line.event === 'signed-in');
      expect(lines).toEqual([
        expect.objectContaining({
          userId: google.body.user.id as string,
          path: '/api/auth/google',
        }),
        expect.objectContaining({
          userId: dev.body.user.id as string,
          path: '/api/auth/dev-login',
        }),
      ]);
      const written = JSON.stringify(log.mock.calls);
      expect(written).not.toContain('logged');
      expect(written).not.toContain(tokenOf(setCookies(google)[0]));
    });
  });

  describe('cleaning up', () => {
    it('deletes expired sessions and accounts nobody uses, never a member', async () => {
      const { user: member } = await person('member@x.dev');
      await prisma.user.update({
        where: { id: member.id },
        data: { lastLoginAt: ago(400) },
      });
      const account = (email: string, days: number) =>
        prisma.user.create({
          data: { email, name: email, lastLoginAt: ago(days) },
        });
      const newcomer = await account('newcomer@x.dev', 29);
      const gone = await account('gone@x.dev', 31);

      const live = await signIn(member.id);
      const session = (
        id: string,
        data: { createdAt?: Date; expiresAt: Date },
      ) => prisma.session.create({ data: { id, userId: member.id, ...data } });
      const later = new Date(Date.now() + DAY);
      await session('idle', { expiresAt: ago(1) });
      await session('old', { createdAt: ago(181), expiresAt: later });
      await signIn(gone.id);

      await app.get(AccountCleanupService).purge();

      const users = await prisma.user.findMany({ select: { id: true } });
      expect(users.map((u) => u.id).sort()).toEqual(
        [member.id, newcomer.id].sort(),
      );
      const rows = await prisma.session.findMany({ select: { id: true } });
      expect(rows).toEqual([{ id: hashToken(tokenOf(live)) }]);
    });

    it.each<
      [string, (club: string, member: string, cookie: string) => Promise<void>]
    >([
      [
        'removed',
        async (club, member) => {
          const boss = await addPerson(prisma, club, {
            email: 'boss@x.dev',
            role: 'admin',
          });
          await http(app, await signIn(boss.user.id))
            .delete(`/api/workspaces/${club}/members/${member}`)
            .expect(204);
        },
      ],
      [
        'gone by themselves',
        async (club, member, cookie) => {
          await http(app, cookie)
            .delete(`/api/workspaces/${club}/members/${member}`)
            .expect(204);
        },
      ],
      [
        'the last one, who deleted the club',
        async (club, member, cookie) => {
          await prisma.member.update({
            where: { id: member },
            data: { role: 'admin' },
          });
          await http(app, cookie).delete(`/api/workspaces/${club}`).expect(204);
        },
      ],
    ])(
      'gives an account 30 days from its last club on: %s',
      async (_how, leave) => {
        const { club, user, member } = await person('daily@x.dev');
        const second = await createClub(prisma, 'Second');
        const again = await prisma.member.create({
          data: {
            workspaceId: second.id,
            userId: user.id,
            email: user.email,
            capabilities: [],
          },
        });
        const lastLoginAt = ago(40);
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt },
        });
        const cookie = await signIn(user.id);
        const account = () =>
          prisma.user.findUnique({ where: { id: user.id } });

        await http(app, cookie)
          .delete(`/api/workspaces/${second.id}/members/${again.id}`)
          .expect(204);
        expect((await account())?.lastLoginAt).toEqual(lastLoginAt);

        await leave(club.id, member.id, cookie);
        const cleanUp = app.get(AccountCleanupService);
        await cleanUp.purge();
        expect(await account()).not.toBeNull();
        await cleanUp.purge(Date.now() + 29 * DAY);
        expect(await account()).not.toBeNull();
        await cleanUp.purge(Date.now() + 31 * DAY);
        expect(await account()).toBeNull();
      },
    );

    it('empties the notes on answers 30 days after the rehearsal, and keeps the answers', async () => {
      const { club, member } = await person();
      const show = await createShow(prisma, club.id, { members: [member.id] });
      const answered = (days: number) =>
        prisma.rehearsal.create({
          data: {
            spaceId: show.id,
            startsAt: new Date(ago(days).getTime() - 2 * HOUR),
            endsAt: ago(days),
            location: 'P.101',
            songIds: [],
            replies: {
              create: { memberId: member.id, reply: 'no', note: 'Khám bệnh' },
            },
          },
        });
      const long = await answered(31);
      const lately = await answered(29);
      await app.get(AccountCleanupService).purge();
      const left = await prisma.rehearsalReply.findMany({
        select: { rehearsalId: true, reply: true, note: true },
        orderBy: { note: 'asc' },
      });
      expect(left).toEqual([
        { rehearsalId: long.id, reply: 'no', note: '' },
        { rehearsalId: lately.id, reply: 'no', note: 'Khám bệnh' },
      ]);
    });

    it('runs once when the server starts', async () => {
      await prisma.user.create({
        data: { email: 'gone@x.dev', name: 'Gone', lastLoginAt: ago(31) },
      });
      const second = await createTestApp();
      try {
        for (let i = 0; i < 100 && (await prisma.user.count()) > 0; i++)
          await new Promise((r) => setTimeout(r, 20));
        expect(await prisma.user.count()).toBe(0);
      } finally {
        await second.app.close();
      }
    });
  });

  describe('event stream', () => {
    it('the 11th stream of one person is a 429 problem, not a stream', async () => {
      const { club, user } = await person();
      const cookie = await signIn(user.id);
      const streams = await Promise.all(
        Array.from({ length: 14 }, () => openEvents(club.id, cookie)),
      );
      const refused = streams.filter((s) => s.res.status !== 200);
      expect(refused).toHaveLength(4);
      expect(refused[0].res.status).toBe(429);
      expect(refused[0].res.headers.get('content-type')).toMatch(
        /application\/problem\+json/,
      );
      expect(await refused[0].res.json()).toMatchObject({
        code: 'rate-limited',
      });
      expect(hub.connectionCount).toBe(10);
    });

    it('can be opened 60 times a minute', async () => {
      const { user } = await person();
      const client = http(app, await signIn(user.id));
      const elsewhere = `/api/events?workspaceId=${(await createClub(prisma, 'Other')).id}`;
      for (let i = 0; i < 60; i++)
        expect((await client.get(elsewhere)).status).toBe(404);
      expect((await client.get(elsewhere)).status).toBe(429);
    });

    it.each([
      ['removed from the club', 'member', 'member', 'club', undefined],
      ['no longer a club admin', 'admin', 'member', 'club', 'member'],
      ['removed from a show', 'member', 'member', 'show', undefined],
      ['no longer an admin of a show', 'member', 'admin', 'show', 'member'],
    ] as const)(
      'end at once for somebody who is %s',
      async (_what, clubRole, showRole, where, role) => {
        const { club, user, member } = await person();
        const boss = await addPerson(prisma, club.id, {
          email: 'boss@x.dev',
          role: 'admin',
        });
        await prisma.member.update({
          where: { id: member.id },
          data: { role: clubRole },
        });
        const show = await createShow(prisma, club.id, {
          [showRole === 'admin' ? 'admins' : 'members']: [member.id],
        });
        const [theirs, bosss] = await Promise.all([
          openEvents(club.id, await signIn(user.id)),
          openEvents(club.id, await signIn(boss.user.id)),
        ]);
        const path =
          where === 'club'
            ? `/api/workspaces/${club.id}/members/${member.id}`
            : `/api/spaces/${show.id}/members/${member.id}`;
        const client = http(app, await signIn(boss.user.id));
        const done = role
          ? await client.patch(path, { role })
          : await client.delete(path);
        expect(done.status).toBeLessThan(300);
        await until(() => theirs.ended);
        expect(bosss.ended).toBe(false);
      },
    );

    it('a change of free time reaches that person and whoever runs a show with them that is not over', async () => {
      const { club, user, member } = await person();
      const [lead, plain, other, former] = await Promise.all(
        ['lead@x.dev', 'plain@x.dev', 'other@x.dev', 'former@x.dev'].map(
          (email) => addPerson(prisma, club.id, { email }),
        ),
      );
      await createShow(prisma, club.id, {
        admins: [lead.member.id],
        members: [plain.member.id, member.id],
      });
      await createShow(prisma, club.id, { admins: [other.member.id] });
      await createShow(prisma, club.id, {
        admins: [former.member.id],
        members: [member.id],
        eventAt: ago(2),
      });
      const cookie = await signIn(user.id);
      const [own, leads, plains, others, formers] = await Promise.all([
        openEvents(club.id, cookie),
        openEvents(club.id, await signIn(lead.user.id)),
        openEvents(club.id, await signIn(plain.user.id)),
        openEvents(club.id, await signIn(other.user.id)),
        openEvents(club.id, await signIn(former.user.id)),
      ]);

      const startsAt = new Date(Date.now() + DAY);
      await changeFreeTime(http(app, cookie), freeTimePath(member), {
        add: [
          {
            startsAt: startsAt.toISOString(),
            endsAt: new Date(startsAt.getTime() + 2 * HOUR).toISOString(),
          },
        ],
      }).expect((res) => expect(res.status).toBeLessThan(300));
      hub.publish({
        workspaceId: club.id,
        entity: 'members',
        action: 'created',
        ids: ['newcomer'],
      });
      hub.publish({
        workspaceId: club.id,
        entity: 'workspace',
        action: 'updated',
      });
      const streams = [own, leads, plains, others, formers];
      await until(() =>
        streams.every((s) => s.text.includes('"entity":"workspace"')),
      );
      expect(own.text).toContain(member.id);
      expect(leads.text).toContain('"entity":"availability"');
      for (const { text } of [plains, others, formers]) {
        expect(text).not.toContain('"entity":"availability"');
        expect(text).not.toContain(member.id);
      }
      // Who comes and goes in the club is for the same people.
      expect(leads.text).toContain('"entity":"members"');
      expect(formers.text).not.toContain('"entity":"members"');
    });

    it('who asks to join reaches club admins only', async () => {
      const { club, user, member } = await person();
      const boss = await addPerson(prisma, club.id, {
        email: 'boss@x.dev',
        role: 'admin',
      });
      await createShow(prisma, club.id, { admins: [member.id] });
      await prisma.workspace.update({
        where: { id: club.id },
        data: { askCode: 'ask-link', askOpen: true, showAdminsInvite: true },
      });
      const newcomer = await prisma.user.create({
        data: { email: 'nam@x.dev', name: 'Nam' },
      });
      const [leads, bosss] = await Promise.all([
        openEvents(club.id, await signIn(user.id)),
        openEvents(club.id, await signIn(boss.user.id)),
      ]);
      const client = http(app, await signIn(newcomer.id));
      const asked = await client.post('/api/join/ask-link/request', {});
      const { id } = (asked.body as JoinPreviewDto).ask!.request!;
      await client.delete(`/api/me/join-requests/${id}`).expect(204);
      hub.publish({
        workspaceId: club.id,
        entity: 'workspace',
        action: 'updated',
      });
      await until(() =>
        [leads, bosss].every((s) => s.text.includes('"entity":"workspace"')),
      );
      expect(bosss.text.match(/"entity":"join-requests"/g)).toHaveLength(2);
      expect(leads.text).not.toContain('join-requests');
      // To load again is all that is said.
      for (const secret of [newcomer.id, id, 'Nam', 'ask-link'])
        expect(bosss.text).not.toContain(secret);
    });

    it('repeats the id of a tab only when it looks like one', async () => {
      const { club, user, member } = await person();
      const client = http(app, await signIn(user.id));
      const publish = jest.spyOn(hub, 'publish');
      const originFor = async (id: string) => {
        await client
          .patch(`/api/workspaces/${club.id}/members/${member.id}`, {
            capabilities: ['Vocals'],
          })
          .set(CLIENT_ID_HEADER, id)
          .expect(200);
        return publish.mock.lastCall?.[0].origin;
      };
      const tab = '0b8f3c52-6f1e-4c8e-9d0a-1f2e3d4c5b6a';
      expect(await originFor(tab)).toBe(tab);
      expect(await originFor('x'.repeat(65))).toBeUndefined();
      expect(await originFor('x'.repeat(10_000))).toBeUndefined();
      expect(await originFor('<b>tab</b>')).toBeUndefined();
    });
  });
});
