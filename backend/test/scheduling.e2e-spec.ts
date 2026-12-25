import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { createClub } from './helpers/factory';
import { changeFreeTime, freeTimePath } from './helpers/free-time';
import { http, loginAs } from './helpers/http';
import type { PrismaService } from '../src/database/prisma.service';
import type {
  Member,
  Prisma,
  Space,
  SpaceSong,
  Workspace,
} from '../src/generated/prisma/client';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { LIMITS } from '../src/contracts/api';
import type {
  HomeDto,
  RehearsalDto,
  RehearsalWriteResultDto,
  Role,
  SpaceAvailabilityDto,
} from '../src/contracts/api';
import {
  DAY,
  HOUR,
  addDaysYmd,
  songDedupeKey,
  todayYmd,
  zonedToInstant,
} from '../src/contracts/logic';

/*
 * Scheduling (U4): rehearsals, free time, the manager's availability view and Home.
 * Every date is computed from "today" in the club timezone, so the suite passes on any machine clock/zone.
 * Dev-login is throttled to 10/min per IP: each user signs in once in beforeAll (six sign-ins in total).
 */

/** Workspace.timezone default (the club's zone). */
const TZ = 'Asia/Ho_Chi_Minh';
const at = (days: number, hm: string): string =>
  zonedToInstant(addDaysYmd(todayYmd(TZ), days), hm, TZ).toISOString();
const asJson = (value: unknown) => value as Prisma.InputJsonValue;
const sorted = (ids: string[]) => [...ids].sort();

