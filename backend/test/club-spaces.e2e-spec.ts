/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call -- supertest response bodies are untyped JSON */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './helpers/test-app';
import { everybodyLooks } from './helpers/turns';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http } from './helpers/http';
import { CHAT_ENDED } from '../src/common/ai-chats';
import { parseChanges } from '../src/common/json-columns';
import type { PrismaService } from '../src/database/prisma.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { SessionsService } from '../src/modules/identity/sessions.service';
import { textsFor } from '../src/common/texts';
import { LIMITS } from '../src/contracts/api';
import type {
  ListedMemberDto,
  MeDto,
  MemberDto,
  WorkspaceDto,
} from '../src/contracts/api';
import { DAY, HOUR, songDedupeKey } from '../src/contracts/logic';

const inDays = (d: number) => new Date(Date.now() + d * DAY).toISOString();

// Dev-login is rate limited to 10/min per IP, so every session is created directly through SessionsService, the same way
// login does it.
describe('club & shows (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let sessions: SessionsService;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    sessions = app.get(SessionsService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  async function cookieFor(email: string): Promise<string> {
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name: email.split('@')[0] },
    });
    return `lossify_sid=${await sessions.create(prisma, user.id)}`;
  }

  /** A club with an admin, Alice and Bob (members), Carol (member, not in any show). */
  async function setupClub() {
    const ws = await createClub(prisma, 'Club A');
    const admin = await addPerson(prisma, ws.id, {
      email: 'admin@x.dev',
      name: 'Admin',
      role: 'admin',
    });
    const alice = await addPerson(prisma, ws.id, {
      email: 'alice@x.dev',
      name: 'Alice',
      capabilities: ['Vocals'],
    });
    const bob = await addPerson(prisma, ws.id, {
      email: 'bob@x.dev',
      name: 'Bob',
      capabilities: ['Bass'],
    });
    const carol = await addPerson(prisma, ws.id, {
      email: 'carol@x.dev',
      name: 'Carol',
    });
    return { ws, admin, alice, bob, carol };
  }

  const showBody = (name: string, eventAt = inDays(7)) => ({
    name,
    eventAt,
    venue: 'Hội trường A',
    description: '',
  });

  it('a show member sees only their shows; a club admin sees every show', async () => {
    const { ws, alice } = await setupClub();
    const mine = await createShow(prisma, ws.id, {
      name: 'Show Mine',
      members: [alice.member.id],
    });
    const other = await createShow(prisma, ws.id, { name: 'Show Other' });

    const aliceRes = await http(app, await cookieFor('alice@x.dev')).get(
      `/api/workspaces/${ws.id}/spaces`,
    );
    expect(aliceRes.status).toBe(200);
    expect(aliceRes.body.map((s: { id: string }) => s.id)).toEqual([mine.id]);
    expect(aliceRes.body[0]).toMatchObject({
      myRole: 'member',
      canManage: false,
    });

    const adminRes = await http(app, await cookieFor('admin@x.dev')).get(
      `/api/workspaces/${ws.id}/spaces`,
    );
    expect(adminRes.status).toBe(200);
    const ids = adminRes.body.map((s: { id: string }) => s.id).sort();
    expect(ids).toEqual([mine.id, other.id].sort());
    expect(
      adminRes.body.find((s: { id: string }) => s.id === other.id),
    ).toMatchObject({
      myRole: null,
      canManage: true,
    });
  });

  it('shows are listed upcoming first (soonest), then past (latest first)', async () => {
    const { ws, admin } = await setupClub();
    const past1 = await createShow(prisma, ws.id, {
      name: 'Past 1',
      eventAt: new Date(Date.now() - 10 * DAY),
      admins: [admin.member.id],
    });
    const past2 = await createShow(prisma, ws.id, {
      name: 'Past 2',
      eventAt: new Date(Date.now() - 3 * DAY),
      admins: [admin.member.id],
    });
    const future2 = await createShow(prisma, ws.id, {
      name: 'Future 2',
      eventAt: new Date(Date.now() + 10 * DAY),
      admins: [admin.member.id],
    });
    const future1 = await createShow(prisma, ws.id, {
      name: 'Future 1',
      eventAt: new Date(Date.now() + 2 * DAY),
      admins: [admin.member.id],
    });
    const res = await http(app, await cookieFor('admin@x.dev')).get(
      `/api/workspaces/${ws.id}/spaces`,
    );
    expect(res.body.map((s: { id: string }) => s.id)).toEqual([
      future1.id,
      future2.id,
      past2.id,
      past1.id,
    ]);
  });

  it('a club member who is not in the show, and an outsider, get 404 for the show; malformed ids are 404 too', async () => {
    const { ws, admin, carol } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Private',
      admins: [admin.member.id],
    });
    await addPerson(prisma, ws.id, { email: 'x@x.dev' });
    expect(
      (
        await http(app, await cookieFor('carol@x.dev')).get(
          `/api/spaces/${show.id}`,
        )
      ).status,
    ).toBe(404);
    const outsider = await http(app, await cookieFor('outsider@x.dev')).get(
      `/api/spaces/${show.id}`,
    );
    expect(outsider.status).toBe(404);
    expect(outsider.body.code).toBe('not-found');
    expect(outsider.headers['content-type']).toMatch(
      /application\/problem\+json/,
    );
    expect(
      (
        await http(app, await cookieFor('carol@x.dev')).get(
          `/api/spaces/${randomUUID()}`,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await http(app, await cookieFor('admin@x.dev')).get(
          '/api/spaces/not-a-uuid',
        )
      ).status,
    ).toBe(404);
    expect(carol).toBeDefined();
  });

  it('a show member cannot edit show details (403); a club admin can', async () => {
    const { ws, admin, alice } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Edit me',
      members: [alice.member.id],
      admins: [admin.member.id],
    });
    const body = { version: 1, ...showBody('Edited') };
    const denied = await http(app, await cookieFor('alice@x.dev')).patch(
      `/api/spaces/${show.id}`,
      body,
    );
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('forbidden');
    const ok = await http(app, await cookieFor('admin@x.dev')).patch(
      `/api/spaces/${show.id}`,
      body,
    );
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ name: 'Edited', version: 2 });
  });

  it('a stale version is 409 conflict/stale-version with the current show', async () => {
    const { ws, admin } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Versioned',
      admins: [admin.member.id],
    });
    const c = await cookieFor('admin@x.dev');
    expect(
      (
        await http(app, c).patch(`/api/spaces/${show.id}`, {
          version: 1,
          ...showBody('First'),
        })
      ).status,
    ).toBe(200);
    const stale = await http(app, c).patch(`/api/spaces/${show.id}`, {
      version: 1,
      ...showBody('Second'),
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('conflict/stale-version');
    expect(stale.body.type).toBe(
      'https://lossify.app/problems/conflict-stale-version',
    );
    expect(stale.body.current).toMatchObject({
      id: show.id,
      name: 'First',
      version: 2,
    });
  });

  it('a duplicate show name (different case) is 409 on create and on rename', async () => {
    const { ws, admin } = await setupClub();
    const c = await cookieFor('admin@x.dev');
    expect(
      (
        await http(app, c).post(
          `/api/workspaces/${ws.id}/spaces`,
          showBody('Tình Ca Tình Ta'),
        )
      ).status,
    ).toBe(201);
    const dup = await http(app, c).post(
      `/api/workspaces/${ws.id}/spaces`,
      showBody('TÌNH CA TÌNH TA'),
    );
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('space/duplicate-name');
    expect(dup.body.errors[0].path).toBe('body.name');

    const other = await createShow(prisma, ws.id, {
      name: 'Acoustic',
      admins: [admin.member.id],
    });
    const rename = await http(app, c).patch(`/api/spaces/${other.id}`, {
      version: 1,
      ...showBody('tình ca tình ta'),
    });
    expect(rename.status).toBe(409);
    expect(rename.body.code).toBe('space/duplicate-name');
  });

  it('creating a show makes the creator a show admin with an empty section, and publishes spaces.created', async () => {
    const { ws } = await setupClub();
    const c = await cookieFor('admin@x.dev');
    const spy = jest.spyOn(hub, 'publish');
    const created = await http(app, c).post(`/api/workspaces/${ws.id}/spaces`, {
      ...showBody('Brand new'),
      language: 'en',
    });
    expect(created.status).toBe(201);
    expect(created.body.lineup).toHaveLength(1);
    expect(created.body.lineup[0]).toMatchObject({
      name: 'Section 1',
      songIds: [],
    });
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        entity: 'spaces',
        action: 'created',
        spaceId: created.body.id,
        workspaceId: ws.id,
      }),
    );
    spy.mockRestore();

    const detail = await http(app, c).get(`/api/spaces/${created.body.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({
      myRole: 'admin',
      canManage: true,
      memberCount: 1,
    });
  });

  it('creating a show needs a club admin (403 for a member); bad fields are 422 with paths', async () => {
    const { ws } = await setupClub();
    const denied = await http(app, await cookieFor('alice@x.dev')).post(
      `/api/workspaces/${ws.id}/spaces`,
      showBody('Nope'),
    );
    expect(denied.status).toBe(403);
    const invalid = await http(app, await cookieFor('admin@x.dev')).post(
      `/api/workspaces/${ws.id}/spaces`,
      { eventAt: 'soon' },
    );
    expect(invalid.status).toBe(422);
    expect(invalid.body.code).toBe('validation/failed');
    const paths = invalid.body.errors.map((e: { path: string }) => e.path);
    expect(paths).toEqual(
      expect.arrayContaining(['body.name', 'body.eventAt']),
    );
  });

  it('adding people: a person from another club is 422 on their index; club members are added; repeats are skipped', async () => {
    const { ws, admin, bob } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Roster',
      admins: [admin.member.id],
    });
    const foreignClub = await createClub(prisma, 'Other Club');
    const foreign = await addPerson(prisma, foreignClub.id, {
      email: 'stranger@x.dev',
    });
    const c = await cookieFor('admin@x.dev');

    const bad = await http(app, c).post(`/api/spaces/${show.id}/members`, {
      memberIds: [foreign.member.id, bob.member.id],
    });
    expect(bad.status).toBe(422);
    expect(bad.body.errors).toEqual([
      {
        path: 'body.memberIds.0',
        message: "This person isn't in the club",
        reason: 'person/not-in-club',
      },
    ]);
    expect(
      await prisma.spaceMember.count({ where: { spaceId: show.id } }),
    ).toBe(1);

    const added = await http(app, c).post(`/api/spaces/${show.id}/members`, {
      memberIds: [bob.member.id],
    });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({
      added: [{ memberId: bob.member.id, name: 'Bob', role: 'member' }],
    });

    const again = await http(app, c).post(`/api/spaces/${show.id}/members`, {
      memberIds: [bob.member.id],
    });
    expect(again.status).toBe(201);
    expect(again.body).toEqual({ added: [] });

    const asMember = await http(app, await cookieFor('bob@x.dev')).post(
      `/api/spaces/${show.id}/members`,
      { memberIds: [bob.member.id] },
    );
    expect(asMember.status).toBe(403);
  });

  it('impact lists parts and called rehearsals; the club admin removes a show member and their parts are stripped', async () => {
    const { ws, admin, alice, bob } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Impact',
      admins: [admin.member.id],
      members: [alice.member.id, bob.member.id],
    });
    const song = await prisma.spaceSong.create({
      data: {
        spaceId: show.id,
        title: 'Tình Cờ',
        artist: '',
        dedupeKey: songDedupeKey('Tình Cờ', ''),
        parts: [
          {
            id: randomUUID(),
            name: 'Vocals',
            memberIds: [alice.member.id, bob.member.id],
          },
        ],
      },
    });
    await prisma.rehearsal.create({
      data: {
        spaceId: show.id,
        startsAt: new Date(Date.now() + 2 * DAY),
        endsAt: new Date(Date.now() + 2 * DAY + 7_200_000),
        location: 'Phòng CLB',
        songIds: [song.id],
      },
    });

    const adminC = await cookieFor('admin@x.dev');
    const impact = await http(app, adminC).get(
      `/api/spaces/${show.id}/members/${alice.member.id}/impact`,
    );
    expect(impact.status).toBe(200);
    expect(impact.body.parts).toEqual([
      { songId: song.id, songTitle: 'Tình Cờ', partName: 'Vocals' },
    ]);
    expect(impact.body.upcomingRehearsals).toHaveLength(1);
    expect(impact.body.upcomingRehearsals[0].location).toBe('Phòng CLB');

    expect(
      (
        await http(app, await cookieFor('alice@x.dev')).get(
          `/api/spaces/${show.id}/members/${alice.member.id}/impact`,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await http(app, await cookieFor('bob@x.dev')).get(
          `/api/spaces/${show.id}/members/${alice.member.id}/impact`,
        )
      ).status,
    ).toBe(403);

    const removed = await http(app, adminC).delete(
      `/api/spaces/${show.id}/members/${alice.member.id}`,
    );
    expect(removed.status).toBe(200);
    const after = await prisma.spaceSong.findUniqueOrThrow({
      where: { id: song.id },
    });
    expect(after.parts).toEqual([
      { id: expect.any(String), name: 'Vocals', memberIds: [bob.member.id] },
    ]);
    const roster = await http(app, adminC).get(
      `/api/spaces/${show.id}/members`,
    );
    const rosterIds = roster.body.map((m: { memberId: string }) => m.memberId);
    expect(rosterIds).toContain(bob.member.id);
    expect(rosterIds).not.toContain(alice.member.id);
  });

  it('a show member cannot remove someone else (403); a person can leave a show themselves, without an undo', async () => {
    const { ws, admin, alice, bob } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Leave',
      admins: [admin.member.id],
      members: [alice.member.id, bob.member.id],
    });
    const otherRemoval = await http(app, await cookieFor('bob@x.dev')).delete(
      `/api/spaces/${show.id}/members/${alice.member.id}`,
    );
    expect(otherRemoval.status).toBe(403);
    const leave = await http(app, await cookieFor('alice@x.dev')).delete(
      `/api/spaces/${show.id}/members/${alice.member.id}`,
    );
    expect(leave.status).toBe(200);
    expect(leave.body).toEqual({ undoId: null });
    expect(
      await prisma.spaceMember.count({
        where: { spaceId: show.id, memberId: alice.member.id },
      }),
    ).toBe(0);
  });

  it('show roles: a show admin can promote a person; a plain show member cannot', async () => {
    const { ws, admin, alice, bob } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Roles',
      admins: [admin.member.id],
      members: [alice.member.id, bob.member.id],
    });
    const denied = await http(app, await cookieFor('alice@x.dev')).patch(
      `/api/spaces/${show.id}/members/${bob.member.id}`,
      { role: 'admin' },
    );
    expect(denied.status).toBe(403);
    const ok = await http(app, await cookieFor('admin@x.dev')).patch(
      `/api/spaces/${show.id}/members/${bob.member.id}`,
      { role: 'admin' },
    );
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ memberId: bob.member.id, role: 'admin' });
  });

  it('deleting a show: a show member gets 403; a club admin deletes it (204) and it is gone (404)', async () => {
    const { ws, admin, alice } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Doomed',
      admins: [admin.member.id],
      members: [alice.member.id],
    });
    expect(
      (
        await http(app, await cookieFor('alice@x.dev')).delete(
          `/api/spaces/${show.id}`,
        )
      ).status,
    ).toBe(403);
    const c = await cookieFor('admin@x.dev');
    expect((await http(app, c).delete(`/api/spaces/${show.id}`)).status).toBe(
      204,
    );
    expect((await http(app, c).get(`/api/spaces/${show.id}`)).status).toBe(404);
  });

  it('deleting a show takes every right away that came with it, and is in the security log', async () => {
    const { ws, admin, alice, bob, carol } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      admins: [alice.member.id],
      members: [bob.member.id],
    });
    await prisma.aiConversation.createMany({
      data: [alice, bob, carol].map(({ member }) => ({
        memberId: member.id,
        model: 'test',
        promptVersion: 1,
        transcript: [],
        people: {},
        messages: [],
      })),
    });
    const c = http(app, await cookieFor('admin@x.dev'));
    const kicked = jest.spyOn(hub, 'disconnectMember');
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    expect((await c.delete(`/api/spaces/${show.id}`)).status).toBe(204);
    const lines = log.mock.calls.map(([line]) => line as object);
    log.mockRestore();

    const inShow = [alice.member.id, bob.member.id].sort();
    // Their open pages would still hear what only admins of a show hear.
    expect(kicked.mock.calls.flat().sort()).toEqual(inShow);
    kicked.mockRestore();
    const ended = await prisma.aiConversation.findMany({
      where: { promptVersion: CHAT_ENDED },
    });
    expect(ended.map((chat) => chat.memberId).sort()).toEqual(inShow);
    expect(lines).toEqual([
      {
        event: 'show-deleted',
        userId: admin.user.id,
        targetId: show.id,
        traceId: expect.any(String),
      },
    ]);
  });

  it('a show that is over gets a new date only from a club admin; its own admins can correct everything else', async () => {
    const { ws, alice } = await setupClub();
    const over = await createShow(prisma, ws.id, {
      name: 'Autumn',
      eventAt: new Date(inDays(-3)),
      admins: [alice.member.id],
    });
    const path = `/api/spaces/${over.id}`;
    const showAdmin = http(app, await cookieFor('alice@x.dev'));
    const clubAdmin = http(app, await cookieFor('admin@x.dev'));
    const [past, today, ahead] = [-30, -0.5, 20].map((days) => inDays(days));
    const move = (by: typeof showAdmin, version: number, eventAt: string) =>
      by.patch(path, { ...showBody('Autumn 2026', eventAt), version });
    const kicked = jest.spyOn(hub, 'disconnectMember');

    for (const eventAt of [ahead, today]) {
      const refused = await move(showAdmin, 1, eventAt);
      expect(refused.status).toBe(403);
      expect(refused.body.reason).toBe('show/over');
    }
    expect((await showAdmin.get(path)).body.name).toBe('Autumn');
    const corrected = await move(showAdmin, 1, past);
    expect(corrected.status).toBe(200);
    expect(corrected.body).toMatchObject({ name: 'Autumn 2026', version: 2 });
    expect(kicked).not.toHaveBeenCalled();
    expect((await move(clubAdmin, 2, ahead)).status).toBe(200);
    // It is a show that is ahead again, for its admins too, and their open pages hear about free time again.
    expect(kicked.mock.calls).toEqual([[alice.member.id]]);
    expect((await move(showAdmin, 3, inDays(25))).status).toBe(200);
    expect(kicked).toHaveBeenCalledTimes(1);
    kicked.mockRestore();

    // They have a day after it began.
    const justOver = new Date(Date.now() - DAY + HOUR);
    await prisma.space.update({
      where: { id: over.id },
      data: { eventAt: justOver },
    });
    expect((await move(showAdmin, 4, ahead)).status).toBe(200);
  });

  it('a date that is moved there and back stays in the history, as two lines', async () => {
    const { ws } = await setupClub();
    const [first, second, third] = [7, 20, 30].map((days) => inDays(days));
    const show = await createShow(prisma, ws.id, {
      name: 'Autumn',
      eventAt: new Date(first),
    });
    const c = http(app, await cookieFor('admin@x.dev'));
    let version = 1;
    const save = (over: object) =>
      c.patch(`/api/spaces/${show.id}`, {
        ...showBody('Autumn', first),
        venue: '',
        version: version++,
        ...over,
      });
    await save({ eventAt: second });
    await save({ eventAt: third });
    await save({ eventAt: first });
    await save({ venue: 'Hall B' });
    const lines = await prisma.clubEvent.findMany({
      where: { workspaceId: ws.id, kind: 'show-changed' },
      orderBy: { createdAt: 'asc' },
    });
    // Small steps in one direction are still one line.
    expect(lines.map((line) => parseChanges(line.changes))).toEqual([
      [{ field: 'date', before: first, after: third }],
      [
        { field: 'date', before: third, after: first },
        { field: 'venue', before: '', after: 'Hall B' },
      ],
    ]);
  });

  it('the last club admin cannot leave the club (409); the second admin can (204)', async () => {
    const { ws, admin } = await setupClub();
    const admin2 = await addPerson(prisma, ws.id, {
      email: 'admin2@x.dev',
      name: 'Second',
      role: 'admin',
    });
    const second = await http(app, await cookieFor('admin2@x.dev')).delete(
      `/api/workspaces/${ws.id}/members/${admin2.member.id}`,
    );
    expect(second.status).toBe(204);
    const last = await http(app, await cookieFor('admin@x.dev')).delete(
      `/api/workspaces/${ws.id}/members/${admin.member.id}`,
    );
    expect(last.status).toBe(409);
    expect(last.body.code).toBe('workspace/last-admin');
    expect(last.body.detail).toBe(
      "You're the only club admin. Make someone else a club admin first.",
    );
  });

  it('a club admin removes a person from the club: their show parts are stripped (204)', async () => {
    const { ws, admin, alice, bob } = await setupClub();
    const show = await createShow(prisma, ws.id, {
      name: 'Club removal',
      admins: [admin.member.id],
      members: [alice.member.id, bob.member.id],
    });
    await prisma.spaceSong.create({
      data: {
        spaceId: show.id,
        title: 'Quá Lâu',
        artist: 'Vũ.',
        dedupeKey: songDedupeKey('Quá Lâu', 'Vũ.'),
        parts: [
          { id: randomUUID(), name: 'Vocals', memberIds: [alice.member.id] },
        ],
      },
    });
    const removed = await http(app, await cookieFor('admin@x.dev')).delete(
      `/api/workspaces/${ws.id}/members/${alice.member.id}`,
    );
    expect(removed.status).toBe(204);
    const song = await prisma.spaceSong.findFirstOrThrow({
      where: { spaceId: show.id },
    });
    expect(song.parts).toEqual([
      { id: expect.any(String), name: 'Vocals', memberIds: [] },
    ]);
    expect(await prisma.member.count({ where: { id: alice.member.id } })).toBe(
      0,
    );
  });

  it('club roles: nobody changes their own role (403); a member cannot change others (403); admins can', async () => {
    const { ws, admin, alice, bob } = await setupClub();
    const c = (email: string) => cookieFor(email);
    expect(
      (
        await http(app, await c('admin@x.dev')).patch(
          `/api/workspaces/${ws.id}/members/${admin.member.id}`,
          { role: 'member' },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await http(app, await c('alice@x.dev')).patch(
          `/api/workspaces/${ws.id}/members/${alice.member.id}`,
          { role: 'admin' },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await http(app, await c('alice@x.dev')).patch(
          `/api/workspaces/${ws.id}/members/${bob.member.id}`,
          { capabilities: ['Drums'] },
        )
      ).status,
    ).toBe(403);

    const own = await http(app, await c('alice@x.dev')).patch(
      `/api/workspaces/${ws.id}/members/${alice.member.id}`,
      { capabilities: ['Vocals', 'Drums'] },
    );
    expect(own.status).toBe(200);
    expect(own.body.capabilities).toEqual(['Vocals', 'Drums']);

    const promoted = await http(app, await c('admin@x.dev')).patch(
      `/api/workspaces/${ws.id}/members/${bob.member.id}`,
      { role: 'admin' },
    );
    expect(promoted.status).toBe(200);
    expect(promoted.body.role).toBe('admin');

    const missing = await http(app, await c('admin@x.dev')).patch(
      `/api/workspaces/${ws.id}/members/${randomUUID()}`,
      { role: 'member' },
    );
    expect(missing.status).toBe(404);
  });

  it('adding by email skips people already in the club and collapses duplicates; members cannot add', async () => {
    const { ws } = await setupClub();
    const c = await cookieFor('admin@x.dev');
    const res = await http(app, c).post(`/api/workspaces/${ws.id}/members`, {
      emails: ['Fresh@X.dev', 'fresh@x.dev', 'bob@x.dev'],
    });
    expect(res.status).toBe(201);
    expect(res.body.added).toHaveLength(1);
    expect(res.body.added[0]).toMatchObject({
      email: 'fresh@x.dev',
      status: 'invited',
      name: 'fresh',
    });
    expect(res.body.skipped).toEqual([
      { email: 'bob@x.dev', reason: 'already-member' },
    ]);
    const again = await http(app, c).post(`/api/workspaces/${ws.id}/members`, {
      emails: ['fresh@x.dev'],
    });
    expect(again.body).toEqual({
      added: [],
      skipped: [{ email: 'fresh@x.dev', reason: 'already-invited' }],
    });

    expect(
      (
        await http(app, await cookieFor('alice@x.dev')).post(
          `/api/workspaces/${ws.id}/members`,
          { emails: ['z@x.dev'] },
        )
      ).status,
    ).toBe(403);
    const invalid = await http(app, c).post(
      `/api/workspaces/${ws.id}/members`,
      { emails: ['not-an-email'] },
    );
    expect(invalid.status).toBe(422);
    expect(invalid.body.errors[0].path).toBe('body.emails.0');
  });

  it('the roster is sorted by name and marks people who have not signed in as invited', async () => {
    const { ws } = await setupClub();
    await prisma.member.create({
      data: {
        workspaceId: ws.id,
        userId: null,
        email: 'zed@x.dev',
        role: 'member',
        capabilities: [],
      },
    });
    const res = await http(app, await cookieFor('admin@x.dev')).get(
      `/api/workspaces/${ws.id}/members`,
    );
    expect(res.status).toBe(200);
    expect(res.body.map((m: { name: string }) => m.name)).toEqual([
      'Admin',
      'Alice',
      'Bob',
      'Carol',
      'zed',
    ]);
    expect(
      res.body.find((m: { name: string }) => m.name === 'zed'),
    ).toMatchObject({ status: 'invited', joinedAt: null });
    expect(
      (
        await http(app, await cookieFor('outsider@x.dev')).get(
          `/api/workspaces/${ws.id}/members`,
        )
      ).status,
    ).toBe(404);
  });

  it('the club: members cannot edit it (403); admins edit name and parts; bad parts are 422', async () => {
    const { ws } = await setupClub();
    const url = `/api/workspaces/${ws.id}`;
    expect(
      (
        await http(app, await cookieFor('alice@x.dev')).patch(url, {
          name: 'Hack',
        })
      ).status,
    ).toBe(403);
    const c = await cookieFor('admin@x.dev');
    const ok = await http(app, c).patch(url, {
      name: 'Renamed',
      parts: ['Vocals', 'Drums'],
    });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({
      name: 'Renamed',
      parts: ['Vocals', 'Drums'],
      invite: null,
    });
    expect(
      (await http(app, c).patch(url, { parts: ['vocal', 'VOCAL'] })).status,
    ).toBe(422);
    expect((await http(app, c).patch(url, { parts: [] })).status).toBe(422);
    expect((await http(app, c).patch(url, {})).status).toBe(422);
  });

  it('invite link: only admins see the code; reset changes it; turning it off makes it 404', async () => {
    const { ws } = await setupClub();
    const adminC = await cookieFor('admin@x.dev');
    const first = await http(app, adminC).post(
      `/api/workspaces/${ws.id}/invite-link`,
    );
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ expired: false });
    const days = (Date.parse(first.body.expiresAt) - Date.now()) / DAY;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThanOrEqual(14);

    const adminView = await http(app, adminC).get(`/api/workspaces/${ws.id}`);
    expect(adminView.body.invite.code).toBe(first.body.code);
    const memberView = await http(app, await cookieFor('alice@x.dev')).get(
      `/api/workspaces/${ws.id}`,
    );
    expect(memberView.status).toBe(200);
    expect(memberView.body.invite).toBeNull();
    expect(
      (
        await http(app, await cookieFor('outsider@x.dev')).get(
          `/api/workspaces/${ws.id}`,
        )
      ).status,
    ).toBe(404);

    expect(
      (
        await http(app, await cookieFor('alice@x.dev')).post(
          `/api/workspaces/${ws.id}/invite-link`,
        )
      ).status,
    ).toBe(403);

    const second = await http(app, adminC).post(
      `/api/workspaces/${ws.id}/invite-link`,
    );
    expect(second.body.code).not.toBe(first.body.code);
    expect((await http(app).get(`/api/join/${first.body.code}`)).status).toBe(
      404,
    );

    expect(
      (await http(app, adminC).delete(`/api/workspaces/${ws.id}/invite-link`))
        .status,
    ).toBe(204);
    const off = await http(app).get(`/api/join/${second.body.code}`);
    expect(off.status).toBe(404);
    expect(off.body.code).toBe('invite/invalid');
  });

  it('joining through a link: a new person gets 201, again 200; an expired link is 410 for newcomers', async () => {
    const { ws } = await setupClub();
    const adminC = await cookieFor('admin@x.dev');
    const code = (
      await http(app, adminC).post(`/api/workspaces/${ws.id}/invite-link`)
    ).body.code as string;

    const joinerC = await cookieFor('joiner@x.dev');
    const preview = await http(app, joinerC).get(`/api/join/${code}`);
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({
      workspaceId: ws.id,
      workspaceName: 'Club A',
      invitedByName: 'Admin',
      expired: false,
      alreadyMember: false,
    });
    // Coordinators pass it on as well: the name of the admin would say nothing, or something wrong.
    await http(app, adminC).patch(`/api/workspaces/${ws.id}`, {
      showAdminsInvite: true,
    });
    const passedOn = await http(app).get(`/api/join/${code}`);
    expect(passedOn.body).toMatchObject({ invitedByName: null });

    const joined = await http(app, joinerC).post(`/api/join/${code}`);
    expect(joined.status).toBe(201);
    expect(joined.body).toMatchObject({
      workspaceId: ws.id,
      workspaceName: 'Club A',
      role: 'member',
      capabilities: [],
    });
    const again = await http(app, joinerC).post(`/api/join/${code}`);
    expect(again.status).toBe(200);
    expect(again.body.memberId).toBe(joined.body.memberId);
    expect(
      (await http(app, joinerC).get(`/api/join/${code}`)).body.alreadyMember,
    ).toBe(true);

    await prisma.workspace.update({
      where: { id: ws.id },
      data: { inviteExpiresAt: new Date(Date.now() - DAY) },
    });
    const expiredPreview = await http(app, joinerC).get(`/api/join/${code}`);
    expect(expiredPreview.body.expired).toBe(true);
    const late = await http(app, await cookieFor('late@x.dev')).post(
      `/api/join/${code}`,
    );
    expect(late.status).toBe(410);
    expect(late.body.code).toBe('invite/expired');
    // A member who already joined is still welcomed.
    expect((await http(app, joinerC).post(`/api/join/${code}`)).status).toBe(
      200,
    );
    expect(
      (
        await http(app, await cookieFor('late@x.dev')).post(
          `/api/join/nope-nope`,
        )
      ).status,
    ).toBe(404);
  });

  it('joining needs a session (401); an unknown link is 404 invite/invalid', async () => {
    const { ws } = await setupClub();
    const code = (
      await http(app, await cookieFor('admin@x.dev')).post(
        `/api/workspaces/${ws.id}/invite-link`,
      )
    ).body.code as string;
    const anon = await http(app).post(`/api/join/${code}`);
    expect(anon.status).toBe(401);
    const unknown = await http(app).get('/api/join/does-not-exist');
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('invite/invalid');
  });

  it('a pending email invite is claimed by the same row when that person joins through the link', async () => {
    const { ws } = await setupClub();
    const adminC = await cookieFor('admin@x.dev');
    await http(app, adminC).post(`/api/workspaces/${ws.id}/members`, {
      emails: ['pending@x.dev'],
    });
    const pending = await prisma.member.findFirstOrThrow({
      where: { workspaceId: ws.id, email: 'pending@x.dev' },
    });
    expect(pending.userId).toBeNull();
    const code = (
      await http(app, adminC).post(`/api/workspaces/${ws.id}/invite-link`)
    ).body.code as string;

    const joined = await http(app, await cookieFor('pending@x.dev')).post(
      `/api/join/${code}`,
    );
    expect(joined.status).toBe(201);
    expect(joined.body.memberId).toBe(pending.id);
    const row = await prisma.member.findUniqueOrThrow({
      where: { id: pending.id },
    });
    expect(row.userId).not.toBeNull();
  });

  /** Makes an invite link and returns its code. */
  async function inviteTo(workspaceId: string): Promise<string> {
    const res = await http(app, await cookieFor('admin@x.dev')).post(
      `/api/workspaces/${workspaceId}/invite-link`,
    );
    return res.body.code as string;
  }

  describe('who sees whom', () => {
    it('the member list is for admins, and only club admins see emails', async () => {
      const { ws, alice, bob } = await setupClub();
      await createShow(prisma, ws.id, {
        admins: [alice.member.id],
        members: [bob.member.id],
      });
      await prisma.member.create({
        data: { workspaceId: ws.id, email: 'zed@x.dev', capabilities: [] },
      });
      const emails = async (who: string) => {
        const res = await http(app, await cookieFor(who)).get(
          `/api/workspaces/${ws.id}/members`,
        );
        expect(res.status).toBe(200);
        return (res.body as MemberDto[]).map((m) => [m.name, m.email]);
      };
      expect(await emails('admin@x.dev')).toEqual([
        ['Admin', 'admin@x.dev'],
        ['Alice', 'alice@x.dev'],
        ['Bob', 'bob@x.dev'],
        ['Carol', 'carol@x.dev'],
        ['zed', 'zed@x.dev'],
      ]);
      expect(await emails('alice@x.dev')).toEqual([
        ['Admin', null],
        ['Alice', 'alice@x.dev'],
        ['Bob', null],
        ['Carol', null],
        ['zed', null],
      ]);
      // In a show without managing it, and in no show at all.
      for (const who of ['bob@x.dev', 'carol@x.dev']) {
        const res = await http(app, await cookieFor(who)).get(
          `/api/workspaces/${ws.id}/members`,
        );
        expect(res.status).toBe(403);
        expect(JSON.stringify(res.body)).not.toContain('@');
      }
    });

    it('the member list says who is in which show ahead, only for shows the reader can open', async () => {
      const { ws, alice, bob, carol } = await setupClub();
      const show = async (
        members: { member: { id: string } }[],
        eventAt = inDays(7),
      ) =>
        (
          await createShow(prisma, ws.id, {
            admins: [members[0].member.id],
            members: members.slice(1).map((m) => m.member.id),
            eventAt: new Date(eventAt),
          })
        ).id;
      const mine = await show([alice, bob]);
      const played = await show([carol, alice]);
      const elsewhere = await show([carol, bob]);
      await show([alice, bob], inDays(-3));
      const showsOf = async (who: string) => {
        const res = await http(app, await cookieFor(who)).get(
          `/api/workspaces/${ws.id}/members`,
        );
        // Whose account it is, is nobody's business.
        expect(res.text).not.toContain(bob.user.id);
        return Object.fromEntries(
          (res.body as ListedMemberDto[]).map((m) => [
            m.name,
            m.showIds.toSorted(),
          ]),
        );
      };
      expect(await showsOf('admin@x.dev')).toEqual({
        Admin: [],
        Alice: [mine, played].sort(),
        Bob: [mine, elsewhere].sort(),
        Carol: [played, elsewhere].sort(),
      });
      expect(await showsOf('alice@x.dev')).toEqual({
        Admin: [],
        Alice: [mine, played].sort(),
        Bob: [mine],
        Carol: [played],
      });
    });

    it('changing your own parts answers with your own email', async () => {
      const { ws, alice } = await setupClub();
      const res = await http(app, await cookieFor('alice@x.dev')).patch(
        `/api/workspaces/${ws.id}/members/${alice.member.id}`,
        { capabilities: ['Bass'] },
      );
      expect(res.body.email).toBe('alice@x.dev');
    });

    it('the people of a show come without emails, for every role', async () => {
      const { ws, admin, alice, bob, carol } = await setupClub();
      const show = await createShow(prisma, ws.id, {
        admins: [alice.member.id],
        members: [admin.member.id, bob.member.id],
      });
      const path = `/api/spaces/${show.id}/members`;
      for (const who of ['admin@x.dev', 'alice@x.dev', 'bob@x.dev']) {
        const res = await http(app, await cookieFor(who)).get(path);
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(3);
        expect(JSON.stringify(res.body)).not.toContain('@');
      }
      const manager = http(app, await cookieFor('alice@x.dev'));
      const added = await manager.post(path, { memberIds: [carol.member.id] });
      expect(added.body.added).toEqual([
        {
          memberId: carol.member.id,
          name: 'Carol',
          avatarUrl: null,
          capabilities: [],
          partsBy: null,
          partsOpen: true,
          role: 'member',
          isInvited: false,
        },
      ]);
      const promoted = await manager.patch(`${path}/${carol.member.id}`, {
        role: 'admin',
      });
      expect(JSON.stringify(promoted.body)).not.toContain('@');
    });

    it('places of earlier rehearsals come only from shows the person manages', async () => {
      const { ws, alice, bob } = await setupClub();
      const rehearseIn = async (location: string, admins: string[]) => {
        const show = await createShow(prisma, ws.id, {
          admins,
          members: [bob.member.id],
        });
        await prisma.rehearsal.create({
          data: {
            spaceId: show.id,
            startsAt: new Date(Date.now() + DAY),
            endsAt: new Date(Date.now() + DAY + 3_600_000),
            location,
            songIds: [],
            fullCast: true,
          },
        });
      };
      await rehearseIn('Room Alice', [alice.member.id]);
      await rehearseIn('Room Secret', []);
      const places = async (who: string) => {
        const res = await http(app, await cookieFor(who)).get(
          `/api/workspaces/${ws.id}`,
        );
        return [...(res.body as WorkspaceDto).recentLocations].sort();
      };
      expect(await places('admin@x.dev')).toEqual([
        'Room Alice',
        'Room Secret',
      ]);
      expect(await places('alice@x.dev')).toEqual(['Room Alice']);
      expect(await places('bob@x.dev')).toEqual([]);
      expect(await places('carol@x.dev')).toEqual([]);
    });
  });

  describe('leaving the club', () => {
    it('somebody an admin removes cannot come back with the invite link', async () => {
      const { ws } = await setupClub();
      const code = await inviteTo(ws.id);
      const joiner = http(app, await cookieFor('joiner@x.dev'));
      const joined = await joiner.post(`/api/join/${code}`);
      expect(joined.status).toBe(201);

      const publish = jest.spyOn(hub, 'publish');
      const admin = http(app, await cookieFor('admin@x.dev'));
      const removed = await admin.delete(
        `/api/workspaces/${ws.id}/members/${joined.body.memberId}`,
      );
      expect(removed.status).toBe(204);
      const events = publish.mock.calls.map(([e]) => `${e.entity} ${e.action}`);
      expect(events).toEqual(['members deleted', 'workspace updated']);
      publish.mockRestore();

      const back = await joiner.post(`/api/join/${code}`);
      expect(back.status).toBe(404);
      expect(back.body.code).toBe('invite/invalid');
      const club = await admin.get(`/api/workspaces/${ws.id}`);
      expect((club.body as WorkspaceDto).invite).toBeNull();
    });

    it.each(['admin@x.dev', 'newaddress@x.dev'])(
      'an invite to the address they use now goes too, so signing in does not bring them back (removed by %s)',
      async (who) => {
        const { ws, alice } = await setupClub();
        // Alice's Google account got a new address, and an admin had invited that one as well.
        await prisma.user.update({
          where: { id: alice.user.id },
          data: { email: 'newaddress@x.dev' },
        });
        const invite = (email: string) =>
          prisma.member.create({
            data: { workspaceId: ws.id, email, capabilities: [] },
          });
        const leftover = await invite('newaddress@x.dev');
        const other = await invite('somebody@x.dev');
        const space = await prisma.space.create({
          data: {
            workspaceId: ws.id,
            name: 'Show',
            eventAt: new Date(),
            lineup: [],
          },
        });
        await prisma.spaceMember.create({
          data: { spaceId: space.id, memberId: leftover.id },
        });

        const res = await http(app, await cookieFor(who)).delete(
          `/api/workspaces/${ws.id}/members/${alice.member.id}`,
        );
        expect(res.status).toBe(204);
        const left = await prisma.member.findMany({
          where: { id: { in: [alice.member.id, leftover.id, other.id] } },
        });
        expect(left.map((m) => m.id)).toEqual([other.id]);
        expect(
          await prisma.spaceMember.count({ where: { memberId: leftover.id } }),
        ).toBe(0);
        const again = http(app, await cookieFor('newaddress@x.dev'));
        const me = await again.get('/api/me');
        expect((me.body as MeDto).memberships).toEqual([]);
      },
    );

    it('the link stays on when a person leaves by themselves, and when a pending invite is removed', async () => {
      const { ws, alice } = await setupClub();
      const code = await inviteTo(ws.id);
      const pending = await prisma.member.create({
        data: { workspaceId: ws.id, email: 'pending@x.dev', capabilities: [] },
      });
      const leave = await http(app, await cookieFor('alice@x.dev')).delete(
        `/api/workspaces/${ws.id}/members/${alice.member.id}`,
      );
      expect(leave.status).toBe(204);
      const removed = await http(app, await cookieFor('admin@x.dev')).delete(
        `/api/workspaces/${ws.id}/members/${pending.id}`,
      );
      expect(removed.status).toBe(204);
      const preview = await http(app).get(`/api/join/${code}`);
      expect(preview.status).toBe(200);
    });

    it.each(['admin@x.dev', 'alice@x.dev'])(
      'the AI audit forgets who it was and what they reported (removed by %s)',
      async (who) => {
        const { ws, alice, bob } = await setupClub();
        const run = (person: typeof alice) => ({
          workspaceId: ws.id,
          memberId: person.member.id,
          userId: person.user.id,
          messageId: randomUUID(),
          model: 'test',
          promptVersion: 1,
          consentVersion: 1,
          requestIds: [],
          tools: [],
          proposals: 0,
          outcome: 'done',
          reportText: 'What the answer said',
        });
        await prisma.aiRun.createMany({ data: [run(alice), run(bob)] });
        const res = await http(app, await cookieFor(who)).delete(
          `/api/workspaces/${ws.id}/members/${alice.member.id}`,
        );
        expect(res.status).toBe(204);
        const rows = await prisma.aiRun.findMany({ where: {} });
        expect(rows.find((r) => r.userId === alice.user.id)).toMatchObject({
          memberId: null,
          reportText: null,
        });
        expect(rows.find((r) => r.userId === bob.user.id)).toMatchObject({
          memberId: bob.member.id,
          reportText: 'What the answer said',
        });
      },
    );
  });

  it('removals, role changes and invite links are logged with ids only', async () => {
    const { ws, admin, alice, bob } = await setupClub();
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const c = http(app, await cookieFor('admin@x.dev'));
    const code = await inviteTo(ws.id);
    await c.patch(`/api/workspaces/${ws.id}/members/${bob.member.id}`, {
      role: 'admin',
    });
    // Neither a change of parts nor turning off a link that is off is worth a line.
    await c.patch(`/api/workspaces/${ws.id}/members/${bob.member.id}`, {
      role: 'admin',
      capabilities: ['Drums'],
    });
    await c.delete(`/api/workspaces/${ws.id}/members/${alice.member.id}`);
    await c.delete(`/api/workspaces/${ws.id}/invite-link`);
    const lines = log.mock.calls.map(([line]) => line as object);
    log.mockRestore();

    const by = { userId: admin.user.id, traceId: expect.any(String) };
    expect(lines).toEqual([
      { event: 'invite-changed', ...by, targetId: ws.id },
      { event: 'role-changed', ...by, targetId: bob.user.id },
      { event: 'member-removed', ...by, targetId: alice.user.id },
      { event: 'invite-changed', ...by, targetId: ws.id },
    ]);
    const text = JSON.stringify(lines);
    expect(text).not.toContain(code);
    expect(text).not.toContain('@');
    expect(text).not.toContain('Alice');
  });

  describe('limits', () => {
    /** Fills the club up to `free` places before the limit. */
    async function fillClub(workspaceId: string, free: number) {
      const members = await prisma.member.count({ where: { workspaceId } });
      await prisma.member.createMany({
        data: Array.from(
          { length: LIMITS.membersPerClub - free - members },
          (_, i) => ({
            workspaceId,
            email: `filler${i}@x.dev`,
            capabilities: [],
          }),
        ),
      });
    }

    it('a full club takes nobody new by email, but its people can still be changed', async () => {
      const { ws, bob } = await setupClub();
      await fillClub(ws.id, 1);
      const c = http(app, await cookieFor('admin@x.dev'));
      const path = `/api/workspaces/${ws.id}/members`;
      const two = await c.post(path, { emails: ['a@y.dev', 'b@y.dev'] });
      expect(two.status).toBe(409);
      expect(two.body).toMatchObject({
        code: 'limit/reached',
        detail: 'A club can have up to 500 people. Remove someone first.',
      });
      const last = await c.post(path, { emails: ['a@y.dev', 'bob@x.dev'] });
      expect(last.status).toBe(201);
      expect((await c.post(path, { emails: ['b@y.dev'] })).status).toBe(409);
      // Nothing to add is not an error, and editing goes on.
      expect((await c.post(path, { emails: ['bob@x.dev'] })).status).toBe(201);
      expect(
        (await c.patch(`${path}/${bob.member.id}`, { role: 'admin' })).status,
      ).toBe(200);
    });

    it('a full club takes nobody new by link, except people who were invited by email', async () => {
      const { ws } = await setupClub();
      const code = await inviteTo(ws.id);
      await fillClub(ws.id, 0);
      const stranger = await http(app, await cookieFor('stranger@y.dev')).post(
        `/api/join/${code}`,
      );
      expect(stranger.status).toBe(409);
      expect(stranger.body).toMatchObject({
        code: 'limit/reached',
        detail: 'This club is full. Ask a club admin for help.',
      });
      const invited = await http(app, await cookieFor('filler0@x.dev')).post(
        `/api/join/${code}`,
      );
      expect(invited.status).toBe(201);
    });

    it('a club holds a fixed number of shows; the ones it has can still be edited', async () => {
      const { ws } = await setupClub();
      await prisma.space.createMany({
        data: Array.from({ length: LIMITS.showsPerClub - 1 }, (_, i) => ({
          workspaceId: ws.id,
          name: `Filler ${i}`,
          eventAt: new Date(),
          lineup: [],
        })),
      });
      const c = http(app, await cookieFor('admin@x.dev'));
      const path = `/api/workspaces/${ws.id}/spaces`;
      const last = await c.post(path, showBody('The last one'));
      expect(last.status).toBe(201);
      const over = await c.post(path, showBody('One too many'));
      expect(over.status).toBe(409);
      expect(over.body.code).toBe('limit/reached');
      const edited = await c.patch(`/api/spaces/${last.body.id}`, {
        version: 1,
        ...showBody('Still editable'),
      });
      expect(edited.status).toBe(200);
    });
  });

  describe('scripts', () => {
    /** Runs a script on the test database. Never reads backend/.env. */
    async function run(
      script: string,
      args: string[] = [],
      env: Record<string, string> = {},
    ): Promise<{ ok: boolean; output: string }> {
      const options = {
        env: { ...process.env, DOTENV_CONFIG_PATH: '/dev/null', ...env },
      };
      return promisify(execFile)('npx', ['tsx', script, ...args], options)
        .then(
          ({ stdout }) => ({ ok: true, output: stdout }),
          (e: { stderr: string }) => ({ ok: false, output: e.stderr }),
        )
        .finally(everybodyLooks);
    }

    it('club:create starts a club whose admin takes their place after signing in with Google', async () => {
      const create = (...args: string[]) => run('scripts/create-club.ts', args);
      expect((await create('Only a name')).output).toContain('Usage:');
      expect((await create('CLB Mới', 'not-an-email')).output).toContain(
        'Check this email address',
      );
      expect(await prisma.workspace.count()).toBe(0);

      const made = await create('CLB Mới', 'Boss@X.dev');
      expect(made.ok).toBe(true);
      expect(made.output).toContain('sign in with Google as boss@x.dev');
      const again = await create('clb MỚI', 'other@x.dev');
      expect(again.ok).toBe(false);
      expect(again.output).toContain('already a club called');

      const ws = await prisma.workspace.findFirstOrThrow({
        include: { members: true },
      });
      expect(ws).toMatchObject({
        name: 'CLB Mới',
        parts: textsFor('vi').firstParts,
        inviteCode: null,
        members: [{ email: 'boss@x.dev', role: 'admin', userId: null }],
      });
      const signIn = await http(app).post('/api/auth/google', {
        credential: 'good:boss@x.dev',
      });
      expect(signIn.status).toBe(200);
      expect(signIn.body.memberships).toEqual([]);
      const cookie = (signIn.headers['set-cookie'] as unknown as string[])[0];
      const joined = await http(app, cookie.split(';')[0]).post(
        `/api/me/invitations/${ws.members[0].id}/accept`,
      );
      expect(joined.body).toMatchObject({ workspaceId: ws.id, role: 'admin' });
    });

    it('the seed deletes nothing in production, or where somebody signed in with Google', async () => {
      const { ws, admin } = await setupClub();
      const production = await run('prisma/seed.ts', [], {
        NODE_ENV: 'production',
        SEED_FORCE: '1',
      });
      expect(production.ok).toBe(false);
      // One that is online is always somebody's real club.
      const online = prisma.online && 'DATABASE_URL is not a file';
      expect(production.output).toContain(online ?? 'NODE_ENV is production');

      await prisma.user.update({
        where: { id: admin.user.id },
        data: { googleSub: 'g-admin' },
      });
      const real = await run('prisma/seed.ts');
      expect(real.ok).toBe(false);
      expect(real.output).toContain(
        online ?? 'signed in to this database with Google',
      );
      expect(await prisma.member.count({ where: { workspaceId: ws.id } })).toBe(
        4,
      );
    });
  });
});
