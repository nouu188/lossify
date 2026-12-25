/* eslint-disable @typescript-eslint/no-unsafe-member-access -- supertest response bodies are untyped JSON */
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, loginAs, TEST_ORIGIN } from './helpers/http';
import { DAY } from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import type { LastEventDto, MeDto } from '../src/contracts/api';
import { AccessService } from '../src/common/access.service';

// Dev-login is rate limited to 10/min per IP: this file makes at most 10 dev-login calls in total.
describe('core (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    await app.listen(0);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health is 200 with db ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok' });
  });

  it('GET /api/me without a cookie is 401 auth/required as problem+json', async () => {
    const res = await request(app.getHttpServer()).get('/api/me');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(res.body.code).toBe('auth/required');
    expect(res.body.traceId).toBeDefined();
  });

  it('dev-login with a wrong code is 401 auth/invalid-credential', async () => {
    const res = await http(app).post('/api/auth/dev-login', {
      email: 'x@lossify.local',
      code: 'nope',
    });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('auth/invalid-credential');
  });

  it('dev-login succeeds with an HttpOnly cookie and an empty membership list', async () => {
    const res = await http(app).post('/api/auth/dev-login', {
      email: 'newcomer@lossify.local',
      code: 'test-code-123',
    });
    expect(res.status).toBe(200);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find(
      (c) => c.startsWith('lossify_sid='),
    );
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(res.body.user.email).toBe('newcomer@lossify.local');
    expect(res.body.memberships).toEqual([]);
  });

  it('dev-login shows an invitation to that email and joins nothing by itself', async () => {
    const club = await createClub(prisma);
    const { id } = await prisma.member.create({
      data: {
        workspaceId: club.id,
        userId: null,
        email: 'invitee@lossify.local',
        role: 'member',
        capabilities: [],
      },
    });
    const cookie = await loginAs(app, 'invitee@lossify.local');
    const me = await http(app, cookie).get('/api/me');
    expect(me.status).toBe(200);
    expect(me.body.memberships).toEqual([]);
    expect(me.body.invitations).toEqual([
      { id, workspaceName: club.name, invitedByName: null },
    ]);
  });

  it('the club to open on a new device comes last: where a show is ahead, else the one joined last', async () => {
    const [plays, empty] = [
      await createClub(prisma, 'Plays'),
      await createClub(prisma, 'Joined later'),
    ];
    const email = 'member@lossify.local';
    const { user, member } = await addPerson(prisma, plays.id, { email });
    await prisma.member.create({
      data: {
        workspaceId: empty.id,
        userId: user.id,
        email,
        capabilities: [],
        joinedAt: new Date(Date.now() + 1000),
      },
    });
    const { id } = await createShow(prisma, plays.id, { members: [member.id] });
    const cookie = await loginAs(app, email);
    const last = async () => {
      const me = await http(app, cookie).get('/api/me');
      return (me.body as MeDto).memberships.at(-1)?.workspaceName;
    };
    expect(await last()).toBe('Plays');
    await prisma.space.update({
      where: { id },
      data: { eventAt: new Date(Date.now() - 2 * DAY) },
    });
    expect(await last()).toBe('Joined later');
  });

  it('every link between tables has an index, or deleting a row looks through whole tables', async () => {
    const tables = await prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM sqlite_master WHERE type = 'table'`;
    const bare: string[] = [];
    for (const { name } of tables) {
      const links = await prisma.$queryRaw<{ from: string }[]>`
        SELECT "from" FROM pragma_foreign_key_list(${name})`;
      const indexed = await prisma.$queryRaw<{ name: string }[]>`
        SELECT c.name FROM pragma_index_list(${name}) i, pragma_index_info(i.name) c
        WHERE c.seqno = 0`;
      for (const { from } of links)
        if (!indexed.some((column) => column.name === from))
          bare.push(`${name}.${from}`);
    }
    expect(bare).toEqual([]);
  });

  it('a POST without Origin is 403 origin/forbidden', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/dev-login')
      .send({ email: 'x@lossify.local', code: 'test-code-123' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('origin/forbidden');
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('logout returns 204 and the old cookie then reports auth/session-expired', async () => {
    await addPerson(prisma, (await createClub(prisma)).id, {
      email: 'member@lossify.local',
    });
    const cookie = await loginAs(app, 'member@lossify.local');
    expect((await http(app, cookie).get('/api/me')).status).toBe(200);
    const out = await http(app, cookie).post('/api/auth/logout');
    expect(out.status).toBe(204);
    const after = await http(app, cookie).get('/api/me');
    expect(after.status).toBe(401);
    expect(after.body.code).toBe('auth/session-expired');
  });

  it('malformed JSON is 400 validation/failed as problem+json', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/dev-login')
      .set('Origin', TEST_ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('validation/failed');
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('a schema failure is 422 with field paths', async () => {
    const res = await http(app).post('/api/auth/dev-login', {
      email: 'not-an-email',
      code: 'x',
    });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('validation/failed');
    expect(res.body.errors[0].path).toBe('body.email');
  });

  it('Google login: a verified token signs in; a bad token is 401', async () => {
    const ok = await http(app).post('/api/auth/google', {
      credential: 'good:a@x.dev',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe('a@x.dev');
    // "bad" alone fails the schema (min 10 chars) with 422; use a well-formed but unverifiable credential.
    const bad = await http(app).post('/api/auth/google', {
      credential: 'bad-credential-token',
    });
    expect(bad.status).toBe(401);
    expect(bad.body.code).toBe('auth/invalid-credential');
  });

  it('Google login refuses an email already linked to a different Google account', async () => {
    await prisma.user.create({
      data: {
        email: 'takeover@x.dev',
        name: 'Old owner',
        googleSub: 'g-legacy-owner',
      },
    });
    const res = await http(app).post('/api/auth/google', {
      credential: 'good:takeover@x.dev',
    });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('auth/invalid-credential');
    expect(res.body.detail).toBe(
      'This email is linked to a different Google account. Ask a club admin.',
    );
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: 'takeover@x.dev' },
    });
    expect(user.googleSub).toBe('g-legacy-owner');
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('Google login links an existing email that has no Google account yet', async () => {
    await prisma.user.create({
      data: { email: 'linkme@x.dev', name: 'Link me' },
    });
    const res = await http(app).post('/api/auth/google', {
      credential: 'good:linkme@x.dev',
    });
    expect(res.status).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: 'linkme@x.dev' },
    });
    expect(user.googleSub).toBe('g-linkme@x.dev');
  });

  it('a body over 100 kB is 413 validation/failed as problem+json, not 500', async () => {
    const res = await http(app).post('/api/auth/dev-login', {
      email: `${'a'.repeat(200_000)}@lossify.local`,
      code: 'test-code-123',
    });
    expect(res.status).toBe(413);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(res.body).toMatchObject({
      status: 413,
      code: 'validation/failed',
      detail: 'This is too long to send. Shorten it and try again.',
    });
  });

  it('GET /api/auth/config reports the Google client id, dev login and whether clubs can be started', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/config');
    expect(res.body).toEqual({
      googleClientId: 'test-client.apps.googleusercontent.com',
      devLogin: true,
      clubSignUp: true,
      privacyContact: null,
    });
  });

  it('SSE: a member gets a hello event, and the connection is released after abort', async () => {
    const club = await createClub(prisma);
    await addPerson(prisma, club.id, { email: 'sse@lossify.local' });
    const cookie = await loginAs(app, 'sse@lossify.local');
    const port = (app.getHttpServer().address() as AddressInfo).port;
    const controller = new AbortController();
    const res = await fetch(
      `http://127.0.0.1:${port}/api/events?workspaceId=${club.id}`,
      {
        headers: { cookie, origin: TEST_ORIGIN },
        signal: controller.signal,
      },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
    const reader = res.body!.getReader();
    const { value } = await reader.read();
    expect(new TextDecoder().decode(value)).toMatch(/event: hello/);
    expect(hub.connectionCount).toBe(1);
    controller.abort();
    for (let i = 0; i < 20 && hub.connectionCount !== 0; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(hub.connectionCount).toBe(0);
  });

  it('SSE for a club the viewer is not in is 404 problem+json', async () => {
    const club = await createClub(prisma);
    const cookie = await loginAs(app, 'outsider@lossify.local');
    const res = await http(app, cookie).get(
      `/api/events?workspaceId=${club.id}`,
    );
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('SSE refuses before the stream opens, however long it takes to find out', async () => {
    const club = await createClub(prisma);
    const cookie = await loginAs(app, 'outsider@lossify.local');
    const access = app.get(AccessService);
    const workspace = access.workspace.bind(access);
    const slow = jest
      .spyOn(access, 'workspace')
      .mockImplementation(async (...args) => {
        await new Promise((r) => setTimeout(r, 30));
        return workspace(...args);
      });
    try {
      for (const [path, status] of [
        [`?workspaceId=${club.id}`, 404],
        ['?workspaceId=', 422],
        [`/last?workspaceId=${club.id}`, 404],
      ] as const) {
        const res = await http(app, cookie).get(`/api/events${path}`);
        expect(res.status).toBe(status);
        expect(res.headers['content-type']).toMatch(/problem\+json/);
      }
    } finally {
      slow.mockRestore();
    }
    expect((await http(app).get('/api/events')).status).toBe(401);
  });

  it('tells a page without a stream whether anything has happened', async () => {
    const club = await createClub(prisma);
    await addPerson(prisma, club.id, { email: 'asks@lossify.local' });
    const cookie = await loginAs(app, 'asks@lossify.local');
    const last = async () => {
      const path = `/api/events/last?workspaceId=${club.id}`;
      const res = await http(app, cookie).get(path).expect(200);
      return (res.body as LastEventDto).id;
    };
    const before = await last();
    expect(before).toMatch(/^[0-9a-f]{8}-\d+$/);
    expect(await last()).toBe(before);
    hub.publish({ workspaceId: club.id, entity: 'songs', action: 'created' });
    expect(await last()).not.toBe(before);
  });

  it('CORS: a dev port origin is allowed with credentials', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/dev-login')
      .set('Origin', 'http://localhost:5176')
      .send({ email: 'corsdev@lossify.local', code: 'test-code-123' });
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(
      'http://localhost:5176',
    );
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});
