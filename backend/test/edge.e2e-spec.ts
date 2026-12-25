/* eslint-disable @typescript-eslint/no-unsafe-member-access -- supertest response bodies are untyped JSON */
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { connect } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, TEST_ORIGIN } from './helpers/http';
import { A_PICTURE } from './helpers/pictures';
import {
  TOKEN,
  copyOf,
  everything,
  migrated,
  onlineLab,
} from './helpers/online';
import { ENV, envSchema, loadEnv } from '../src/config/env';
import type { Env } from '../src/config/env';
import { ORIGIN_SECRET_HEADER } from '../src/contracts/constants';
import type { ProblemDto } from '../src/contracts/api';
import type { PrismaService } from '../src/database/prisma.service';
import { AiChatsService } from '../src/modules/ai/ai-chats.service';
import { AccountCleanupService } from '../src/modules/identity/account-cleanup.service';
import {
  sessionCookieName,
  SessionsService,
} from '../src/modules/identity/sessions.service';
import { SortCleanupService } from '../src/modules/pictures/sort-cleanup.service';
import { RealtimeHub } from '../src/modules/realtime/realtime.hub';

/** What stands between the outside and the routes: headers, limits, the page, the database file. */
describe('edge (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let running: NestExpressApplication[] = [];
  const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  const errors = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  // The clean-up at every start would compete for the file with the second connection further down.
  jest.spyOn(AccountCleanupService.prototype, 'purge').mockResolvedValue();
  jest.spyOn(AiChatsService.prototype, 'purge').mockResolvedValue();
  jest.spyOn(SortCleanupService.prototype, 'forgetAlbums').mockResolvedValue();
  jest.spyOn(SortCleanupService.prototype, 'forgetPeople').mockResolvedValue();

  const start = async (settings: Partial<Env> = {}) => {
    ({ app, prisma } = await createTestApp((builder) =>
      builder
        .overrideProvider(ENV)
        .useValue({ ...loadEnv(), ...settings } satisfies Env),
    ));
    running.push(app);
    await resetDb(prisma);
  };

  beforeEach(() => jest.clearAllMocks());
  afterEach(async () => {
    for (const each of running) await each.close();
    running = [];
  });
  afterAll(() => jest.restoreAllMocks());

  /** A person of the club, and requests with their session. */
  const person = async (clubId: string, email: string) => {
    const { user } = await addPerson(prisma, clubId, { email });
    const token = await app.get(SessionsService).create(prisma, user.id);
    const cookie = `${sessionCookieName(loadEnv())}=${token}`;
    return { userId: user.id, ...http(app, cookie) };
  };
  const google = (credential: string, from = '203.0.113.7') =>
    http(app)
      .post('/api/auth/google', { credential })
      .set('X-Forwarded-For', from);
  const securityLog = () =>
    log.mock.calls
      .map(([line]) => line as { event?: string })
      .filter((line) => line.event !== undefined);

  describe('headers of the API', () => {
    it('lets no browser keep a private answer', async () => {
      await start();
      const club = await createClub(prisma);
      const { get, post } = await person(club.id, 'a@x.dev');
      const link = await post(`/api/workspaces/${club.id}/calendar-link`);
      for (const res of [
        await get('/api/me'),
        await http(app).get('/api/me'),
        await get(`/api/workspaces/${club.id}/members`),
        await get('/api/nothing-here'),
        link,
      ])
        expect(res.headers['cache-control']).toBe('no-store');

      // Calendar apps ask again and again, so this one says for how long the answer is good.
      const feed = await http(app).get(
        new URL(link.body.url as string).pathname,
      );
      expect(feed.status).toBe(200);
      expect(feed.headers['cache-control']).toBe('private, max-age=300');
    });

    it('says with every answer which change was the last before it, so that a page need not load twice', async () => {
      await start();
      const club = await createClub(prisma);
      const { get, post } = await person(club.id, 'a@x.dev');
      const { lastId } = app.get(RealtimeHub);
      for (const path of ['/api/me', '/api/health', '/api/nothing'])
        expect((await get(path)).headers['x-last-event']).toBe(lastId);
      await prisma.member.updateMany({ data: { role: 'admin' } });
      const made = await post(`/api/workspaces/${club.id}/spaces`, {
        name: 'Show',
        eventAt: new Date(Date.now() + 86_400_000).toISOString(),
      });
      expect(made.status).toBe(201);
      // What it says itself may be older than the change.
      expect(made.headers['x-last-event']).toBe(lastId);
      const now = app.get(RealtimeHub).lastId;
      expect(now).not.toBe(lastId);
      expect((await get('/api/me')).headers['x-last-event']).toBe(now);
    });

    it('has the strictest policy, and HSTS only over https', async () => {
      await start();
      const plain = await http(app).get('/api/health');
      expect(plain.headers).toMatchObject({
        'content-security-policy': "default-src 'none';frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
      });
      expect(plain.headers).not.toHaveProperty('strict-transport-security');
      expect(plain.headers).not.toHaveProperty('x-powered-by');

      await start({ APP_ORIGIN: 'https://club.example' });
      const secure = await http(app).get('/api/health');
      expect(secure.headers['strict-transport-security']).toMatch(
        /max-age=\d+/,
      );
    });
  });

  it('answers a body nobody can read with its own status, without filling the log', async () => {
    await start();
    const send = (headers: Record<string, string>, body: string | Buffer) => {
      const req = request(app.getHttpServer())
        .post('/api/auth/google')
        .set({ Origin: TEST_ORIGIN, 'Content-Type': 'application/json' })
        .set(headers);
      req.write(body);
      return req;
    };
    const valid = JSON.stringify({ credential: 'good:a@x.dev' });
    const encoded = { 'Content-Encoding': 'gzip' };
    const charset = { 'Content-Type': 'application/json; charset=nonsense' };
    for (const [status, headers, body] of [
      [415, encoded, gzipSync(valid)],
      [415, encoded, 'not gzip'],
      [415, { 'Content-Encoding': 'nonsense' }, valid],
      [415, charset, valid],
      [400, {}, '{"credential": '],
      [413, {}, JSON.stringify('x'.repeat(200_000))],
    ] as const) {
      const res = await send(headers, body);
      expect(res.status).toBe(status);
      expect(res.body.code).toBe('validation/failed');
    }

    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    await new Promise<void>((done) => {
      const socket = connect(port, '127.0.0.1', () =>
        socket.write(
          `POST /api/auth/google HTTP/1.1\r\nHost: x\r\nOrigin: ${TEST_ORIGIN}\r\n` +
            'Content-Type: application/json\r\nContent-Length: 100\r\n\r\n{"cred',
          () => setTimeout(() => socket.destroy(), 50),
        ),
      );
      socket.on('close', () => setTimeout(done, 50));
    });
    expect((await http(app).get('/api/join/%E0%A4%A')).status).toBe(400);
    expect((await google('good:a@x.dev')).status).toBe(200);
    expect(errors).not.toHaveBeenCalled();
  });

  it('writes down what was refused, with ids and without secrets', async () => {
    await start({ ANONYMOUS_WRITES_PER_MINUTE: 1 });
    await http(app).get('/api/me');
    await http(app).get('/api/calendar/not-a-token.ics');
    expect(securityLog()).toEqual([]);

    for (const path of [
      '/api/join/some-code',
      '/api/join/some-code/request',
      '/api/auth/google?returnTo=/join/some-code',
    ])
      await request(app.getHttpServer()).post(path).send({});
    await google('bad-credential-token');
    await http(app)
      .post('/api/auth/logout')
      .set('X-Forwarded-For', '203.0.113.7');
    expect(securityLog()).toEqual([
      expect.objectContaining({
        event: 'origin-refused',
        path: '/api/join/[secret]',
      }),
      expect.objectContaining({
        event: 'origin-refused',
        path: '/api/join/[secret]/request',
      }),
      expect.objectContaining({
        event: 'origin-refused',
        path: '/api/auth/google',
      }),
      expect.objectContaining({
        event: 'sign-in-refused',
        ip: '203.0.113.7',
        path: '/api/auth/google',
      }),
      expect.objectContaining({
        event: 'rate-limited',
        path: '/api/auth/logout',
      }),
    ]);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/bad-cred|some-code/);
  });

  it('writes down whose role changed and who was removed from a club, with ids only', async () => {
    await start();
    const { id: workspaceId } = await createClub(prisma);
    const boss = await person(workspaceId, 'boss@x.dev');
    await prisma.member.updateMany({ data: { role: 'admin' } });
    const { user, member } = await addPerson(prisma, workspaceId, {
      email: 'linh@x.dev',
    });
    const invited = await prisma.member.create({
      data: {
        workspaceId,
        email: 'linh.2@x.dev',
        role: 'admin',
        capabilities: [],
        invitedById: member.id,
      },
    });
    const { id: spaceId } = await createShow(prisma, workspaceId, {
      admins: [invited.id],
    });
    const path = `/api/workspaces/${workspaceId}/members/${member.id}`;
    await boss.patch(path, { role: 'admin' }).expect(200);
    await boss.patch(path, { capabilities: ['Bass'] }).expect(200);
    await boss.delete(path).expect(204);

    const line = (event: string, targetId: string, more = {}) => ({
      event,
      userId: boss.userId,
      targetId,
      traceId: expect.any(String) as string,
      ...more,
    });
    expect(securityLog()).toEqual([
      line('role-changed', user.id),
      line('member-removed', user.id),
      // What the invitation they sent has lost with them.
      line('role-changed', invited.id),
      line('show-role-changed', invited.id, { spaceId }),
    ]);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/@|linh|boss/);
  });

  describe('limits', () => {
    it('count what one person writes on all routes together, and nobody else', async () => {
      await start({ WRITES_PER_MINUTE: 5 });
      const club = await createClub(prisma);
      const busy = await person(club.id, 'busy@x.dev');
      const other = await person(club.id, 'other@x.dev');
      const link = `/api/workspaces/${club.id}/calendar-link`;
      const statuses: number[] = [];
      for (let i = 0; i < 2; i++) {
        statuses.push((await busy.post(link)).status);
        statuses.push((await busy.delete(link)).status);
        statuses.push((await busy.post('/api/join/x')).status);
      }
      expect(statuses.slice(0, 5)).not.toContain(429);
      expect(statuses[5]).toBe(429);
      expect(securityLog()).toEqual([
        expect.objectContaining({ event: 'rate-limited', userId: busy.userId }),
      ]);

      expect((await busy.get('/api/me')).status).toBe(200);
      expect((await other.post(link)).status).toBe(201);
    });

    it('count all requests of an address, on every route', async () => {
      await start({ REQUESTS_PER_MINUTE: 3 });
      const statuses: number[] = [];
      for (const path of ['auth/config', 'health', 'auth/config', 'health'])
        statuses.push((await http(app).get(`/api/${path}`)).status);
      expect(statuses).toEqual([200, 200, 200, 429]);
    });

    it('leave room for a room full of newcomers behind one address', async () => {
      const { ANONYMOUS_WRITES_PER_MINUTE, GOOGLE_SIGN_INS_PER_MINUTE } =
        envSchema.parse({});
      await start({ ANONYMOUS_WRITES_PER_MINUTE, GOOGLE_SIGN_INS_PER_MINUTE });
      const junk: number[] = [];
      for (let i = 0; i < 99; i++)
        junk.push((await google('bad-credential-token')).status);
      expect(new Set(junk)).toEqual(new Set([401]));
      expect((await google('good:new@x.dev')).status).toBe(200);
      expect((await google('good:late@x.dev')).status).toBe(429);
      expect((await google('good:late@x.dev', '203.0.113.8')).status).toBe(200);
    });

    it('stop other writes without a session earlier than Google sign-in', async () => {
      await start({
        ANONYMOUS_WRITES_PER_MINUTE: 2,
        GOOGLE_SIGN_INS_PER_MINUTE: 4,
      });
      const statuses: number[] = [];
      for (let i = 0; i < 4; i++)
        statuses.push(
          (
            await http(app)
              .post('/api/auth/logout')
              .set('X-Forwarded-For', '203.0.113.7')
          ).status,
        );
      expect(statuses).toEqual([204, 204, 429, 429]);
      expect((await google('good:a@x.dev')).status).toBe(200);
    });

    it('take one IPv6 network for one address', async () => {
      await start({ GOOGLE_SIGN_INS_PER_MINUTE: 1 });
      expect((await google('good:a@x.dev', '2001:db8:1:2::1')).status).toBe(
        200,
      );
      expect(
        (await google('good:a@x.dev', '2001:db8:1:2:a:b:c:d')).status,
      ).toBe(429);
      expect((await google('good:a@x.dev', '2001:db8:1:3::1')).status).toBe(
        200,
      );
    });

    it('believe X-Forwarded-For only from the proxy', async () => {
      await start();
      const trusts = app
        .getHttpAdapter()
        .getInstance()
        .get('trust proxy fn') as (ip: string) => boolean;
      expect(trusts('127.0.0.1')).toBe(true);
      expect(trusts('192.168.1.20')).toBe(false);
      expect(trusts('::ffff:192.168.1.20')).toBe(false);

      await start({ TRUSTED_PROXY: [], GOOGLE_SIGN_INS_PER_MINUTE: 1 });
      expect((await google('good:a@x.dev', '198.51.100.1')).status).toBe(200);
      expect((await google('good:a@x.dev', '198.51.100.2')).status).toBe(429);
    });
  });

  describe('database file', () => {
    // Not the one of the other tests, so that this runs with `yarn test:online` as well.
    const file = resolve(__dirname, `edge-${process.pid}.db`);
    /** Another program that has the file open, such as a database browser. */
    const open = (url = file) => new PrismaBetterSqlite3({ url }).connect();
    let other: Awaited<ReturnType<typeof open>>;
    beforeAll(() => copyFileSync(migrated(), file), 60_000);
    afterAll(() => {
      for (const end of ['', '-wal', '-shm', '.pictures'])
        rmSync(file + end, { force: true, recursive: true });
    });
    beforeEach(async () => {
      await start({ DATABASE_URL: `file:${file}`, DATABASE_TOKEN: null });
      other = await open();
    });
    afterEach(() => other.dispose());

    const column = async (sql: string, from = other) => {
      const { rows } = await from.queryRaw({ sql, args: [], argTypes: [] });
      return rows.map(([value]) => value);
    };
    const users = (from = other) =>
      column('SELECT email FROM User ORDER BY email', from);
    const whileReading = async (work: () => Promise<void>) => {
      await other.executeScript('BEGIN');
      await users();
      await work();
      await other.executeScript('COMMIT');
    };

    it('can be read by another program while people save', async () => {
      expect(await column('PRAGMA journal_mode')).toEqual(['wal']);
      await whileReading(async () => {
        expect((await google('good:a@x.dev')).status).toBe(200);
        expect((await http(app).get('/api/health')).status).toBe(200);
      });
      expect((await google('good:b@x.dev')).status).toBe(200);
      expect(await users()).toEqual(['a@x.dev', 'b@x.dev']);
    });

    it('goes on working after a save that could not be finished', async () => {
      // Without WAL a reader makes COMMIT itself fail, which is also what a full disk does.
      await other.dispose();
      await prisma.$queryRaw`PRAGMA journal_mode = DELETE`;
      other = await open();
      await whileReading(async () => {
        expect((await google('good:lost@x.dev')).status).toBe(500);
      });
      expect((await google('good:a@x.dev')).status).toBe(200);
      expect((await http(app).get('/api/health')).status).toBe(200);
      expect(await users()).toEqual(['a@x.dev']);
    });

    it('is reported by /health when nothing can be saved', async () => {
      await other.executeScript('BEGIN IMMEDIATE');
      expect((await http(app).get('/api/health')).status).toBe(503);
      await other.executeScript('ROLLBACK');
      expect((await http(app).get('/api/health')).status).toBe(200);
    });

    it('is copied completely by db:backup, for this account only', async () => {
      expect((await google('good:newest@x.dev')).status).toBe(200);
      const root = resolve(__dirname, '..');
      const cwd = mkdtempSync(join(__dirname, 'backup-'));
      // It has to work from any folder, and tsx reads the settings of the one it is started in.
      writeFileSync(join(cwd, 'tsconfig.json'), '{}');
      try {
        const said = execFileSync(
          join(root, 'node_modules/.bin/tsx'),
          [join(root, 'scripts/backup-db.ts')],
          { cwd, env: { ...process.env, DATABASE_URL: `file:${file}` } },
        ).toString();
        expect(said).toContain(`copy ${file}.pictures as well`);
        const [name] = readdirSync(join(cwd, 'backups'));
        const path = join(cwd, 'backups', name);
        expect(statSync(path).mode & 0o777).toBe(0o600);
        const copy = await open(path);
        expect(await column('PRAGMA integrity_check', copy)).toEqual(['ok']);
        expect(await users(copy)).toEqual(['newest@x.dev']);
        await copy.dispose();
      } finally {
        rmSync(cwd, { recursive: true });
      }
    });
  });

  /** What a server does whose database is online. The rest of the way there: src/database/online/online-database.spec.ts. */
  describe('database online', () => {
    let lab: Awaited<ReturnType<typeof onlineLab>>;
    beforeAll(() => void migrated(), 60_000);
    beforeEach(async () => {
      lab = await onlineLab();
      await start({
        DATABASE_URL: lab.turso.url,
        DATABASE_TOKEN: TOKEN,
        ANONYMOUS_WRITES_PER_MINUTE: 1_000,
      });
    });
    afterEach(async () => {
      lab.turso.recover();
      for (const each of running.splice(0)) await each.close();
      await lab.close();
    });
    const users = () =>
      lab.turso.db
        .prepare('SELECT email FROM User ORDER BY email')
        .pluck()
        .all();
    const problem = (res: request.Response) => {
      const { reason, saved, code } = res.body as ProblemDto;
      return [res.status, code, reason, saved, res.headers['retry-after']];
    };

    it('holds what people save, and a script can read it meanwhile', async () => {
      expect((await google('good:a@x.dev')).status).toBe(200);
      const script = lab.open({ claims: 'change' });
      expect(await script.prisma.user.count()).toBe(1);
      expect((await google('good:b@x.dev')).status).toBe(200);
      expect(users()).toEqual(['a@x.dev', 'b@x.dev']);
      expect(copyOf(prisma.online!)).toEqual(everything(lab.turso.db));
    });

    it('goes on working after a save that could not be finished', async () => {
      expect((await google('good:a@x.dev')).status).toBe(200);
      lab.turso.fail('blocked');
      expect(problem(await google('good:lost@x.dev'))).toEqual([
        503,
        'unavailable',
        'database-full',
        'no',
        '3',
      ]);
      expect((await http(app).get('/api/auth/config')).status).toBe(200);
      expect((await google('good:b@x.dev')).status).toBe(200);
      expect(users()).toEqual(['a@x.dev', 'b@x.dev']);
      // Not an error of this server, and nothing to look for in its log.
      expect(JSON.stringify(errors.mock.calls)).not.toMatch(/\bat\b.*\.ts/);
    });

    it('lets everybody read on while no session can be made longer or ended', async () => {
      const club = await createClub(prisma);
      const old = await person(club.id, 'old@x.dev');
      const over = await person(club.id, 'over@x.dev');
      const soon = new Date(Date.now() + 86_400_000);
      await prisma.session.updateMany({
        where: { userId: old.userId },
        data: { expiresAt: soon },
      });
      await prisma.session.updateMany({
        where: { userId: over.userId },
        data: { expiresAt: new Date(1) },
      });
      for (const fault of ['blocked-writes', 'silent'] as const) {
        for (let i = 0; i < 20; i++) lab.turso.fail(fault);
        const began = Date.now();
        const me = await old.get('/api/me').expect(200);
        expect(me.headers['set-cookie']).toHaveLength(1);
        await over.get('/api/me').expect(401);
        expect(Date.now() - began).toBeLessThan(4_000);
        lab.turso.recover();
        await new Promise((next) => setTimeout(next, 3_100));
      }
      await old.get('/api/me').expect(200);
      await over.get('/api/me').expect(401);
      // Nobody waited for these two saves.
      let left = await prisma.session.findMany();
      for (let i = 0; i < 100 && left.length > 1; i++) {
        await new Promise((next) => setTimeout(next, 100));
        left = await prisma.session.findMany();
      }
      expect(left.map(({ userId }) => userId)).toEqual([old.userId]);
      expect(left[0].expiresAt.getTime()).toBeGreaterThan(soon.getTime());
    }, 30_000);

    it('lets people leave a shared computer while nothing can be saved', async () => {
      const club = await createClub(prisma);
      const left = await person(club.id, 'left@x.dev');
      const stays = await person(club.id, 'stays@x.dev');
      const rows = () =>
        lab.turso.db.prepare('SELECT count(*) FROM Session').pluck().get();
      for (const fault of ['blocked-writes', 'silent'] as const) {
        await left.get('/api/me').expect(200);
        const again = await app
          .get(SessionsService)
          .create(prisma, left.userId);
        const before = rows();
        for (let i = 0; i < 20; i++) lab.turso.fail(fault);
        const began = Date.now();
        const out = await left.post('/api/auth/logout').expect(204);
        expect(Date.now() - began).toBeLessThan(4_000);
        expect(out.headers['set-cookie'][0]).toMatch(/_sid=; .*1970/);
        expect(out.headers['clear-site-data']).toBe('"cache"');
        // Also not with a cookie that somebody has kept, and others go on.
        await left.get('/api/me').expect(401);
        await stays.get('/api/me').expect(200);
        if (fault === 'blocked-writes') {
          // On all devices is a promise that this server alone can't keep.
          const all = await stays.post('/api/auth/logout-everywhere');
          expect(all.status).toBe(503);
          expect(all.headers['set-cookie']).toBeUndefined();
        }
        expect(rows()).toBe(before);

        lab.turso.recover();
        // By itself, also when nobody asks for anything any more.
        for (let i = 0; i < 400 && rows() === before; i++)
          await new Promise((next) => setTimeout(next, 100));
        expect(rows()).toBe((before as number) - 1);
        await left.get('/api/me').expect(401);
        left.get = http(app, `${sessionCookieName(loadEnv())}=${again}`).get;
        left.post = http(app, `${sessionCookieName(loadEnv())}=${again}`).post;
      }
    }, 60_000);

    it('saves a change once that the line delivers twice', async () => {
      const club = await createClub(prisma);
      const { userId, post } = await person(club.id, 'a@x.dev');
      await prisma.member.updateMany({ data: { role: 'admin' } });
      const name = 'Đêm nhạc';
      const eventAt = new Date(Date.now() + 86_400_000).toISOString();
      await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      lab.turso.fail('twice');
      const made = await post(`/api/workspaces/${club.id}/spaces`, {
        name,
        eventAt,
      });
      expect(made.status).toBe(201);
      expect(await prisma.space.count()).toBe(1);
      expect(copyOf(prisma.online!)).toEqual(everything(lab.turso.db));
    });

    it('keeps the bytes of a picture as long as its row may be there', async () => {
      const club = await createClub(prisma);
      const { userId } = await person(club.id, 'a@x.dev');
      const { id: member } = await prisma.member.findFirstOrThrow({
        where: { userId },
      });
      const show = await createShow(prisma, club.id, { members: [member] });
      const token = await app.get(SessionsService).create(prisma, userId);
      const cookie = `${sessionCookieName(loadEnv())}=${token}`;
      const path = `/api/spaces/${show.id}/backstage/${randomUUID()}`;
      const send = () =>
        request(app.getHttpServer())
          .put(path)
          .set({ Origin: TEST_ORIGIN, Cookie: cookie })
          .attach('picture', A_PICTURE, 'picture.jpg')
          .attach('small', A_PICTURE, 'small.jpg');
      const look = () => http(app, cookie).get(`${path}/small`);
      // The bytes arrive, then the row, but nobody hears of it.
      const cut = ['cut-before', 'cut-before'] as const;
      lab.turso.fail('none', 'cut-after', ...cut, ...cut, ...cut);
      expect(problem(await send()).slice(2, 4)).toEqual([
        'database-away',
        'unknown',
      ]);
      lab.turso.recover();
      await new Promise((next) => setTimeout(next, 3_100));
      const again = await send();
      expect([again.status, again.body]).toEqual([200, { isThere: true }]);
      expect((await look()).status).toBe(200);

      // The row arrives twice, and the second one is told that somebody was faster.
      const twice = path.replace(/[^/]+$/, randomUUID());
      lab.turso.fail('none', 'twice');
      const sent = await request(app.getHttpServer())
        .put(twice)
        .set({ Origin: TEST_ORIGIN, Cookie: cookie })
        .attach('picture', A_PICTURE, 'picture.jpg')
        .attach('small', A_PICTURE, 'small.jpg');
      expect(sent.status).toBe(200);
      expect((await http(app, cookie).get(`${twice}/small`)).status).toBe(200);

      // Refused for good: then nobody needs them.
      const bytes = () =>
        lab.turso.db.prepare('SELECT count(*) FROM _lossify_pictures').pluck();
      const before = bytes().get();
      lab.turso.fail('none', 'blocked-writes');
      const other = request(app.getHttpServer())
        .put(`/api/spaces/${show.id}/backstage/${randomUUID()}`)
        .set({ Origin: TEST_ORIGIN, Cookie: cookie })
        .attach('picture', A_PICTURE, 'picture.jpg')
        .attach('small', A_PICTURE, 'small.jpg');
      expect(problem(await other).slice(2, 4)).toEqual(['database-full', 'no']);
      expect(bytes().get()).toBe(before);
    }, 30_000);

    it('is not asked by /health, so that a check neither wakes nor breaks anything', async () => {
      // What a server does by itself after somebody has used it.
      for (let before = -1; before !== lab.turso.counts.requests;) {
        before = lab.turso.counts.requests;
        await new Promise((next) => setTimeout(next, 300));
      }
      await prisma.online!.release();
      lab.turso.resetCounts();
      lab.turso.fail('silent');
      const res = await http(app).get('/api/health').expect(200);
      expect(res.body).toEqual({ status: 'ok', db: 'ok' });
      expect(lab.turso.counts.requests).toBe(0);
    });

    it('says to a change that another process saves now, and lets nobody read what is old', async () => {
      const club = await createClub(prisma);
      const { get, post } = await person(club.id, 'a@x.dev');
      const link = `/api/workspaces/${club.id}/calendar-link`;
      expect((await post(link)).status).toBe(201);
      const script = lab.open({ claims: 'change' });
      await script.prisma.workspace.updateMany({ data: { name: 'Changed' } });
      expect(problem(await post(link))).toEqual([
        503,
        'unavailable',
        'server-waking',
        'no',
        '3',
      ]);
      // A query has nothing to save.
      expect(problem(await get('/api/me'))).toEqual([
        503,
        'unavailable',
        'server-waking',
        undefined,
        '3',
      ]);
      await script.prisma.$disconnect();
      await new Promise((next) => setTimeout(next, 1_100));
      const me = await get('/api/me').expect(200);
      expect(me.body.memberships[0].workspaceName).toBe('Changed');
    });

    it('is let go when the server stops, so that the next one need not wait', async () => {
      expect((await google('good:a@x.dev')).status).toBe(200);
      const holder = () =>
        lab.turso.db
          .prepare('SELECT holder FROM _lossify_writer')
          .pluck()
          .get();
      expect(holder()).not.toBe('');
      await running.pop()!.close();
      expect(holder()).toBe('');
    });

    it('is copied completely by db:backup, with the pictures, for this account only', async () => {
      expect((await google('good:newest@x.dev')).status).toBe(200);
      const root = resolve(__dirname, '..');
      const cwd = mkdtempSync(join(__dirname, 'backup-'));
      writeFileSync(join(cwd, 'tsconfig.json'), '{}');
      try {
        const { stdout } = await promisify(execFile)(
          join(root, 'node_modules/.bin/tsx'),
          [join(root, 'scripts/backup-db.ts')],
          {
            cwd,
            env: {
              ...process.env,
              DATABASE_URL: lab.turso.url,
              DATABASE_TOKEN: TOKEN,
            },
          },
        );
        expect(stdout).toContain('0 backstage pictures are in it');
        expect(stdout).not.toContain(TOKEN);
        const [name] = readdirSync(join(cwd, 'backups'));
        const path = join(cwd, 'backups', name);
        expect(statSync(path).mode & 0o777).toBe(0o600);
        const copy = await new PrismaBetterSqlite3({ url: path }).connect();
        const { rows } = await copy.queryRaw({
          sql: 'SELECT email FROM User',
          args: [],
          argTypes: [],
        });
        expect(rows).toEqual([['newest@x.dev']]);
        await copy.dispose();
        // The server has not noticed.
        expect((await google('good:later@x.dev')).status).toBe(200);
      } finally {
        rmSync(cwd, { recursive: true });
      }
    });
  });

  describe('behind a host that adds a secret', () => {
    const ORIGIN_SECRET = 'a-secret-of-forty-characters-for-a-test!';
    const ask = (path: string, headers: Record<string, string> = {}) =>
      request(app.getHttpServer()).get(path).set(headers);

    it('answers nobody else, except whether it runs', async () => {
      await start({ ORIGIN_SECRET });
      for (const sent of ['', 'x', `${ORIGIN_SECRET}x`, ORIGIN_SECRET.slice(1)])
        for (const path of ['/api/me', '/api/events', '/', '/api/health/x']) {
          const res = await ask(path, { [ORIGIN_SECRET_HEADER]: sent });
          expect(res.status).toBe(403);
          // The host counts every byte.
          expect(res.headers).toEqual({
            connection: 'close',
            'content-length': '0',
          });
        }
      const plain = await request(app.getHttpServer()).post('/api/health');
      expect(plain.status).toBe(403);
      expect((await ask('/api/health')).status).toBe(200);
      const right = { [ORIGIN_SECRET_HEADER]: ORIGIN_SECRET };
      expect((await ask('/api/auth/config', right)).status).toBe(200);
      expect(JSON.stringify(log.mock.calls)).not.toContain(ORIGIN_SECRET);
    });

    it('tells its host that it runs, however often, and asks no database for it', async () => {
      const lab = await onlineLab();
      try {
        await start({
          ORIGIN_SECRET,
          DATABASE_URL: lab.turso.url,
          DATABASE_TOKEN: TOKEN,
          REQUESTS_PER_MINUTE: 3,
        });
        await prisma.online!.release();
        lab.turso.resetCounts();
        const cookie = `${sessionCookieName(loadEnv())}=${'a'.repeat(43)}`;
        const answers = [];
        for (let i = 0; i < 400; i++)
          answers.push(await ask('/api/health', i % 2 ? { cookie } : {}));
        expect(new Set(answers.map(({ status }) => status))).toEqual(
          new Set([200]),
        );
        expect(answers[0].body).toEqual({ status: 'ok', db: 'ok' });
        expect(answers[0].headers).not.toHaveProperty('x-trace-id');
        expect(lab.turso.counts.requests).toBe(0);
      } finally {
        for (const each of running.splice(0)) await each.close();
        await lab.close();
      }
    });

    it('takes a change from its page, and not from the same page under another address', async () => {
      await start({ ORIGIN_SECRET, APP_ORIGIN: 'https://club.example' });
      const leave = async (headers: Record<string, string>) => {
        const res = await request(app.getHttpServer())
          .post('/api/auth/logout')
          .set({ [ORIGIN_SECRET_HEADER]: ORIGIN_SECRET, ...headers });
        return res.status;
      };
      const same = { 'Sec-Fetch-Site': 'same-origin' };
      expect(await leave({ ...same, Origin: 'https://club.example' })).toBe(
        204,
      );
      expect(await leave(same)).toBe(204);
      expect(
        await leave({ ...same, Origin: 'https://club-old1.example' }),
      ).toBe(403);
      expect(await leave({ Origin: 'https://club-old1.example' })).toBe(403);
    });

    it('believes it, and only it, who the visitor is', async () => {
      await start({ ORIGIN_SECRET, GOOGLE_SIGN_INS_PER_MINUTE: 1 });
      const signIn = async (headers: Record<string, string>) => {
        const res = await http(app)
          .post('/api/auth/google', { credential: 'bad-credential-token' })
          .set({ [ORIGIN_SECRET_HEADER]: ORIGIN_SECRET, ...headers });
        return res.status;
      };
      const from = (ip: string) => ({ 'X-Vercel-Forwarded-For': ip });
      expect(await signIn(from('203.0.113.7'))).toBe(401);
      expect(
        await signIn({ ...from('203.0.113.7'), 'X-Forwarded-For': '1.2.3.4' }),
      ).toBe(429);
      expect(await signIn(from('203.0.113.8'))).toBe(401);
      expect(await signIn({ 'X-Real-IP': '203.0.113.9' })).toBe(401);
      expect(await signIn({ 'X-Real-IP': '203.0.113.9' })).toBe(429);
      // Everybody without an address together.
      expect(await signIn({ 'X-Forwarded-For': '1.2.3.4' })).toBe(401);
      expect(await signIn(from('1.2.3.4, 5.6.7.8'))).toBe(429);
      expect(await signIn(from('not-an-address'))).toBe(429);
      expect(securityLog()[0]).toMatchObject({ ip: '203.0.113.7' });
    });
  });

  it('begins with the club that its settings name, and corrects it until somebody is in', async () => {
    const settings = {
      FIRST_CLUB_NAME: 'CLB Âm nhạc',
      FIRST_ADMIN_EMAIL: 'Boss@Club.example',
    };
    await start();
    const next = async (more: Partial<Env>) => {
      const second = await createTestApp((builder) =>
        builder.overrideProvider(ENV).useValue({ ...loadEnv(), ...more }),
      );
      running.push(second.app);
      return second.prisma;
    };
    const clubs = async (db: PrismaService) =>
      db.workspace.findMany({
        select: {
          name: true,
          inviteCode: true,
          members: { select: { email: true, role: true, userId: true } },
        },
      });
    const wanted = (email: string, userId: string | null = null) => [
      {
        name: 'CLB Âm nhạc',
        inviteCode: null,
        members: [{ email, role: 'admin', userId }],
      },
    ];
    // A letter too many: nobody could get in.
    const wrong = { FIRST_CLUB_NAME: 'CLB', FIRST_ADMIN_EMAIL: 'bosss@x.dev' };
    expect(await clubs(await next(wrong))).toHaveLength(1);
    const right = await next(settings);
    expect(await clubs(right)).toEqual(wanted('boss@club.example'));
    const last = await next(settings);
    const said = log.mock.calls.join('\n').match(/\w+ the first club/g);
    expect(said).toEqual(['Made the first club', 'Corrected the first club']);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/boss+@/i);

    // From the day on which its admin is in, the settings do nothing.
    const { id: userId } = await last.user.create({
      data: { email: 'boss@club.example', name: 'Boss' },
    });
    await last.member.updateMany({ data: { userId, joinedAt: new Date() } });
    expect(await clubs(await next(wrong))).toEqual(
      wanted('boss@club.example', userId),
    );

    await resetDb(prisma);
    await expect(
      next({ ...settings, FIRST_ADMIN_EMAIL: 'nobody' }),
    ).rejects.toThrow('FIRST_ADMIN_EMAIL');
  });

  it('keeps quiet connections longer than a proxy, and ends all the same when it has to', async () => {
    await start();
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer();
    expect(server.keepAliveTimeout).toBeGreaterThan(120_000);
    const socket = connect((server.address() as AddressInfo).port, '127.0.0.1');
    let answer = '';
    socket.setEncoding('utf8').on('data', (text: string) => (answer += text));
    // Still on its way when the server has to stop.
    socket.write(
      `POST /api/auth/logout HTTP/1.1\r\nHost: x\r\nOrigin: ${TEST_ORIGIN}\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{`,
    );
    await new Promise((next) => setTimeout(next, 200));
    const began = Date.now();
    const closed = app.close();
    await new Promise((next) => setTimeout(next, 200));
    socket.write('}');
    await closed;
    expect(Date.now() - began).toBeLessThan(5_000);
    expect(answer).toMatch(/^HTTP\/1\.1 204 /);
    running = [];
  });

  it('makes long answers smaller where it is asked to, and only those', async () => {
    await start({ COMPRESS: true });
    const club = await createClub(prisma);
    for (let i = 0; i < 20; i++)
      await addPerson(prisma, club.id, { email: `${i}@x.dev` });
    const { get } = await person(club.id, 'a@x.dev');
    await prisma.member.updateMany({ data: { role: 'admin' } });
    const path = `/api/workspaces/${club.id}/members`;
    const [small, plain] = [
      await get(path).set('Accept-Encoding', 'gzip, br'),
      await get(path).set('Accept-Encoding', 'identity'),
    ];
    expect(small.headers).toMatchObject({
      'content-encoding': 'gzip',
      'content-type': 'application/json; charset=utf-8',
    });
    for (const { headers } of [small, plain]) {
      expect(headers.vary).toMatch(/Accept-Encoding/);
      expect(headers['cache-control']).toBe('no-store');
    }
    expect(small.body).toEqual(plain.body);
    expect(small.body).toHaveLength(21);
    expect(Number(small.headers['content-length'])).toBeLessThan(
      Number(plain.headers['content-length']) / 3,
    );
    const short = await get('/api/health').set('Accept-Encoding', 'gzip');
    expect(short.headers).not.toHaveProperty('content-encoding');

    await start();
    const { headers } = await http(app)
      .get('/api/me')
      .set('Accept-Encoding', 'gzip');
    expect(headers.vary ?? '').not.toMatch(/Accept-Encoding/);
  });

  describe('page', () => {
    const scripts = [
      'document.title = "a"\n',
      ' loadFirstScreen([["^/app"]]) ',
    ];
    const html = `<!doctype html><script>${scripts[0]}</script><meta name="description" content="Old" /><title>Lossify</title><script src="/assets/app-1.js"></script><script type="module">${scripts[1]}</script><div id="root"></div>`;
    let WEB_DIR: string;

    beforeAll(() => {
      WEB_DIR = mkdtempSync(join(__dirname, 'web-'));
      mkdirSync(join(WEB_DIR, 'assets'));
      writeFileSync(join(WEB_DIR, 'index.html'), html);
      writeFileSync(join(WEB_DIR, 'sw.js'), 'self');
      writeFileSync(join(WEB_DIR, '.env'), 'SECRET=1');
      writeFileSync(join(WEB_DIR, 'assets/app-1.js'), 'export {}');
    });
    afterAll(() => rmSync(WEB_DIR, { recursive: true }));

    const policyOf = (header: string) =>
      new Map(
        header.split(';').map((part) => {
          const [name, ...values] = part.split(' ');
          return [name, values];
        }),
      );

    /** The title and what stands in the meta tags, as a browser reads it. */
    const cardOf = (text: string) => {
      const read = (value: string) =>
        value
          .replaceAll('&lt;', '<')
          .replaceAll('&gt;', '>')
          .replaceAll('&quot;', '"')
          .replaceAll('&#39;', "'")
          .replaceAll('&amp;', '&');
      const tags = text.matchAll(
        /<meta (?:name|property)="([^"]*)" content="([^"]*)" \/>/g,
      );
      const [, title] = /<title>([^<]*)<\/title>/.exec(text) ?? [];
      return {
        title: read(title),
        ...Object.fromEntries(
          [...tags].map(([, key, value]) => [key, read(value)]),
        ),
      } as Record<string, string>;
    };
    const withoutCard = (text: string) =>
      text.replace(/\s*<(meta [^>]*|title>[^<]*<\/title)>/g, '');

    it('is the answer to every address of the app, with a policy for its own scripts', async () => {
      await start({ WEB_DIR });
      for (const path of ['/', '/login', '/app/shows/1/lineup', '/apiary']) {
        const res = await http(app).get(path);
        expect(res.status).toBe(200);
        // The page itself, with what a chat shows of a link to it.
        expect(withoutCard(res.text)).toBe(withoutCard(html));
        expect(cardOf(res.text)).toMatchObject({
          title: 'Lossify',
          'og:title': 'Lossify',
          'og:url': `${TEST_ORIGIN}/`,
        });
        expect(res.headers).not.toHaveProperty('x-robots-tag');
        expect(res.headers).toMatchObject({
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-cache',
          'x-content-type-options': 'nosniff',
          'x-frame-options': 'DENY',
          'referrer-policy': 'strict-origin-when-cross-origin',
          'cross-origin-opener-policy': 'same-origin-allow-popups',
        });
        expect(res.headers['permissions-policy']).toMatch(
          /^microphone=\(\), .*, autoplay=\(self "https:\/\/www\.youtube\.com" .*, screen-wake-lock=\(self\), camera=\(self\)$/,
        );
        const policy = policyOf(res.headers['content-security-policy']);
        expect(policy.get('default-src')).toEqual(["'none'"]);
        expect(policy.get('frame-ancestors')).toEqual(["'none'"]);
        expect(policy.get('script-src')?.slice(0, 3)).toEqual([
          "'self'",
          ...scripts.map(
            (code) =>
              `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
          ),
        ]);
        expect(policy.get('script-src')?.join()).not.toMatch(/unsafe/);
        // What the browser loads from Google: sign-in, one page, the pictures and the originals of Drive. SECURITY.md
        // names it.
        const google = 'https://accounts.google.com/gsi/';
        expect(policy.get('frame-src')).toEqual([
          'https://www.youtube.com',
          'https://open.spotify.com',
          'https://w.soundcloud.com',
          google,
          'https://drive.google.com/embeddedfolderview',
          'https://drive.google.com/uc',
          'https://drive.usercontent.google.com/download',
        ]);
        expect(policy.get('connect-src')).toEqual([
          "'self'",
          google,
          'https://lh3.googleusercontent.com',
        ]);
        expect(policy.get('img-src')).toEqual([
          "'self'",
          'data:',
          'https://*.googleusercontent.com',
        ]);
        expect(res.headers['permissions-policy']).not.toMatch(/google/);
        expect(policy.has('upgrade-insecure-requests')).toBe(false);
      }
    });

    describe('of a link into a club', () => {
      const invite = 'invite-of-the-club';
      const ask = 'ask-link-of-the-club';
      const setup = async (name: string) => {
        await start({ WEB_DIR, APP_ORIGIN: 'https://club.example' });
        const { id } = await createClub(prisma, name);
        const change = (data: object) =>
          prisma.workspace.update({ where: { id }, data });
        await change({
          inviteCode: invite,
          inviteExpiresAt: new Date(Date.now() + 60_000),
          askCode: ask,
          askOpen: true,
        });
        return { change };
      };
      const open = async (path: string) => {
        const res = await http(app).get(path);
        expect(res.status).toBe(200);
        expect(res.headers['x-robots-tag']).toBe('noindex');
        expect(res.headers['cache-control']).toBe('no-cache');
        expect(withoutCard(res.text)).toBe(withoutCard(html));
        return cardOf(res.text);
      };

      it('names the club and says what the link is for', async () => {
        const { change } = await setup('CLB Âm nhạc');
        expect(await open(`/join/${ask}`)).toEqual({
          title: 'Đăng ký tham gia CLB Âm nhạc',
          description:
            'Đăng nhập bằng Google, chọn giọng hát, nhạc cụ rồi đăng ký. Câu lạc bộ sẽ duyệt.',
          'og:type': 'website',
          'og:site_name': 'Lossify',
          'og:title': 'Đăng ký tham gia CLB Âm nhạc',
          'og:description':
            'Đăng nhập bằng Google, chọn giọng hát, nhạc cụ rồi đăng ký. Câu lạc bộ sẽ duyệt.',
          'og:url': `https://club.example/join/${ask}`,
          'og:image': 'https://club.example/share-card.png',
          'og:image:width': '1200',
          'og:image:height': '630',
          'twitter:card': 'summary_large_image',
        });
        expect(await open(`/join/${invite}?fbclid=x`)).toMatchObject({
          'og:title': 'Tham gia CLB Âm nhạc',
          'og:description': 'Mở link và đăng nhập để vào câu lạc bộ.',
          'og:url': `https://club.example/join/${invite}`,
        });

        // A link that opens nothing now tells nothing, not even that there was a club.
        await change({ askOpen: false, inviteExpiresAt: new Date() });
        for (const path of [
          `/join/${ask}`,
          `/join/${invite}`,
          '/join/never-was-one',
          '/join/x',
          '/join',
        ])
          expect((await open(path))['og:title']).toBe('Lossify');
      });

      it.each([
        `"><script>alert(1)</script>`,
        "$& $' $` $1 $$",
        `'Rock' & <b>Roll</b> "&amp;"`,
      ])('takes the name %s as text', async (name) => {
        await setup(name);
        const card = await open(`/join/${ask}`);
        expect(card.title).toBe(`Đăng ký tham gia ${name}`);
        expect(card['og:title']).toBe(card.title);
        expect(card['og:image']).toBe('https://club.example/share-card.png');
        const { headers } = await http(app).get(`/join/${ask}`);
        const scripts = policyOf(headers['content-security-policy']);
        const login = await http(app).get('/login');
        expect(scripts).toEqual(
          policyOf(login.headers['content-security-policy']),
        );
      });

      it('is still the page when the database gives no answer', async () => {
        await setup('CLB Âm nhạc');
        const broken = jest
          .spyOn(prisma.workspace, 'findFirst')
          .mockRejectedValue(new Error('disk full'));
        try {
          expect((await open(`/join/${ask}`)).title).toBe('Lossify');
          expect(broken).toHaveBeenCalledTimes(1);
          // Any other address of the app asks the database nothing.
          await open('/join/x');
          await http(app).get('/login');
          expect(broken).toHaveBeenCalledTimes(1);
        } finally {
          broken.mockRestore();
        }
      });
    });

    it('asks for https everywhere once the app is online', async () => {
      await start({ WEB_DIR, APP_ORIGIN: 'https://club.example' });
      const { headers } = await http(app).get('/login');
      expect(headers['content-security-policy']).toMatch(
        /;upgrade-insecure-requests$/,
      );
      expect(headers).toHaveProperty('strict-transport-security');
    });

    it('has files that are kept for good, and a service worker that is not', async () => {
      await start({ WEB_DIR });
      const asset = await http(app).get('/assets/app-1.js');
      expect(asset.headers['cache-control']).toBe(
        'public, max-age=31536000, immutable',
      );
      const worker = await http(app).get('/sw.js');
      expect(worker.status).toBe(200);
      expect(worker.headers['cache-control']).toBe('no-cache');
    });

    it('has its files packed by the build, for browsers that can read that', async () => {
      const code = 'export const title = "Ảnh"';
      writeFileSync(join(WEB_DIR, 'assets/app-2.js'), code);
      writeFileSync(
        join(WEB_DIR, 'assets/app-2.js.br'),
        brotliCompressSync(code),
      );
      await start({ WEB_DIR });
      const load = (path: string, encodings: string) =>
        http(app).get(path).set('Accept-Encoding', encodings);

      const small = await load('/assets/app-2.js', 'gzip, deflate, br, zstd');
      expect(small.status).toBe(200);
      expect(small.text).toBe(code);
      expect(small.headers).toMatchObject({
        'content-encoding': 'br',
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'public, max-age=31536000, immutable',
        vary: 'Accept-Encoding',
      });
      // The proxy packs it, and has to know that the answer depends on the browser.
      const plain = await load('/assets/app-2.js', 'gzip');
      expect(plain.text).toBe(code);
      expect(plain.headers).toMatchObject({ vary: 'Accept-Encoding' });
      expect(plain.headers).not.toHaveProperty('content-encoding');

      const unpacked = await load('/assets/app-1.js', 'br');
      expect(unpacked.text).toBe('export {}');
      expect(unpacked.headers).not.toHaveProperty('content-encoding');
    });

    it('is never given for a file that is missing or hidden, or for the API', async () => {
      await start({ WEB_DIR });
      for (const path of [
        '/assets/app-0.js',
        '/assets/',
        '/favicon.ico',
        '/.env',
        '/assets/../.env',
        '/.git/config',
      ]) {
        const res = await http(app).get(path);
        expect(res.status).toBe(404);
        expect(res.text).toMatch(/^Không có trang này\.\n/);
      }
      for (const path of ['/api', '/api/nothing-here', '/API/me']) {
        const res = await http(app).get(path);
        expect(res.headers['content-type']).toMatch(/problem\+json/);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.headers['content-security-policy']).toMatch(
          /^default-src 'none';frame-ancestors 'none'$/,
        );
      }
      expect((await http(app).post('/login')).status).toBe(404);
    });
  });
});
