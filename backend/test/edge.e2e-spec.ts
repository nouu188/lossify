/* eslint-disable @typescript-eslint/no-unsafe-member-access -- supertest response bodies are untyped JSON */
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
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
import { brotliCompressSync, gzipSync } from 'node:zlib';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, TEST_ORIGIN } from './helpers/http';
import { ENV, envSchema, loadEnv } from '../src/config/env';
import type { Env } from '../src/config/env';
import type { PrismaService } from '../src/database/prisma.service';
import { AiChatsService } from '../src/modules/ai/ai-chats.service';
import { AccountCleanupService } from '../src/modules/identity/account-cleanup.service';
import {
  sessionCookieName,
  SessionsService,
} from '../src/modules/identity/sessions.service';
import { SortCleanupService } from '../src/modules/pictures/sort-cleanup.service';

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

    it('count all requests of an address, but not on a route that skips limits', async () => {
      await start({ REQUESTS_PER_MINUTE: 3 });
      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        expect((await http(app).get('/api/auth/config')).status).toBe(200);
        statuses.push((await http(app).get('/api/health')).status);
      }
      expect(statuses).toEqual([200, 200, 200, 429, 429]);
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
    const file = resolve(loadEnv().DATABASE_URL.replace('file:', ''));
    /** Another program that has the file open, such as a database browser. */
    const open = (url = file) => new PrismaBetterSqlite3({ url }).connect();
    let other: Awaited<ReturnType<typeof open>>;
    beforeEach(async () => {
      await start();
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