describe('scheduling (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  const cookies: Record<string, string> = {};
  const EMAILS = {
    root: 'root@lossify.local',
    lead: 'lead@lossify.local',
    alice: 'alice@lossify.local',
    bob: 'bob@lossify.local',
    carol: 'carol@lossify.local',
    dan: 'dan@lossify.local',
  } as const;
  type Who = keyof typeof EMAILS;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    await app.listen(0);
    await resetDb(prisma);
    for (const who of Object.keys(EMAILS) as Who[]) {
      cookies[who] = await loginAs(app, EMAILS[who]);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  /** Joins a signed-in user (their User row came from dev-login) to a club. */
  async function join(
    workspaceId: string,
    who: Who,
    role: Role = 'member',
  ): Promise<Member> {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: EMAILS[who] },
    });
    return prisma.member.create({
      data: {
        workspaceId,
        userId: user.id,
        email: EMAILS[who],
        role,
        capabilities: [],
        joinedAt: new Date(),
      },
    });
  }

  async function makeShow(
    workspaceId: string,
    name: string,
    eventAt: string,
    people: [Member, Role][],
  ): Promise<Space> {
    return prisma.space.create({
      data: {
        workspaceId,
        name,
        eventAt: new Date(eventAt),
        lineup: [],
        members: {
          create: people.map(([m, role]) => ({ memberId: m.id, role })),
        },
      },
    });
  }

  async function setLineup(
    spaceId: string,
    sections: { name: string; songIds: string[] }[],
  ) {
    await prisma.space.update({
      where: { id: spaceId },
      data: {
        lineup: asJson(
          sections.map((s) => ({
            id: randomUUID(),
            name: s.name,
            songIds: s.songIds,
          })),
        ),
      },
    });
  }

  async function makeSong(
    spaceId: string,
    title: string,
    parts: { name: string; memberIds: string[] }[],
  ): Promise<SpaceSong> {
    return prisma.spaceSong.create({
      data: {
        spaceId,
        title,
        artist: 'Artist',
        dedupeKey: songDedupeKey(title, 'Artist'),
        parts: asJson(
          parts.map((p) => ({
            id: randomUUID(),
            name: p.name,
            memberIds: p.memberIds,
          })),
        ),
      },
    });
  }

  /**
   * Club with root (club admin), lead (show admin), alice, bob, carol (show members), dan (club member, not in the show).
   * Show A: lineup "Main set" = [song1 (alice Vocals, bob Guitar), song2 (carol Bass)]; idea = not in the lineup.
   */
  async function buildClub() {
    const club: Workspace = await createClub(prisma);
    const root = await join(club.id, 'root', 'admin');
    const lead = await join(club.id, 'lead');
    const alice = await join(club.id, 'alice');
    const bob = await join(club.id, 'bob');
    const carol = await join(club.id, 'carol');
    const dan = await join(club.id, 'dan');
    const showA = await makeShow(
      club.id,
      `Show ${randomUUID().slice(0, 8)}`,
      at(10, '20:00'),
      [
        [lead, 'admin'],
        [alice, 'member'],
        [bob, 'member'],
        [carol, 'member'],
      ],
    );
    const song1 = await makeSong(showA.id, 'Tinh Co', [
      { name: 'Vocals', memberIds: [alice.id] },
      { name: 'Guitar', memberIds: [bob.id] },
    ]);
    const song2 = await makeSong(showA.id, 'Hen Gap', [
      { name: 'Bass', memberIds: [carol.id] },
    ]);
    const idea = await makeSong(showA.id, 'Idea Only', [
      { name: 'Vocals', memberIds: [alice.id] },
    ]);
    await setLineup(showA.id, [
      { name: 'Main set', songIds: [song1.id, song2.id] },
    ]);
    return {
      club,
      root,
      lead,
      alice,
      bob,
      carol,
      dan,
      showA,
      song1,
      song2,
      idea,
    };
  }

  const rehearsalBody = (over: Record<string, unknown> = {}) => ({
    startsAt: at(3, '19:00'),
    endsAt: at(3, '21:00'),
    location: 'Phòng CLB',
    note: '',
    fullCast: false,
    songIds: [],
    ...over,
  });

  const as = (who: Who) => http(app, cookies[who]);

  /** The RFC 9457 fields the assertions read. */
  interface Problem {
    code: string;
    reason: string;
    errors?: { path: string; message: string }[];
    existing?: { id: string };
    current?: { version: number; startsAt: string; location: string };
  }
  const problem = (body: unknown) => body as Problem;

  describe('rehearsals', () => {
    it('creates a rehearsal: called people are the union of the songs parts (201)', async () => {
      const w = await buildClub();
      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          songIds: [w.song1.id, w.song2.id],
        }),
      );
      expect(res.status).toBe(201);
      const body = res.body as RehearsalWriteResultDto;
      expect(body.rehearsal.calledMemberIds).toEqual(
        sorted([w.alice.id, w.bob.id, w.carol.id]),
      );
      expect(body.rehearsal.songIds).toEqual([w.song1.id, w.song2.id]);
      expect(body.rehearsal.previous).toBeNull();
      expect(body.rehearsal.changedAt).toBeNull();
      // nobody has free time yet: the server says so, but still saves
      expect(body.warnings).toContainEqual({
        type: 'not-free',
        memberIds: sorted([w.alice.id, w.bob.id, w.carol.id]),
      });
    });

    it('whole cast calls every show member', async () => {
      const w = await buildClub();
      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          fullCast: true,
        }),
      );
      expect(res.status).toBe(201);
      const body = res.body as RehearsalWriteResultDto;
      expect(body.rehearsal.fullCast).toBe(true);
      expect(body.rehearsal.calledMemberIds).toEqual(
        sorted([w.lead.id, w.alice.id, w.bob.id, w.carol.id]),
      );
    });

    it('end before start is 422 on body.endsAt', async () => {
      const w = await buildClub();
      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(3, '19:00'),
          endsAt: at(3, '18:00'),
          songIds: [w.song1.id],
        }),
      );
      expect(res.status).toBe(422);
      expect(problem(res.body).code).toBe('validation/failed');
      expect(problem(res.body).errors?.map((e) => e.path)).toContain(
        'body.endsAt',
      );
    });

    it('a song that is not in the lineup is 422 on body.songIds.N', async () => {
      const w = await buildClub();
      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          songIds: [w.song1.id, w.idea.id],
        }),
      );
      expect(res.status).toBe(422);
      expect(problem(res.body).errors).toEqual([
        {
          path: 'body.songIds.1',
          message: "This song isn't in the setlist",
          reason: 'song/not-in-this-lineup',
        },
      ]);
    });

    it('the same rehearsal twice: the second is 409 rehearsal/duplicate with existing.id (case and accents ignored)', async () => {
      const w = await buildClub();
      const first = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          songIds: [w.song1.id, w.song2.id],
        }),
      );
      expect(first.status).toBe(201);
      const firstId = (first.body as RehearsalWriteResultDto).rehearsal.id;
      const second = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          location: 'PHONG clb',
          songIds: [w.song2.id, w.song1.id],
        }),
      );
      expect(second.status).toBe(409);
      expect(problem(second.body).code).toBe('rehearsal/duplicate');
      expect(problem(second.body).existing?.id).toBe(firstId);
    });

    it('warns double-booked when a called person is in an overlapping rehearsal of another show', async () => {
      const w = await buildClub();
      const showB = await makeShow(
        w.club.id,
        `Other ${randomUUID().slice(0, 8)}`,
        at(10, '20:00'),
        [[w.bob, 'member']],
      );
      const song3 = await makeSong(showB.id, 'Other Song', [
        { name: 'Guitar', memberIds: [w.bob.id] },
      ]);
      await setLineup(showB.id, [{ name: 'Main set', songIds: [song3.id] }]);
      const otherRehearsal = await as('root').post(
        `/api/spaces/${showB.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(3, '18:00'),
          endsAt: at(3, '20:00'),
          location: 'Studio B',
          songIds: [song3.id],
        }),
      );
      expect(otherRehearsal.status).toBe(201);

      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          songIds: [w.song1.id],
        }),
      );
      expect(res.status).toBe(201);
      const { rehearsal, warnings } = res.body as RehearsalWriteResultDto;
      // To whoever runs only this show, the other one does not exist.
      const clash = { type: 'double-booked', memberIds: [w.bob.id] };
      expect(warnings).toContainEqual({ ...clash, spaceId: null });
      expect(res.text).not.toContain(showB.id);
      const seenByAdmin = await as('root').put(
        `/api/spaces/${w.showA.id}/rehearsals/${rehearsal.id}`,
        rehearsalBody({ songIds: [w.song1.id], version: 1 }),
      );
      expect(
        (seenByAdmin.body as RehearsalWriteResultDto).warnings,
      ).toContainEqual({ ...clash, spaceId: showB.id });
    });

    it('warns location-busy for an overlapping rehearsal at the same place (case-insensitive)', async () => {
      const w = await buildClub();
      await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(4, '18:00'),
          endsAt: at(4, '20:00'),
          location: 'Studio X',
          songIds: [w.song1.id],
        }),
      );
      const second = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(4, '19:30'),
          endsAt: at(4, '21:30'),
          location: 'studio x',
          songIds: [w.song2.id],
        }),
      );
      expect(second.status).toBe(201);
      const warnings = (second.body as RehearsalWriteResultDto).warnings;
      expect(warnings).toContainEqual({ type: 'location-busy' });
    });

    it('warns not-free only for called people without free time over the whole block', async () => {
      const w = await buildClub();
      await prisma.availabilitySlot.create({
        data: {
          memberId: w.alice.id,
          startsAt: new Date(at(5, '17:00')),
          endsAt: new Date(at(5, '23:00')),
        },
      });
      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(5, '19:00'),
          endsAt: at(5, '21:00'),
          songIds: [w.song1.id],
        }),
      );
      expect(res.status).toBe(201);
      const warnings = (res.body as RehearsalWriteResultDto).warnings;
      expect(warnings).toContainEqual({
        type: 'not-free',
        memberIds: [w.bob.id],
      });
    });

    it('warns in-past for a rehearsal that started before now', async () => {
      const w = await buildClub();
      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(-3, '19:00'),
          endsAt: at(-3, '21:00'),
          songIds: [w.song1.id],
        }),
      );
      expect(res.status).toBe(201);
      expect((res.body as RehearsalWriteResultDto).warnings).toContainEqual({
        type: 'in-past',
      });
    });

    it('warns after-show for a rehearsal that starts after the show', async () => {
      const w = await buildClub();
      const res = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(11, '19:00'),
          endsAt: at(11, '21:00'),
          songIds: [w.song1.id],
        }),
      );
      expect(res.status).toBe(201);
      expect((res.body as RehearsalWriteResultDto).warnings).toContainEqual({
        type: 'after-show',
      });
    });

    it('moving a future rehearsal sets previous and changedAt; a note-only edit keeps them', async () => {
      const w = await buildClub();
      const created = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(6, '19:00'),
          endsAt: at(6, '21:00'),
          songIds: [w.song1.id],
        }),
      );
      const before = (created.body as RehearsalWriteResultDto).rehearsal;
      const id = before.id;

      const moved = await as('lead').put(
        `/api/spaces/${w.showA.id}/rehearsals/${id}`,
        rehearsalBody({
          startsAt: at(6, '20:00'),
          endsAt: at(6, '22:00'),
          songIds: [w.song1.id],
          version: 1,
        }),
      );
      expect(moved.status).toBe(200);
      const movedBody = (moved.body as RehearsalWriteResultDto).rehearsal;
      expect(movedBody.version).toBe(2);
      expect(movedBody.previous).toEqual({
        startsAt: before.startsAt,
        endsAt: before.endsAt,
        location: before.location,
      });
      expect(movedBody.changedAt).not.toBeNull();

      const noted = await as('lead').put(
        `/api/spaces/${w.showA.id}/rehearsals/${id}`,
        rehearsalBody({
          startsAt: at(6, '20:00'),
          endsAt: at(6, '22:00'),
          songIds: [w.song1.id],
          note: 'Bring the capo',
          version: 2,
        }),
      );
      expect(noted.status).toBe(200);
      const notedBody = (noted.body as RehearsalWriteResultDto).rehearsal;
      expect(notedBody.version).toBe(3);
      expect(notedBody.note).toBe('Bring the capo');
      expect(notedBody.previous).toEqual(movedBody.previous);
      expect(notedBody.changedAt).toBe(movedBody.changedAt);
    });

    it('called people answer; a new time or place clears the answers, a note does not', async () => {
      const w = await buildClub();
      const base = `/api/spaces/${w.showA.id}/rehearsals`;
      const created = await as('lead').post(
        base,
        rehearsalBody({ songIds: [w.song1.id] }),
      );
      const { id } = (created.body as RehearsalWriteResultDto).rehearsal;

      const late = await as('alice').put(`${base}/${id}/me`, {
        reply: 'late',
        note: 'After class',
      });
      expect(late.status).toBe(200);
      expect((late.body as RehearsalDto).replies).toEqual([
        {
          memberId: w.alice.id,
          reply: 'late',
          note: 'After class',
          setBy: null,
        },
      ]);
      await as('bob').put(`${base}/${id}/me`, { reply: 'yes' });
      // Carol is only on song 2, dan is not in the show at all.
      expect(
        (await as('carol').put(`${base}/${id}/me`, { reply: 'yes' })).status,
      ).toBe(403);
      expect(
        (await as('dan').put(`${base}/${id}/me`, { reply: 'yes' })).status,
      ).toBe(404);
      const back = await as('bob').put(`${base}/${id}/me`, { reply: null });
      expect((back.body as RehearsalDto).replies).toEqual([]);

      const edit = (version: number, over: Record<string, unknown>) =>
        as('lead').put(
          `${base}/${id}`,
          rehearsalBody({ songIds: [w.song1.id], version, ...over }),
        );
      const noted = await edit(1, { note: 'Bring water' });
      expect(
        (noted.body as RehearsalWriteResultDto).rehearsal.replies,
      ).toHaveLength(1);
      const moved = await edit(2, { location: 'Studio B2' });
      expect((moved.body as RehearsalWriteResultDto).rehearsal.replies).toEqual(
        [],
      );
    });

    it('whoever moves a rehearsal keeps their own yes, and nothing else, while they are called', async () => {
      const w = await buildClub();
      const base = `/api/spaces/${w.showA.id}/rehearsals`;
      const created = await as('lead').post(
        base,
        rehearsalBody({ fullCast: true }),
      );
      const { id } = (created.body as RehearsalWriteResultDto).rehearsal;
      const answer = (who: Who, reply: string) =>
        as(who).put(`${base}/${id}/me`, { reply });
      let version = 1;
      const move = async (who: Who, over: Record<string, unknown>) => {
        const res = await as(who).put(
          `${base}/${id}`,
          rehearsalBody({ fullCast: true, version: version++, ...over }),
        );
        expect(res.status).toBe(200);
        const { rehearsal } = res.body as RehearsalWriteResultDto;
        return rehearsal.replies.map((r) => [r.memberId, r.reply]);
      };
      await answer('lead', 'yes');
      await answer('alice', 'yes');
      expect(await move('lead', { location: 'Studio B2' })).toEqual([
        [w.lead.id, 'yes'],
      ]);
      // Somebody else moves it: everybody answers again, the lead too.
      expect(await move('root', { location: 'Studio B3' })).toEqual([]);
      // "Late" was said about the old time.
      await answer('lead', 'late');
      expect(await move('lead', { location: 'Studio B4' })).toEqual([]);
      // Moved to songs the lead is not on.
      await answer('lead', 'yes');
      const songs = { fullCast: false, songIds: [w.song1.id] };
      expect(await move('lead', { location: 'Studio B5', ...songs })).toEqual(
        [],
      );
      expect(await prisma.rehearsalReply.count()).toBe(0);
    });

    it('correcting one that is over keeps the answers; a new time ahead clears them', async () => {
      const w = await buildClub();
      const { id } = await prisma.rehearsal.create({
        data: {
          spaceId: w.showA.id,
          startsAt: new Date(at(-3, '19:00')),
          endsAt: new Date(at(-3, '21:00')),
          location: 'Phòng Cũ',
          fullCast: true,
          songIds: [],
          replies: {
            create: [
              { memberId: w.alice.id, reply: 'yes' },
              { memberId: w.bob.id, reply: 'no', note: 'Khám bệnh' },
            ],
          },
        },
      });
      const correct = async (version: number, over: Record<string, unknown>) =>
        (
          (
            await as('lead').put(
              `/api/spaces/${w.showA.id}/rehearsals/${id}`,
              rehearsalBody({
                startsAt: at(-3, '19:00'),
                endsAt: at(-3, '21:00'),
                fullCast: true,
                version,
                ...over,
              }),
            )
          ).body as RehearsalWriteResultDto
        ).rehearsal;
      const placed = await correct(1, { location: 'Phòng Mới' });
      expect(placed).toMatchObject({ location: 'Phòng Mới', version: 2 });
      expect(placed.replies.map((r) => r.reply).sort()).toEqual(['no', 'yes']);
      const earlier = { startsAt: at(-3, '18:00'), endsAt: at(-3, '20:00') };
      expect((await correct(2, earlier)).replies).toHaveLength(2);
      const ahead = { startsAt: at(3, '18:00'), endsAt: at(3, '20:00') };
      expect((await correct(3, ahead)).replies).toEqual([]);
    });

    it('an answer counts only for the time and place that the page showed', async () => {
      const w = await buildClub();
      const base = `/api/spaces/${w.showA.id}/rehearsals`;
      const created = await as('lead').post(
        base,
        rehearsalBody({ fullCast: true, location: 'Phòng Cũ' }),
      );
      const { id, startsAt, endsAt, location } = (
        created.body as RehearsalWriteResultDto
      ).rehearsal;
      const shown = { startsAt, endsAt, location };
      const paths = [`${base}/${id}/me`, `${base}/${id}/replies/${w.bob.id}`];
      const answer = (path: string, more: object) =>
        as('lead').put(path, { reply: 'yes', ...more });
      for (const path of paths)
        expect((await answer(path, shown)).status).toBe(200);

      const now = {
        startsAt: at(4, '18:00'),
        endsAt: at(4, '20:00'),
        location: 'Phòng Mới',
      };
      await as('root').put(
        `${base}/${id}`,
        rehearsalBody({ fullCast: true, version: 1, ...now }),
      );
      for (const path of paths)
        for (const old of [
          shown,
          { ...now, startsAt },
          { ...now, endsAt },
          { location },
        ]) {
          const refused = await answer(path, old);
          expect(refused.status).toBe(409);
          expect(problem(refused.body)).toMatchObject({
            code: 'conflict/stale-version',
            reason: 'rehearsal/moved',
            current: { id, ...now },
          });
        }
      expect(await prisma.rehearsalReply.count()).toBe(0);
      for (const path of paths) {
        expect((await answer(path, now)).status).toBe(200);
        // A page that was open before this existed.
        expect((await answer(path, {})).status).toBe(200);
      }
    });

    it('a person can delete their own note at any time, and the answer stays', async () => {
      const w = await buildClub();
      const base = `/api/spaces/${w.showA.id}/rehearsals`;
      const { id } = await prisma.rehearsal.create({
        data: {
          spaceId: w.showA.id,
          startsAt: new Date(at(-3, '19:00')),
          endsAt: new Date(at(-3, '21:00')),
          location: 'Phòng CLB',
          fullCast: true,
          songIds: [],
          replies: {
            create: [
              { memberId: w.alice.id, reply: 'no', note: 'Khám bệnh' },
              { memberId: w.bob.id, reply: 'late', note: 'Đi làm về' },
            ],
          },
        },
      });
      const publish = jest.spyOn(hub, 'publish');
      const mine = await as('alice').delete(`${base}/${id}/me/note`);
      expect(mine.status).toBe(200);
      expect((mine.body as RehearsalDto).replies).toEqual([
        { memberId: w.alice.id, reply: 'no', note: '', setBy: null },
      ]);
      // Nobody can add one after the rehearsal.
      const again = { reply: 'no', note: 'Khám bệnh' };
      expect((await as('alice').put(`${base}/${id}/me`, again)).status).toBe(
        403,
      );
      expect(publish.mock.calls.map(([e]) => e.entity)).toEqual(['rehearsals']);

      // Also when the rehearsal does not need them any more. Without a note there is nothing to do.
      await prisma.rehearsal.update({
        where: { id },
        data: { fullCast: false, songIds: [w.song2.id] },
      });
      for (const who of ['bob', 'bob', 'carol', 'root'] as const)
        expect((await as(who).delete(`${base}/${id}/me/note`)).status).toBe(
          200,
        );
      expect(publish).toHaveBeenCalledTimes(2);
      const kept = await prisma.rehearsalReply.findMany({
        where: { rehearsalId: id },
      });
      expect(kept.map((r) => [r.memberId, r.reply, r.note])).toEqual(
        expect.arrayContaining([
          [w.alice.id, 'no', ''],
          [w.bob.id, 'late', ''],
        ]),
      );
    });

    it('one that is gone says so, but only to people who can open the show', async () => {
      const w = await buildClub();
      const base = `/api/spaces/${w.showA.id}/rehearsals`;
      const gone = `${base}/${randomUUID()}`;
      const requests = (who: Who) => [
        as(who).put(gone, rehearsalBody({ fullCast: true, version: 1 })),
        as(who).delete(gone),
        as(who).put(`${gone}/me`, { reply: 'yes' }),
        as(who).delete(`${gone}/me/note`),
        as(who).put(`${gone}/replies/${w.bob.id}`, { reply: 'yes' }),
      ];
      const said = async (who: Who) =>
        (await Promise.all(requests(who))).map(
          (res) => `${res.status} ${problem(res.body).reason}`,
        );
      expect(await said('lead')).toEqual(
        Array(5).fill('404 rehearsal/not-here'),
      );
      expect(await said('dan')).toEqual(Array(5).fill('404 not-found'));
    });

    it('answers and their notes are for show admins; everyone else gets only their own', async () => {
      const w = await buildClub();
      const base = `/api/spaces/${w.showA.id}/rehearsals`;
      const created = await as('lead').post(
        base,
        rehearsalBody({ songIds: [w.song1.id] }),
      );
      const { id } = (created.body as RehearsalWriteResultDto).rehearsal;
      const answer = (who: Who, note: string) =>
        as(who).put(`${base}/${id}/me`, { reply: 'no', note });
      await answer('alice', 'Family funeral');
      const mine = [
        { memberId: w.bob.id, reply: 'no', note: 'Exam', setBy: null },
      ];
      const all = [
        {
          memberId: w.alice.id,
          reply: 'no',
          note: 'Family funeral',
          setBy: null,
        },
        ...mine,
      ];
      const replied = await answer('bob', 'Exam');
      expect((replied.body as RehearsalDto).replies).toEqual(mine);

      const listed = async (who: Who) =>
        ((await as(who).get(base)).body as RehearsalDto[])[0].replies;
      expect(await listed('bob')).toEqual(mine);
      expect(await listed('carol')).toEqual([]);
      expect(await listed('lead')).toEqual(expect.arrayContaining(all));
      expect(await listed('root')).toHaveLength(2);

      const atHome = async (who: Who) => {
        const res = await as(who).get(`/api/workspaces/${w.club.id}/home`);
        return (res.body as HomeDto).shows[0].nextRehearsals[0].replies;
      };
      expect(await atHome('bob')).toEqual(mine);
      await prisma.spaceMember.update({
        where: {
          spaceId_memberId: { spaceId: w.showA.id, memberId: w.bob.id },
        },
        data: { role: 'admin' },
      });
      // Home asks for your own answer, whatever you manage.
      expect(await atHome('bob')).toEqual(mine);
      expect(await listed('bob')).toEqual(expect.arrayContaining(all));
    });

    it('a full show takes no new rehearsal, but the planned ones can still move', async () => {
      const w = await buildClub();
      await prisma.rehearsal.createMany({
        data: Array.from({ length: LIMITS.rehearsalsPerShow - 1 }, (_, i) => ({
          spaceId: w.showA.id,
          startsAt: new Date(at(-1, '08:00')),
          endsAt: new Date(at(-1, '09:00')),
          location: `Room ${i}`,
          songIds: [],
        })),
      });
      const base = `/api/spaces/${w.showA.id}/rehearsals`;
      const body = rehearsalBody({ songIds: [w.song1.id] });
      const last = await as('lead').post(base, body);
      expect(last.status).toBe(201);
      const over = await as('lead').post(base, {
        ...body,
        location: 'One too many',
      });
      expect(over.status).toBe(409);
      expect(problem(over.body).code).toBe('limit/reached');
      const { id } = (last.body as RehearsalWriteResultDto).rehearsal;
      const moved = await as('lead').put(`${base}/${id}`, {
        ...body,
        location: 'Studio B',
        version: 1,
      });
      expect(moved.status).toBe(200);
    });

    it('an update with a stale version is 409 conflict/stale-version with the current rehearsal', async () => {
      const w = await buildClub();
      const created = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(6, '18:00'),
          endsAt: at(6, '19:00'),
          songIds: [w.song1.id],
        }),
      );
      const id = (created.body as RehearsalWriteResultDto).rehearsal.id;
      await as('lead').put(
        `/api/spaces/${w.showA.id}/rehearsals/${id}`,
        rehearsalBody({
          startsAt: at(6, '18:30'),
          endsAt: at(6, '19:30'),
          songIds: [w.song1.id],
          version: 1,
        }),
      );
      const stale = await as('lead').put(
        `/api/spaces/${w.showA.id}/rehearsals/${id}`,
        rehearsalBody({
          startsAt: at(6, '17:00'),
          endsAt: at(6, '18:00'),
          songIds: [w.song1.id],
          version: 1,
        }),
      );
      expect(stale.status).toBe(409);
      expect(problem(stale.body).code).toBe('conflict/stale-version');
      expect(problem(stale.body).current?.version).toBe(2);
    });

    it('a plain show member cannot plan rehearsals (403); a club member outside the show gets 404', async () => {
      const w = await buildClub();
      const member = await as('alice').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          songIds: [w.song1.id],
        }),
      );
      expect(member.status).toBe(403);
      const outsider = await as('dan').get(
        `/api/spaces/${w.showA.id}/rehearsals`,
      );
      expect(outsider.status).toBe(404);
    });

    it('lists rehearsals by start time, publishes after commit, and deletes with 204', async () => {
      const w = await buildClub();
      const publish = jest.spyOn(hub, 'publish');
      const late = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(8, '19:00'),
          endsAt: at(8, '21:00'),
          songIds: [w.song1.id],
        }),
      );
      const early = await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({
          startsAt: at(7, '19:00'),
          endsAt: at(7, '21:00'),
          songIds: [w.song2.id],
        }),
      );
      const lateId = (late.body as RehearsalWriteResultDto).rehearsal.id;
      const earlyId = (early.body as RehearsalWriteResultDto).rehearsal.id;
      expect(publish).toHaveBeenCalledWith(
        expect.objectContaining({
          entity: 'rehearsals',
          action: 'created',
          spaceId: w.showA.id,
          ids: [earlyId],
        }),
      );

      const list = await as('alice').get(
        `/api/spaces/${w.showA.id}/rehearsals`,
      );
      expect(list.status).toBe(200);
      const ids = (list.body as RehearsalDto[]).map((r) => r.id);
      expect(ids).toEqual([earlyId, lateId]);

      const removed = await as('lead').delete(
        `/api/spaces/${w.showA.id}/rehearsals/${earlyId}`,
      );
      expect(removed.status).toBe(204);
      const after = (
        await as('alice').get(`/api/spaces/${w.showA.id}/rehearsals`)
      ).body as RehearsalDto[];
      expect(after.map((r) => r.id)).toEqual([lateId]);
      const gone = await as('lead').delete(
        `/api/spaces/${w.showA.id}/rehearsals/${earlyId}`,
      );
      expect(gone.status).toBe(404);
    });
  });

  describe('free time', () => {
    type Hours = [day: number, from: string, to: string];
    const range = ([day, from, to]: Hours) => ({
      startsAt: at(day, from),
      endsAt: at(day, to),
    });
    const blocksOf = async (of: Member) =>
      (
        await prisma.availabilitySlot.findMany({
          where: { memberId: of.id },
          orderBy: { startsAt: 'asc' },
        })
      ).map(({ startsAt, endsAt }) => ({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      }));
    const change = (
      who: Who,
      of: Member,
      { add = [], remove = [] }: { add?: Hours[]; remove?: Hours[] },
    ) =>
      changeFreeTime(as(who), freeTimePath(of), {
        add: add.map(range),
        remove: remove.map(range),
      });

    it('joins hours that overlap or touch, those of the request and those that are there', async () => {
      const w = await buildClub();
      const published = jest.spyOn(hub, 'publish');
      const res = await change('alice', w.alice, {
        add: [
          [2, '09:00', '12:00'],
          [2, '11:00', '14:00'],
          [2, '18:00', '21:00'],
        ],
      });
      expect([res.status, res.body]).toEqual([204, {}]);
      expect(await blocksOf(w.alice)).toEqual(
        [[2, '09:00', '14:00'] as Hours, [2, '18:00', '21:00'] as Hours].map(
          range,
        ),
      );
      await change('alice', w.alice, { add: [[2, '21:00', '22:00']] });
      await change('alice', w.alice, { add: [[2, '14:00', '18:00']] });
      expect(await blocksOf(w.alice)).toEqual([range([2, '09:00', '22:00'])]);
      expect(published).toHaveBeenCalledTimes(3);
    });

    it('takes an hour out of the middle of an evening, and names no block for it', async () => {
      const w = await buildClub();
      await change('alice', w.alice, { add: [[2, '18:00', '22:00']] });
      const cut = await change('alice', w.alice, {
        remove: [[2, '19:00', '20:00']],
      });
      expect(cut.status).toBe(204);
      expect(await blocksOf(w.alice)).toEqual([
        range([2, '18:00', '19:00']),
        range([2, '20:00', '22:00']),
      ]);
      // `remove` comes first, so an evening is replaced by what is left of it.
      await change('alice', w.alice, {
        remove: [[2, '18:00', '22:00']],
        add: [[2, '20:30', '22:00']],
      });
      expect(await blocksOf(w.alice)).toEqual([range([2, '20:30', '22:00'])]);
      // What nobody has marked can be taken away as well.
      const none = await change('alice', w.alice, {
        remove: [[3, '08:00', '09:00']],
      });
      expect(none.status).toBe(204);
    });

    it('changes nothing more when the same request comes again, at the same moment too', async () => {
      const w = await buildClub();
      await change('alice', w.alice, { add: [[2, '18:00', '22:00']] });
      const again = () =>
        change('alice', w.alice, {
          remove: [[2, '19:00', '20:00']],
          add: [[2, '08:00', '09:00']],
        });
      const all = await Promise.all([again(), again(), again()]);
      expect(all.map((r) => r.status)).toEqual([204, 204, 204]);
      const rows = () =>
        prisma.availabilitySlot.findMany({ where: { memberId: w.alice.id } });
      const once = await rows();
      expect(once).toHaveLength(3);
      await again();
      // Not even written again: they are the same rows.
      expect(await rows()).toEqual(once);
    });

    it('is as it was when the server fails in the middle of a change', async () => {
      const w = await buildClub();
      await change('alice', w.alice, { add: [[2, '18:00', '22:00']] });
      await change('lead', w.alice, { add: [[3, '18:00', '22:00']] });
      const all = async () => ({
        blocks: await prisma.availabilitySlot.findMany(),
        help: await prisma.freeTimeHelp.findMany(),
      });
      const before = await all();
      const published = jest.spyOn(hub, 'publish');
      const fail = async (table: string, when: string) => {
        await prisma.$executeRawUnsafe(
          `CREATE TRIGGER broken BEFORE ${when} ON "${table}" BEGIN INSERT INTO "missing" VALUES (1); END`,
        );
        const cut = await change('alice', w.alice, {
          remove: [
            [2, '19:00', '20:00'],
            [3, '19:00', '20:00'],
          ],
        });
        await prisma.$executeRawUnsafe('DROP TRIGGER broken');
        return cut.status;
      };
      // Once the evening is deleted, and once the rest of it is there again but not the note about the helper.
      expect(await fail('AvailabilitySlot', 'INSERT')).toBe(500);
      expect(await all()).toEqual(before);
      expect(await fail('FreeTimeHelp', 'UPDATE')).toBe(500);
      expect(await all()).toEqual(before);
      expect(published).not.toHaveBeenCalled();
    });

    it('refuses hours that are over, and the rest of the request with them', async () => {
      const w = await buildClub();
      await prisma.availabilitySlot.create({
        data: { memberId: w.alice.id, ...range([-2, '18:00', '21:00']) },
      });
      const before = await blocksOf(w.alice);
      const over = {
        message: 'Choose a time from today onwards',
        reason: 'time/past',
      };
      for (const who of ['alice', 'lead', 'root'] as const) {
        const res = await change(who, w.alice, {
          add: [
            [2, '18:00', '19:00'],
            [-2, '08:00', '09:00'],
          ],
          remove: [[-2, '18:00', '21:00']],
        });
        expect(res.status).toBe(422);
        expect(problem(res.body).code).toBe('slot/in-past');
        expect(problem(res.body).errors).toEqual([
          { path: 'body.remove.0.endsAt', ...over },
          { path: 'body.add.1.endsAt', ...over },
        ]);
      }
      expect(await blocksOf(w.alice)).toEqual(before);
    });

    it('can still change an evening that has begun', async () => {
      const w = await buildClub();
      const hour = (n: number) => new Date(Date.now() + n * HOUR).toISOString();
      const running = { startsAt: hour(-1), endsAt: hour(2) };
      const send = (body: Parameters<typeof changeFreeTime>[2]) =>
        changeFreeTime(as('alice'), freeTimePath(w.alice), body);
      expect((await send({ add: [running] })).status).toBe(204);
      expect(await blocksOf(w.alice)).toEqual([running]);
      expect((await send({ remove: [running] })).status).toBe(204);
      expect(await blocksOf(w.alice)).toEqual([]);
    });

    it('a manager sees every show member, with empty arrays for those without slots', async () => {
      const w = await buildClub();
      await prisma.availabilitySlot.create({
        data: {
          memberId: w.alice.id,
          startsAt: new Date(at(3, '09:00')),
          endsAt: new Date(at(3, '10:00')),
        },
      });
      const from = zonedToInstant(
        addDaysYmd(todayYmd(TZ), 0),
        '00:00',
        TZ,
      ).toISOString();
      const to = new Date(Date.parse(from) + 14 * 86_400_000).toISOString();
      const res = await as('lead').get(
        `/api/spaces/${w.showA.id}/availability?from=${from}&to=${to}`,
      );
      expect(res.status).toBe(200);
      const body = res.body as SpaceAvailabilityDto;
      expect(body.members).toHaveLength(4);
      const byId = new Map(body.members.map((m) => [m.memberId, m.slots]));
      expect(byId.get(w.alice.id)).toHaveLength(1);
      expect(byId.get(w.bob.id)).toEqual([]);
      expect(byId.get(w.lead.id)).toEqual([]);
      expect(byId.get(w.carol.id)).toEqual([]);
    });

    it('a manager sees when other shows need their people, merged and without saying which show', async () => {
      const w = await buildClub();
      const book = async (
        people: Member[],
        slots: [start: string, end: string][],
      ) => {
        const show = await makeShow(
          w.club.id,
          `Hidden ${randomUUID().slice(0, 8)}`,
          at(10, '20:00'),
          people.map((m) => [m, 'member']),
        );
        await prisma.rehearsal.createMany({
          data: slots.map(([start, end]) => ({
            spaceId: show.id,
            startsAt: new Date(start),
            endsAt: new Date(end),
            location: 'Hidden studio',
            fullCast: true,
            songIds: [],
          })),
        });
        return show;
      };
      const hidden = await book(
        [w.bob, w.dan],
        [
          [at(3, '18:00'), at(3, '20:00')],
          [at(3, '19:00'), at(3, '21:00')],
          [at(5, '19:00'), at(5, '20:00')],
          [at(20, '19:00'), at(20, '20:00')], // after the range
        ],
      );
      await book([w.bob, w.alice], [[at(3, '20:30'), at(3, '22:00')]]);
      // Their own show's rehearsals are already on the page.
      await as('lead').post(
        `/api/spaces/${w.showA.id}/rehearsals`,
        rehearsalBody({ fullCast: true, location: 'Own room' }),
      );
      // Another club never counts.
      const other = await createClub(prisma, 'Other club');
      const away = await makeShow(other.id, 'Away', at(10, '20:00'), []);
      await prisma.rehearsal.create({
        data: {
          spaceId: away.id,
          startsAt: new Date(at(4, '19:00')),
          endsAt: new Date(at(4, '20:00')),
          location: 'Away',
          fullCast: true,
          songIds: [],
        },
      });

      const res = await as('lead').get(
        `/api/spaces/${w.showA.id}/availability?from=${at(0, '00:00')}&to=${at(14, '00:00')}`,
      );
      expect(res.status).toBe(200);
      const body = res.body as SpaceAvailabilityDto;
      const busy = new Map(body.members.map((m) => [m.memberId, m.busy]));
      expect(busy.get(w.bob.id)).toEqual([
        { startsAt: at(3, '18:00'), endsAt: at(3, '22:00') },
        { startsAt: at(5, '19:00'), endsAt: at(5, '20:00') },
      ]);
      expect(busy.get(w.alice.id)).toEqual([
        { startsAt: at(3, '20:30'), endsAt: at(3, '22:00') },
      ]);
      expect(busy.get(w.carol.id)).toEqual([]);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain('Hidden');
      expect(text).not.toContain(hidden.id);
      expect(text).not.toContain(w.dan.id);
    });

    describe('limit', () => {
      /** Free-time blocks of ten minutes, one per hour, so none of them touch. */
      const fill = (memberId: string, from: number, count: number) =>
        prisma.availabilitySlot.createMany({
          data: Array.from({ length: count }, (_, i) => ({
            memberId,
            startsAt: new Date(from + i * 3_600_000),
            endsAt: new Date(from + i * 3_600_000 + 600_000),
          })),
        });
      const countOf = (memberId: string) =>
        prisma.availabilitySlot.count({ where: { memberId } });

      it('counts blocks that are not over, after joining; a full list can still be changed', async () => {
        const w = await buildClub();
        const { id } = w.alice;
        const add = (...hours: [string, string][]) =>
          change('alice', w.alice, {
            add: hours.map(([from, to]): Hours => [2, from, to]),
          });
        await fill(id, Date.now() - 400 * DAY, 500);
        await fill(id, Date.now() + 30 * DAY, LIMITS.slotsPerPerson - 2);
        const before = await countOf(id);

        const three = await add(
          ['08:00', '09:00'],
          ['11:00', '12:00'],
          ['14:00', '16:00'],
        );
        expect(three.status).toBe(409);
        expect(problem(three.body).code).toBe('limit/reached');
        expect(await countOf(id)).toBe(before);

        // Three again, but two of them are one block.
        const two = await add(
          ['08:00', '09:00'],
          ['09:00', '11:00'],
          ['14:00', '16:00'],
        );
        expect(two.status).toBe(204);
        expect((await add(['18:00', '19:00'])).status).toBe(409);
        // An hour out of the middle makes one block more.
        const cut = await change('alice', w.alice, {
          remove: [[2, '09:00', '10:00']],
        });
        expect(cut.status).toBe(409);
        expect(await blocksOf(w.alice)).toContainEqual(
          range([2, '08:00', '11:00']),
        );

        // Longer, moved, deleted: none of these adds a block.
        expect((await add(['16:00', '17:00'])).status).toBe(204);
        const moved = await change('alice', w.alice, {
          remove: [[2, '08:00', '11:00']],
          add: [[2, '06:00', '07:00']],
        });
        expect(moved.status).toBe(204);
        await change('alice', w.alice, { remove: [[2, '06:00', '07:00']] });
        expect((await add(['18:00', '19:00'])).status).toBe(204);
      });

      it('blocks that are over cannot pile up without end', async () => {
        const w = await buildClub();
        await fill(
          w.alice.id,
          Date.now() - 1000 * DAY,
          10 * LIMITS.slotsPerPerson,
        );
        const res = await change('alice', w.alice, {
          add: [[2, '18:00', '19:00']],
        });
        expect(res.status).toBe(409);
        expect(problem(res.body).code).toBe('limit/reached');
      });

      it('takes a whole board in one request, and no more than that', async () => {
        const w = await buildClub();
        const most = LIMITS.freeTimeRangesPerChange;
        const ranges = Array.from({ length: most + 1 }, (_, i) => ({
          startsAt: new Date(Date.now() + (24 + 2 * i) * HOUR).toISOString(),
          endsAt: new Date(Date.now() + (25 + 2 * i) * HOUR).toISOString(),
        }));
        const send = (body: Parameters<typeof changeFreeTime>[2]) =>
          changeFreeTime(as('alice'), freeTimePath(w.alice), body);
        for (const list of ['add', 'remove'] as const) {
          const res = await send({ [list]: ranges });
          expect(res.status).toBe(422);
          expect(problem(res.body).errors).toMatchObject([
            { path: `body.${list}` },
          ]);
        }
        const full = ranges.slice(0, most);
        expect((await send({ add: full })).status).toBe(204);
        expect(await blocksOf(w.alice)).toEqual(full);
        expect((await send({ add: full, remove: full })).status).toBe(204);
        expect(await blocksOf(w.alice)).toEqual(full);
        expect((await send({ remove: full })).status).toBe(204);
        expect(await blocksOf(w.alice)).toEqual([]);
      });

      it('refuses a request without hours, and hours that are none', async () => {
        const w = await buildClub();
        const path = `${freeTimePath(w.alice)}/changes`;
        const [from, to] = [at(2, '18:00'), at(2, '21:00')];
        for (const body of [
          {},
          { add: [], remove: [] },
          { add: [{ startsAt: from, endsAt: to }] },
          { add: [{ startsAt: to, endsAt: from }], remove: [] },
          { add: [], remove: [{ startsAt: from, endsAt: from }] },
          { add: [{ startsAt: from, endsAt: at(3, '12:00') }], remove: [] },
        ])
          expect((await as('alice').post(path, body)).status).toBe(422);
        expect(await countOf(w.alice.id)).toBe(0);
      });
    });

    it('ends with the show for its admins: neither the list nor a warning tells who is free', async () => {
      const w = await buildClub();
      const other = await makeShow(w.club.id, 'Hidden', at(10, '20:00'), [
        [w.bob, 'member'],
      ]);
      await prisma.rehearsal.create({
        data: {
          spaceId: other.id,
          startsAt: new Date(at(3, '19:00')),
          endsAt: new Date(at(3, '21:00')),
          location: 'Hidden studio',
          fullCast: true,
          songIds: [],
        },
      });
      const range = `from=${at(0, '00:00')}&to=${at(14, '00:00')}`;
      const read = (who: Who) =>
        as(who).get(`/api/spaces/${w.showA.id}/availability?${range}`);
      const plan = async (who: Who, location: string) => {
        const res = await as(who).post(
          `/api/spaces/${w.showA.id}/rehearsals`,
          rehearsalBody({ songIds: [w.song1.id], location }),
        );
        expect(res.status).toBe(201);
        const { warnings } = res.body as RehearsalWriteResultDto;
        return [...new Set(warnings.map((x) => x.type))].sort();
      };
      const beganAgo = (ms: number) =>
        prisma.space.update({
          where: { id: w.showA.id },
          data: { eventAt: new Date(Date.now() - ms) },
        });
      const all = ['after-show', 'double-booked', 'not-free'];

      await beganAgo(DAY - HOUR);
      expect((await read('lead')).status).toBe(200);
      expect(await plan('lead', 'Room 1')).toEqual(all);

      await beganAgo(DAY + HOUR);
      const refused = await read('lead');
      expect(refused.status).toBe(403);
      expect(problem(refused.body).reason).toBe('show/over');
      expect((await read('root')).status).toBe(200);
      // The rehearsal in Room 1 is their own show's, so they may hear of that one.
      await prisma.rehearsal.deleteMany({ where: { spaceId: w.showA.id } });
      expect(await plan('lead', 'Room 2')).toEqual(['after-show']);
      expect(await plan('root', 'Room 3')).toEqual(all);
    });

    it('a plain show member cannot read the show availability view (403)', async () => {
      const w = await buildClub();
      const from = zonedToInstant(
        addDaysYmd(todayYmd(TZ), 0),
        '00:00',
        TZ,
      ).toISOString();
      const to = new Date(Date.parse(from) + 86_400_000).toISOString();
      const res = await as('alice').get(
        `/api/spaces/${w.showA.id}/availability?from=${from}&to=${to}`,
      );
      expect(res.status).toBe(403);
    });
  });

  describe('home', () => {
    it('shows the caller their lineup songs with running numbers, next rehearsals and free-time nudge', async () => {
      const w = await buildClub();
      // Second section: Alice plays keyboard on song3 (encore). Bob is not on it.
      const song3 = await makeSong(w.showA.id, 'Encore Song', [
        { name: 'Keyboard', memberIds: [w.alice.id] },
      ]);
      await setLineup(w.showA.id, [
        { name: 'Main set', songIds: [w.song2.id, w.song1.id] },
        { name: 'Encore', songIds: [song3.id] },
      ]);
      // Other show where Alice is NOT a member: must not appear for her.
      const carolOnly = await makeShow(
        w.club.id,
        `Carol only ${randomUUID().slice(0, 8)}`,
        at(10, '20:00'),
        [[w.carol, 'member']],
      );
      // Show that ended more than 24 h ago: must not appear.
      await makeShow(
        w.club.id,
        `Ended ${randomUUID().slice(0, 8)}`,
        at(-3, '20:00'),
        [[w.alice, 'member']],
      );

      const r1 = await prisma.rehearsal.create({
        data: {
          spaceId: w.showA.id,
          startsAt: new Date(at(3, '19:00')),
          endsAt: new Date(at(3, '21:00')),
          location: 'Hall',
          songIds: asJson([w.song1.id]),
        },
      });
      const r2 = await prisma.rehearsal.create({
        data: {
          spaceId: w.showA.id,
          startsAt: new Date(at(4, '19:00')),
          endsAt: new Date(at(4, '21:00')),
          location: 'Hall',
          songIds: asJson([w.song2.id]),
        },
      });
      const r3 = await prisma.rehearsal.create({
        data: {
          spaceId: w.showA.id,
          startsAt: new Date(at(5, '19:00')),
          endsAt: new Date(at(5, '21:00')),
          location: 'Hall',
          fullCast: true,
          songIds: asJson([]),
        },
      });

      const home = await as('alice').get(`/api/workspaces/${w.club.id}/home`);
      expect(home.status).toBe(200);
      const body = home.body as HomeDto;
      expect(body.hasUpcomingAvailability).toBe(false);
      expect(body.shows).toHaveLength(1);
      const show = body.shows[0];
      expect(show.space.id).toBe(w.showA.id);
      expect(show.space.mySongCount).toBe(2);
      // A song without a length counts as four minutes, so that the sum is a guess until every song has one.
      expect(show.space.lineupEstimated).toBe(true);
      expect(show.songs.map((s) => [s.title, s.myParts])).toEqual([
        ['Tinh Co', ['Vocals']],
        ['Encore Song', ['Keyboard']],
      ]);
      expect(show.nextRehearsals.map((r) => r.id)).toEqual([r1.id, r3.id]);

      const bobHome = (await as('bob').get(`/api/workspaces/${w.club.id}/home`))
        .body as HomeDto;
      expect(bobHome.shows[0].songs.map((s) => [s.title, s.myParts])).toEqual([
        ['Tinh Co', ['Guitar']],
      ]);
      expect(bobHome.shows[0].nextRehearsals.map((r) => r.id)).toEqual([
        r1.id,
        r3.id,
      ]);

      // Carol is called for song2 (r2) and the whole cast (r3), but not for song1 (r1).
      const carolHome = (
        await as('carol').get(`/api/workspaces/${w.club.id}/home`)
      ).body as HomeDto;
      expect(carolHome.shows.map((s) => s.space.id).sort()).toEqual(
        [w.showA.id, carolOnly.id].sort(),
      );
      const carolShowA = carolHome.shows.find((s) => s.space.id === w.showA.id);
      expect(carolShowA?.nextRehearsals.map((r) => r.id)).toEqual([
        r2.id,
        r3.id,
      ]);
      expect(carolShowA?.songs.map((s) => s.title)).toEqual(['Hen Gap']);

      await prisma.spaceSong.updateMany({
        where: { spaceId: w.showA.id },
        data: { durationSec: 200 },
      });
      const { shows } = (
        await as('bob').get(`/api/workspaces/${w.club.id}/home`)
      ).body as HomeDto;
      expect(shows[0].space.lineupEstimated).toBe(false);
    });

    it('hasUpcomingAvailability turns true once the caller has free time in the next 14 days', async () => {
      const w = await buildClub();
      const before = (
        await as('carol').get(`/api/workspaces/${w.club.id}/home`)
      ).body as HomeDto;
      expect(before.hasUpcomingAvailability).toBe(false);
      await changeFreeTime(as('carol'), freeTimePath(w.carol), {
        add: [{ startsAt: at(1, '18:00'), endsAt: at(1, '21:00') }],
      });
      const after = (await as('carol').get(`/api/workspaces/${w.club.id}/home`))
        .body as HomeDto;
      expect(after.hasUpcomingAvailability).toBe(true);
    });

    it('a club member who is not in any show gets empty shows', async () => {
      const w = await buildClub();
      const res = await as('dan').get(`/api/workspaces/${w.club.id}/home`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        shows: [],
        hasUpcomingAvailability: false,
        freeTimeHelp: null,
        backstage: null,
      });
    });
  });

  it('a rehearsal written in an unknown show is 404 for a club admin too', async () => {
    const w = await buildClub();
    const res = await as('root').post(
      `/api/spaces/${randomUUID()}/rehearsals`,
      rehearsalBody({
        songIds: [w.song1.id],
      }),
    );
    expect(res.status).toBe(404);
  });
});
