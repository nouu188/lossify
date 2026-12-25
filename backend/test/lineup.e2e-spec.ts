/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument -- supertest response bodies are untyped JSON */
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, loginAs } from './helpers/http';
import type { PrismaService } from '../src/database/prisma.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { LIMITS } from '../src/contracts/api';
import type { GearDto, LineupSection, SongDto } from '../src/contracts/api';
import type { Member, Space } from '../src/generated/prisma/client';

// Dev-login is rate limited to 10/min per IP: this file logs in four users once (beforeAll) and reuses the cookies.
// Sessions are wiped only once, so every test builds its own show (fresh ids, fresh lineup).
describe('lineup (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let club: { id: string };
  let manager: Member;
  let member: Member;
  let outsider: Member;
  let mgr: string;
  let mem: string;
  let out: string;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    // Listening lets concurrent supertest requests share one server (otherwise each request closes it).
    await app.listen(0);
    await resetDb(prisma);
    club = await createClub(prisma);
    manager = (await addPerson(prisma, club.id, { email: 'mgr@lossify.local' }))
      .member;
    member = (
      await addPerson(prisma, club.id, {
        email: 'member@lossify.local',
        name: 'Member',
      })
    ).member;
    outsider = (
      await addPerson(prisma, club.id, { email: 'outsider@lossify.local' })
    ).member;
    mgr = await loginAs(app, 'mgr@lossify.local');
    mem = await loginAs(app, 'member@lossify.local');
    out = await loginAs(app, 'outsider@lossify.local');
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  /** A show with the manager as show admin and the member as a plain show member. */
  const newShow = (): Promise<Space> =>
    createShow(prisma, club.id, {
      admins: [manager.id],
      members: [member.id],
    });

  const firstSection = async (spaceId: string): Promise<string> =>
    (await lineupOf(spaceId))[0].id;

  const lineupOf = async (spaceId: string): Promise<LineupSection[]> => {
    const space = await prisma.space.findUniqueOrThrow({
      where: { id: spaceId },
    });
    return space.lineup as unknown as LineupSection[];
  };

  const propose = (
    cookie: string,
    spaceId: string,
    title: string,
    artist = 'Artist',
  ) =>
    http(app, cookie).post(`/api/spaces/${spaceId}/songs`, { title, artist });

  /** Full PUT body with every optional field explicit (the schema requires the nullable links). */
  const songBody = (
    version: number,
    overrides: Record<string, unknown> = {},
  ) => ({
    version,
    title: 'Edited',
    artist: 'Artist',
    recordingUrl: null,
    durationSec: null,
    recordingTone: null,
    chartUrl: null,
    tone: null,
    toneChange: null,
    notes: '',
    parts: [],
    ...overrides,
  });

  it('a member proposes a song: 201, no parts, proposer named', async () => {
    const show = await newShow();
    const res = await propose(mem, show.id, 'Tình Cờ', 'Hà Thu');
    expect(res.status).toBe(201);
    expect(res.body.song).toMatchObject({
      title: 'Tình Cờ',
      artist: 'Hà Thu',
      parts: [],
      spaceId: show.id,
      version: 1,
      proposedBy: { memberId: member.id, name: 'Member' },
    });
    expect(res.body.lineup).toBeUndefined();
  });

  it('the same song with other accents and case is 409 song/duplicate with the existing song', async () => {
    const show = await newShow();
    const first = await propose(mem, show.id, 'Tình Cờ', 'Hà Thu');
    expect(first.status).toBe(201);
    const dup = await propose(mgr, show.id, 'TINH  CO', 'ha thu');
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('song/duplicate');
    expect(dup.body.existing).toEqual({
      id: first.body.song.id,
      title: 'Tình Cờ',
      artist: 'Hà Thu',
      proposedByName: 'Member',
      finalized: false,
    });
    expect(dup.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('five parallel identical proposals: exactly one 201, the rest 409', async () => {
    const show = await newShow();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        propose(mem, show.id, 'Same Song', 'Same Band'),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    for (const r of results.filter((x) => x.status === 409)) {
      expect(r.body.code).toBe('song/duplicate');
    }
    const count = await prisma.spaceSong.count({ where: { spaceId: show.id } });
    expect(count).toBe(1);
  });

  it('a plain show member cannot finalize: 403', async () => {
    const show = await newShow();
    const song = (await propose(mem, show.id, 'Mine')).body.song;
    const sectionId = await firstSection(show.id);
    const res = await http(app, mem).post(
      `/api/spaces/${show.id}/songs/${song.id}/finalize`,
      { sectionId },
    );
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('forbidden');
  });

  it('a club member who is not in the show gets 404 on its songs', async () => {
    const show = await newShow();
    const res = await http(app, out).get(`/api/spaces/${show.id}/songs`);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('not-found');
  });

  it('a show member lists the songs newest first', async () => {
    const show = await newShow();
    await propose(mem, show.id, 'First one');
    await propose(mem, show.id, 'Second one');
    const res = await http(app, mem).get(`/api/spaces/${show.id}/songs`);
    expect(res.status).toBe(200);
    expect((res.body as { title: string }[]).map((s) => s.title)).toEqual([
      'Second one',
      'First one',
    ]);
  });

  it('finalizing into a missing section is 404 section/not-found', async () => {
    const show = await newShow();
    const song = (await propose(mem, show.id, 'Orphan')).body.song;
    const res = await http(app, mgr).post(
      `/api/spaces/${show.id}/songs/${song.id}/finalize`,
      { sectionId: randomUUID() },
    );
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('section/not-found');
  });

  it('finalizing twice is 409 song/already-finalized', async () => {
    const show = await newShow();
    const song = (await propose(mem, show.id, 'Once')).body.song;
    const sectionId = await firstSection(show.id);
    const url = `/api/spaces/${show.id}/songs/${song.id}/finalize`;
    const first = await http(app, mgr).post(url, { sectionId });
    expect(first.status).toBe(200);
    expect(first.body.lineup[0].songIds).toEqual([song.id]);
    const second = await http(app, mgr).post(url, { sectionId });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('song/already-finalized');
  });

  it('finalize with an index places the song at that position', async () => {
    const show = await newShow();
    const sectionId = await firstSection(show.id);
    const a = (await propose(mem, show.id, 'A')).body.song;
    const b = (await propose(mem, show.id, 'B')).body.song;
    await http(app, mgr).post(`/api/spaces/${show.id}/songs/${a.id}/finalize`, {
      sectionId,
    });
    const res = await http(app, mgr).post(
      `/api/spaces/${show.id}/songs/${b.id}/finalize`,
      {
        sectionId,
        index: 0,
      },
    );
    expect(res.body.lineup[0].songIds).toEqual([b.id, a.id]);
  });

  it('a manager creating a song with sectionId appends it to that section; a member cannot', async () => {
    const show = await newShow();
    const sectionId = await firstSection(show.id);
    const denied = await http(app, mem).post(`/api/spaces/${show.id}/songs`, {
      title: 'Denied',
      sectionId,
    });
    expect(denied.status).toBe(403);

    const a = await http(app, mgr).post(`/api/spaces/${show.id}/songs`, {
      title: 'Opener',
      artist: 'X',
      sectionId,
    });
    expect(a.status).toBe(201);
    expect(a.body.lineup[0].songIds).toEqual([a.body.song.id]);
    const b = await http(app, mgr).post(`/api/spaces/${show.id}/songs`, {
      title: 'Closer',
      artist: 'X',
      sectionId,
    });
    expect(b.body.lineup[0].songIds).toEqual([a.body.song.id, b.body.song.id]);
  });

  it('10 parallel moves on different songs keep every finalized id exactly once', async () => {
    const show = await newShow();
    const main = await firstSection(show.id);
    const mixing = await http(app, mgr).post(
      `/api/spaces/${show.id}/sections`,
      {
        name: 'Mixing',
      },
    );
    const mixingId = mixing.body.lineup[1].id as string;

    const ids: string[] = [];
    for (let i = 0; i < 10; i++) {
      const song = (await propose(mem, show.id, `Song ${i}`)).body.song;
      ids.push(song.id);
      await http(app, mgr).post(
        `/api/spaces/${show.id}/songs/${song.id}/finalize`,
        {
          sectionId: main,
        },
      );
    }

    const moves = await Promise.all(
      ids.map((songId, i) =>
        http(app, mgr).post(`/api/spaces/${show.id}/lineup/move`, {
          songId,
          sectionId: mixingId,
          index: 9 - i,
        }),
      ),
    );
    expect(moves.map((m) => m.status)).toEqual(Array(10).fill(200));

    const lineup = await lineupOf(show.id);
    const all = lineup.flatMap((s) => s.songIds);
    expect(all.sort()).toEqual([...ids].sort());
    expect(lineup.find((s) => s.id === main)?.songIds).toEqual([]);
    expect(lineup.find((s) => s.id === mixingId)?.songIds).toHaveLength(10);
  });

  it('moving a song that is not in the lineup is 409 song/not-finalized', async () => {
    const show = await newShow();
    const song = (await propose(mem, show.id, 'Idea only')).body.song;
    const sectionId = await firstSection(show.id);
    const res = await http(app, mgr).post(
      `/api/spaces/${show.id}/lineup/move`,
      {
        songId: song.id,
        sectionId,
        index: 0,
      },
    );
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('song/not-finalized');
  });

  it('moving within a section reorders the lineup', async () => {
    const show = await newShow();
    const sectionId = await firstSection(show.id);
    const ids: string[] = [];
    for (const title of ['A', 'B', 'C']) {
      const song = (await propose(mem, show.id, title)).body.song;
      ids.push(song.id);
      await http(app, mgr).post(
        `/api/spaces/${show.id}/songs/${song.id}/finalize`,
        { sectionId },
      );
    }
    const res = await http(app, mgr).post(
      `/api/spaces/${show.id}/lineup/move`,
      {
        songId: ids[2],
        sectionId,
        index: 0,
      },
    );
    expect(res.body.lineup[0].songIds).toEqual([ids[2], ids[0], ids[1]]);
  });

  it('a section name used already (other case) is 409 section/duplicate-name, on create and rename', async () => {
    const show = await newShow();
    const sectionId = await firstSection(show.id); // "Main set"
    const created = await http(app, mgr).post(
      `/api/spaces/${show.id}/sections`,
      {
        name: 'Mixing',
      },
    );
    expect(created.status).toBe(201);
    const dupCreate = await http(app, mgr).post(
      `/api/spaces/${show.id}/sections`,
      {
        name: 'MIXING',
      },
    );
    expect(dupCreate.status).toBe(409);
    expect(dupCreate.body.code).toBe('section/duplicate-name');
    const dupRename = await http(app, mgr).patch(
      `/api/spaces/${show.id}/sections/${sectionId}`,
      {
        name: 'mixing',
      },
    );
    expect(dupRename.status).toBe(409);
    expect(dupRename.body.code).toBe('section/duplicate-name');
  });

  it('deleting a non-empty section is 409 section/not-empty; an empty one is 200', async () => {
    const show = await newShow();
    const main = await firstSection(show.id);
    const song = (await propose(mem, show.id, 'Blocker')).body.song;
    await http(app, mgr).post(
      `/api/spaces/${show.id}/songs/${song.id}/finalize`,
      { sectionId: main },
    );
    const blocked = await http(app, mgr).delete(
      `/api/spaces/${show.id}/sections/${main}`,
    );
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('section/not-empty');

    const empty = (
      await http(app, mgr).post(`/api/spaces/${show.id}/sections`, {
        name: 'Encore',
      })
    ).body.lineup[1].id as string;
    const removed = await http(app, mgr).delete(
      `/api/spaces/${show.id}/sections/${empty}`,
    );
    expect(removed.status).toBe(200);
    expect((removed.body.lineup as LineupSection[]).map((s) => s.id)).toEqual([
      main,
    ]);
  });

  it('moving a section changes the section order', async () => {
    const show = await newShow();
    const main = await firstSection(show.id);
    const mixing = (
      await http(app, mgr).post(`/api/spaces/${show.id}/sections`, {
        name: 'Mixing',
      })
    ).body.lineup[1].id as string;
    const res = await http(app, mgr).post(
      `/api/spaces/${show.id}/sections/${mixing}/move`,
      {
        index: 0,
      },
    );
    expect(res.status).toBe(200);
    expect((res.body.lineup as LineupSection[]).map((s) => s.id)).toEqual([
      mixing,
      main,
    ]);
  });

  it('a stale version on song update is 409 conflict/stale-version with the current song', async () => {
    const show = await newShow();
    const song = (await propose(mem, show.id, 'Versioned')).body.song;
    const url = `/api/spaces/${show.id}/songs/${song.id}`;
    const first = await http(app, mgr).put(url, songBody(1));
    expect(first.status).toBe(200);
    expect(first.body.version).toBe(2);
    expect(first.body.title).toBe('Edited');
    const stale = await http(app, mgr).put(url, songBody(1));
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('conflict/stale-version');
    expect(stale.body.current.version).toBe(2);
  });

  it('a form that is open while somebody on the song leaves the show is stale, not wrong', async () => {
    const show = await newShow();
    await prisma.spaceMember.create({
      data: { spaceId: show.id, memberId: outsider.id },
    });
    const song = (await propose(mem, show.id, 'Duet')).body.song;
    const url = `/api/spaces/${show.id}/songs/${song.id}`;
    const parts = [{ name: 'Vocals', memberIds: [member.id, outsider.id] }];
    const cast = await http(app, mgr).put(url, songBody(1, { parts }));
    expect(cast.body.version).toBe(2);
    await http(app, out).delete(
      `/api/spaces/${show.id}/members/${outsider.id}`,
    );

    // The show admin, and the person who suggested it and touches nobody's part.
    for (const cookie of [mgr, mem]) {
      const stale = await http(app, cookie).put(
        url,
        songBody(2, { parts: cast.body.parts }),
      );
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({
        code: 'conflict/stale-version',
        current: { version: 3, parts: [{ memberIds: [member.id] }] },
      });
    }
  });

  describe('tempo', () => {
    const add = async (more: object = {}) => {
      const show = await newShow();
      const songs = `/api/spaces/${show.id}/songs`;
      const created = await http(app, mem).post(songs, {
        title: 'Waltz',
        artist: 'Artist',
        ...more,
      });
      return { songs, created, url: `${songs}/${created.body.song?.id}` };
    };

    it('comes with a new song, or stays empty', async () => {
      const { songs, created } = await add({ tempo: 92, meter: '6/8' });
      expect(created.status).toBe(201);
      expect(created.body.song).toMatchObject({ tempo: 92, meter: '6/8' });
      const listed = await http(app, mem).get(songs);
      expect(listed.body[0]).toMatchObject({ tempo: 92, meter: '6/8' });

      const { created: without } = await add();
      expect(without.body.song).toMatchObject({ tempo: null, meter: null });
    });

    it('changes with an edit, stays when a page does not know it, and goes with null', async () => {
      const { url } = await add({ tempo: 92, meter: '6/8' });
      const changed = await http(app, mgr).put(url, songBody(1, { tempo: 96 }));
      expect(changed.body).toMatchObject({ tempo: 96, meter: '6/8' });

      // songBody() has neither, like a page that was open before songs had a tempo.
      const kept = await http(app, mgr).put(url, songBody(2, { tone: 'Am' }));
      expect(kept.status).toBe(200);
      expect(kept.body).toMatchObject({ tone: 'Am', tempo: 96, meter: '6/8' });

      const cleared = await http(app, mgr).put(
        url,
        songBody(3, { tempo: null, meter: null }),
      );
      expect(cleared.body).toMatchObject({ tempo: null, meter: null });
    });

    it('is 30 to 260 whole beats per minute, in a time signature we can count', async () => {
      const { url } = await add();
      for (const tempo of [LIMITS.tempoMin, LIMITS.tempoMax]) {
        const { created } = await add({ tempo });
        expect(created.status).toBe(201);
      }
      const wrong = [
        ['tempo', LIMITS.tempoMin - 1],
        ['tempo', LIMITS.tempoMax + 1],
        ['tempo', 92.5],
        ['tempo', '92'],
        ['meter', '7/16'],
      ] as const;
      for (const [field, value] of wrong) {
        const { created } = await add({ [field]: value });
        const edited = await http(app, mgr).put(
          url,
          songBody(1, { [field]: value }),
        );
        for (const res of [created, edited]) {
          expect(res.status).toBe(422);
          expect(res.body.errors[0].path).toBe(`body.${field}`);
        }
      }
      const untouched = await prisma.spaceSong.findFirstOrThrow({
        where: { id: url.split('/').at(-1) },
      });
      expect(untouched).toMatchObject({ version: 1, tempo: null, meter: null });
    });
  });

  it('a part with a person who is not in the show is 422 at body.parts.0.memberIds.0', async () => {
    const show = await newShow();
    const song = (await propose(mem, show.id, 'Casting')).body.song;
    const res = await http(app, mgr).put(
      `/api/spaces/${show.id}/songs/${song.id}`,
      songBody(1, { parts: [{ name: 'Guitar', memberIds: [outsider.id] }] }),
    );
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('member/not-in-space');
    expect(res.body.errors[0]).toEqual({
      path: 'body.parts.0.memberIds.0',
      message: "This person isn't in the show",
      reason: 'person/not-in-show',
    });
  });

  it('new parts without an id get one; the parts keep their people', async () => {
    const show = await newShow();
    const song = (await propose(mem, show.id, 'Parts')).body.song;
    const res = await http(app, mgr).put(
      `/api/spaces/${show.id}/songs/${song.id}`,
      songBody(1, { parts: [{ name: 'Guitar 1', memberIds: [member.id] }] }),
    );
    expect(res.status).toBe(200);
    expect(res.body.parts).toHaveLength(1);
    expect(res.body.parts[0].id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(res.body.parts[0]).toMatchObject({
      name: 'Guitar 1',
      memberIds: [member.id],
    });
  });

  it('a song that is still in a rehearsal is removed from it on delete', async () => {
    const show = await newShow();
    const main = await firstSection(show.id);
    const a = (await propose(mem, show.id, 'Leaves')).body.song;
    const b = (await propose(mem, show.id, 'Stays')).body.song;
    await http(app, mgr).post(`/api/spaces/${show.id}/songs/${a.id}/finalize`, {
      sectionId: main,
    });
    await http(app, mgr).post(`/api/spaces/${show.id}/songs/${b.id}/finalize`, {
      sectionId: main,
    });
    const rehearsal = await prisma.rehearsal.create({
      data: {
        spaceId: show.id,
        startsAt: new Date(Date.now() + 86_400_000),
        endsAt: new Date(Date.now() + 90_000_000),
        location: 'Room 1',
        songIds: [a.id, b.id],
      },
    });

    const res = await http(app, mgr).delete(
      `/api/spaces/${show.id}/songs/${a.id}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.lineup[0].songIds).toEqual([b.id]);
    const after = await prisma.rehearsal.findUniqueOrThrow({
      where: { id: rehearsal.id },
    });
    expect(after.songIds).toEqual([b.id]);
  });

  it('a proposer may delete their own idea but not a finalized song (403)', async () => {
    const show = await newShow();
    const main = await firstSection(show.id);
    const finalized = (await propose(mem, show.id, 'Locked')).body.song;
    await http(app, mgr).post(
      `/api/spaces/${show.id}/songs/${finalized.id}/finalize`,
      {
        sectionId: main,
      },
    );
    const denied = await http(app, mem).delete(
      `/api/spaces/${show.id}/songs/${finalized.id}`,
    );
    expect(denied.status).toBe(403);

    const idea = (await propose(mem, show.id, 'Mine to drop')).body.song;
    const ok = await http(app, mem).delete(
      `/api/spaces/${show.id}/songs/${idea.id}`,
    );
    expect(ok.status).toBe(200);
    expect(ok.body.lineup[0].songIds).toEqual([finalized.id]);
  });

  describe('a deleted song', () => {
    /** An idea of the member with everything on it: the manager and the outsider play, two people have a word on it. */
    async function deletedIdea(by = mem) {
      const show = await newShow();
      await prisma.spaceMember.create({
        data: { spaceId: show.id, memberId: outsider.id },
      });
      const songs = `/api/spaces/${show.id}/songs`;
      const idea = (
        await http(app, mem).post(songs, {
          title: 'Tình Cờ',
          tempo: 58,
          meter: '12/8',
          recordingUrl: 'https://youtu.be/dQw4w9WgXcQ',
        })
      ).body.song as SongDto;
      const url = `${songs}/${idea.id}`;
      await http(app, mgr).put(
        url,
        songBody(1, {
          title: 'Tình Cờ',
          recordingUrl: idea.recordingUrl,
          cover: { ink: 'plum', motif: 'lotus' },
          parts: [
            { name: 'Vocals', memberIds: [outsider.id, manager.id] },
            { name: 'Bass', memberIds: [] },
          ],
        }),
      );
      await http(app, mem).put(`${url}/cues`, {
        cues: [{ label: 'Chorus', atSec: 42, memberIds: [outsider.id] }],
      });
      await http(app, out).patch(`${url}/me`, { readiness: 'ready' });
      await http(app, mgr).patch(`${url}/me`, { liked: true, tone: 'Em' });
      const [before] = (await http(app, mem).get(songs)).body as SongDto[];
      const { status, body } = await http(app, by).delete(url);
      expect(status).toBe(200);
      const back = (cookie = by, undoId: string = body.undoId) =>
        http(app, cookie).post(`${url}/restore`, { undoId });
      return { show, songs, url, before, back };
    }

    it('comes back as it was, for whoever deleted it: the person who suggested it', async () => {
      const { songs, url, before, back } = await deletedIdea();
      expect(before).toMatchObject({
        proposedBy: { memberId: member.id },
        tempo: 58,
        meter: '12/8',
        cover: { ink: 'plum', motif: 'lotus' },
        cues: [{ label: 'Chorus', memberIds: [outsider.id] }],
        parts: [{ memberIds: [outsider.id, manager.id] }, { memberIds: [] }],
      });
      expect(before.takes).toHaveLength(2);
      const publish = jest.spyOn(hub, 'publish');
      const restored = await back();
      expect(restored.status).toBe(200);
      const { takes, ...song } = restored.body as SongDto;
      const { takes: takesBefore, version, ...songBefore } = before;
      expect(song).toEqual({ ...songBefore, version: version + 1 });
      expect(takes).toHaveLength(2);
      expect(takes).toEqual(expect.arrayContaining(takesBefore));
      expect((await http(app, mgr).get(songs)).body).toEqual([restored.body]);
      expect(publish.mock.calls.map(([e]) => [e.entity, e.action])).toEqual([
        ['songs', 'created'],
      ]);
      // A form that was open all the time.
      const stale = await http(app, mgr).put(url, songBody(version));
      expect(stale.status).toBe(409);
      // Used up.
      expect((await back()).status).toBe(404);
    });

    it('still belongs to whoever suggested it when a show admin deleted it', async () => {
      const { url, back } = await deletedIdea(mgr);
      const restored = await back();
      expect(restored.body.proposedBy).toMatchObject({ memberId: member.id });
      expect((await http(app, mem).delete(url)).status).toBe(200);
    });

    it('comes back without people who have left the show since, and not for them', async () => {
      const { show, back } = await deletedIdea(mgr);
      const leave = (cookie: string, id: string) =>
        http(app, cookie).delete(`/api/spaces/${show.id}/members/${id}`);
      await leave(out, outsider.id);
      expect((await back(out)).status).toBe(404);
      const restored = await back();
      expect(restored.body.parts).toMatchObject([
        { name: 'Vocals', memberIds: [manager.id] },
        { name: 'Bass', memberIds: [] },
      ]);
      expect(restored.body.cues).toMatchObject([{ memberIds: [] }]);
      expect(restored.body.takes).toEqual([
        { memberId: manager.id, liked: true, readiness: null, tone: 'Em' },
      ]);
    });

    it('comes back without whoever left and was added again: on every other song they are gone too', async () => {
      const { show, back } = await deletedIdea(mgr);
      const members = `/api/spaces/${show.id}/members`;
      await http(app, out).delete(`${members}/${outsider.id}`);
      const again = { memberIds: [outsider.id] };
      expect((await http(app, mgr).post(members, again)).status).toBe(201);
      const { parts, takes } = (await back()).body as SongDto;
      expect(parts[0].memberIds).toEqual([manager.id]);
      expect(takes.map((take) => take.memberId)).toEqual([manager.id]);
    });

    it('comes back with somebody whose removal was undone meanwhile', async () => {
      const { show, before, back } = await deletedIdea(mgr);
      const person = `/api/spaces/${show.id}/members/${outsider.id}`;
      const { undoId } = (await http(app, mgr).delete(person)).body;
      await http(app, mgr).post(`${person}/restore`, { undoId });
      const { parts, takes } = (await back()).body as SongDto;
      expect(parts).toEqual(before.parts);
      expect(takes).toHaveLength(2);
    });

    it('comes back as an idea when it was in the lineup', async () => {
      const show = await newShow();
      const { song, lineup } = (
        await http(app, mgr).post(`/api/spaces/${show.id}/songs`, {
          title: 'Finale',
          sectionId: await firstSection(show.id),
        })
      ).body;
      expect(lineup[0].songIds).toEqual([song.id]);
      const url = `/api/spaces/${show.id}/songs/${song.id}`;
      const { undoId } = (await http(app, mgr).delete(url)).body;
      const restored = await http(app, mgr).post(`${url}/restore`, { undoId });
      expect(restored.status).toBe(200);
      expect((await lineupOf(show.id))[0].songIds).toEqual([]);
    });

    it('does not come back over the same song, or with an id for something else', async () => {
      const { show, songs, back } = await deletedIdea();
      const other = (await propose(mem, show.id, 'Other')).body.song;
      const { undoId } = (await http(app, mem).delete(`${songs}/${other.id}`))
        .body;
      for (const id of [undoId, randomUUID()]) {
        const refused = await back(mem, id);
        expect(refused.status).toBe(404);
        expect(refused.body.reason).toBe('too-late-to-undo');
      }

      const again = await propose(mgr, show.id, 'TINH CO');
      expect(again.status).toBe(201);
      const refused = await back();
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({
        code: 'song/duplicate',
        existing: { id: again.body.song.id },
      });
    });
  });

  describe('a part taken out of several songs', () => {
    /** Two songs with drums, written differently and once twice, and one without. The member and the outsider play. */
    async function drumsInTwoSongs() {
      const show = await newShow();
      await prisma.spaceMember.create({
        data: { spaceId: show.id, memberId: outsider.id },
      });
      const base = `/api/spaces/${show.id}`;
      const sectionId = await firstSection(show.id);
      const add = async (title: string, parts: object[]) => {
        const { song } = (
          await http(app, mgr).post(`${base}/songs`, { title, sectionId })
        ).body;
        const url = `${base}/songs/${song.id}`;
        await http(app, mgr).put(url, songBody(1, { title, parts }));
      };
      await add('One', [
        { name: 'Vocals', memberIds: [manager.id] },
        { name: 'Drums', memberIds: [outsider.id, member.id] },
        { name: 'Bass', memberIds: [] },
        { name: 'drums', memberIds: [member.id] },
      ]);
      await add('Two', [{ name: 'DRUMS', memberIds: [] }]);
      await add('Three', [{ name: 'Vocals', memberIds: [member.id] }]);
      /** By title. */
      const songs = async (): Promise<Record<string, SongDto>> => {
        const { body } = await http(app, mgr).get(`${base}/songs`);
        return Object.fromEntries((body as SongDto[]).map((s) => [s.title, s]));
      };
      const before = await songs();
      /** As the page showed them. */
      const drums = Object.values(before).flatMap((song) =>
        song.parts
          .filter((part) => /drums/i.test(part.name))
          .map(({ id, memberIds }) => ({
            songId: song.id,
            partId: id,
            memberIds,
          })),
      );
      const remove = (cookie = mgr, parts = drums) =>
        http(app, cookie).post(`${base}/parts/remove`, { parts });
      const back = (undoId: string, cookie = mgr) =>
        http(app, cookie).post(`${base}/parts/restore`, { undoId });
      return { show, base, songs, before, drums, remove, back };
    }
    const names = (song: SongDto) => song.parts.map((part) => part.name);

    it('goes from all of them, and comes back with everything where it was', async () => {
      const { base, songs, before, remove, back } = await drumsInTwoSongs();
      const mine = `${base}/songs/${before.One.id}/me`;
      const take = { readiness: 'ready', tone: 'Em' };
      expect((await http(app, mem).patch(mine, take)).status).toBe(200);
      const answered = await songs();

      const publish = jest.spyOn(hub, 'publish');
      const removed = await remove();
      expect(removed.status).toBe(200);
      const after = await songs();
      expect(names(after.One)).toEqual(['Vocals', 'Bass']);
      expect(names(after.Two)).toEqual([]);
      expect(after.Three).toEqual(before.Three);
      expect(after.One.version).toBe(before.One.version + 1);
      expect(removed.body.songs).toHaveLength(2);
      expect(removed.body.songs).toEqual(
        expect.arrayContaining([after.One, after.Two]),
      );
      // What somebody said about a song stays beside it while they are on none of its parts.
      expect(after.One.takes).toEqual(answered.One.takes);
      // One message for all songs: every page loads its list once.
      expect(
        publish.mock.calls.map(([e]) => [e.entity, e.action, e.ids?.length]),
      ).toEqual([['songs', 'updated', 2]]);

      const restored = await back(removed.body.undoId);
      expect(restored.status).toBe(200);
      const again = await songs();
      for (const title of ['One', 'Two']) {
        expect(again[title].parts).toEqual(before[title].parts);
        expect(again[title].takes).toEqual(answered[title].takes);
        // A form that was open all the time is out of date.
        expect(again[title].version).toBe(before[title].version + 2);
      }
      expect(again.One.takes).toEqual([
        { memberId: member.id, liked: false, ...take },
      ]);
      // Used up.
      expect((await back(removed.body.undoId)).status).toBe(404);
    });

    it('brings back what somebody was down to bring', async () => {
      const { show, base, remove, back } = await drumsInTwoSongs();
      const gear = `${base}/gear`;
      const drums = async () => {
        const { things } = (await http(app, mgr).get(gear)).body as GearDto;
        return things.find((thing) => thing.name === 'Drums');
      };
      const eventAt = show.eventAt.toISOString();
      const chosen = await http(app, mgr).put(`${gear}/people`, {
        choices: [
          {
            thing: 'Drums',
            memberIds: [member.id],
            seen: { memberIds: [], atVenue: false, venue: '', eventAt },
          },
        ],
      });
      await http(app, mem).put(`${gear}/me`, {
        thing: 'Drums',
        answer: 'yes',
        eventAt,
      });
      expect(chosen.status).toBe(200);
      const before = await drums();
      expect(before?.bringers).toMatchObject([
        { memberId: member.id, answer: 'yes' },
      ]);
      const { undoId } = (await remove()).body;
      // No song needs it any more, and somebody is still down for it.
      expect(await drums()).toEqual({ ...before, setlist: null });
      await back(undoId);
      expect(await drums()).toEqual(before);
    });

    it('goes from none of them when one is not as the page showed it', async () => {
      const { base, songs, before, drums, remove } = await drumsInTwoSongs();
      const { Two: two } = before;
      const url = `${base}/songs/${two.id}`;
      const parts = [{ ...two.parts[0], memberIds: [member.id] }];
      await http(app, mgr).put(url, songBody(two.version, { parts }));
      const now = await songs();
      const refused = await remove();
      expect(refused.status).toBe(409);
      expect(refused.body.reason).toBe('changed-meanwhile');
      expect(await songs()).toEqual(now);

      // The song is gone, or the part is.
      await http(app, mgr).delete(url);
      expect((await remove()).status).toBe(409);
      const unknown = { ...drums[0], partId: randomUUID() };
      expect((await remove(mgr, [unknown])).status).toBe(409);
      expect((await songs()).One).toEqual(before.One);
      expect((await remove(mgr, [])).status).toBe(422);
    });

    it('is for whoever plans the show, and its undo only for the one who removed it', async () => {
      const { show, songs, before, remove, back } = await drumsInTwoSongs();
      expect((await remove(mem)).status).toBe(403);
      expect(await songs()).toEqual(before);
      const { undoId } = (await remove()).body;
      await prisma.spaceMember.update({
        where: {
          spaceId_memberId: { spaceId: show.id, memberId: member.id },
        },
        data: { role: 'admin' },
      });
      expect((await back(undoId, mem)).status).toBe(404);
      expect((await back(undoId)).status).toBe(200);
    });

    it('comes back without people who have left, joins a part that was added again, and leaves out a song that is gone', async () => {
      const { base, songs, before, remove, back } = await drumsInTwoSongs();
      const { undoId } = (await remove()).body;
      const url = `${base}/songs/${before.One.id}`;
      await http(app, mgr).put(
        url,
        songBody(before.One.version + 1, {
          title: 'One',
          parts: [
            { name: 'Vocals', memberIds: [] },
            { name: 'Drums', memberIds: [manager.id] },
          ],
        }),
      );
      await http(app, out).delete(`${base}/members/${outsider.id}`);
      await http(app, mgr).delete(`${base}/songs/${before.Two.id}`);
      const restored = await back(undoId);
      expect(restored.status).toBe(200);
      expect(restored.body).toHaveLength(1);
      expect((await songs()).One.parts).toMatchObject([
        { name: 'Vocals', memberIds: [] },
        { name: 'Drums', memberIds: [manager.id, member.id] },
      ]);
    });

    it('comes back as one when somebody saved the same part in between', async () => {
      const { base, songs, before, drums, remove, back } =
        await drumsInTwoSongs();
      const { undoId } = (await remove()).body;
      // Another page was saving a person there, and its second try brought the part back as it knew it.
      const [mine, twin] = before.One.parts.filter((part) =>
        drums.some((d) => d.partId === part.id),
      );
      const theirs = { ...mine, memberIds: [member.id, manager.id] };
      const now = (await songs()).One;
      const saved = await http(app, mgr).put(
        `${base}/songs/${now.id}`,
        songBody(now.version, { title: 'One', parts: [...now.parts, theirs] }),
      );
      expect(saved.status).toBe(200);
      expect((await back(undoId)).status).toBe(200);
      const { One: one, Two: two } = await songs();
      expect(one.parts).toEqual([
        ...now.parts,
        { ...mine, memberIds: [member.id, manager.id, outsider.id] },
        twin,
      ]);
      expect(two.parts).toEqual(before.Two.parts);
    });

    it('answers the same once more when the answer got lost on its way', async () => {
      const { show, base, songs, before, drums, remove, back } =
        await drumsInTwoSongs();
      await prisma.spaceMember.update({
        where: {
          spaceId_memberId: { spaceId: show.id, memberId: member.id },
        },
        data: { role: 'admin' },
      });
      const first = await remove();
      const after = await songs();
      const publish = jest.spyOn(hub, 'publish');
      publish.mockClear();
      const again = await remove();
      expect(again.status).toBe(200);
      expect(again.body).toEqual(first.body);
      expect(await songs()).toEqual(after);
      expect(publish).not.toHaveBeenCalled();
      // Only for whoever removed them, and only for the same parts with the same people.
      expect((await remove(mem)).status).toBe(409);
      expect((await remove(mgr, drums.slice(1))).status).toBe(409);
      const others = drums.map((part) => ({ ...part, memberIds: [] }));
      expect((await remove(mgr, others)).status).toBe(409);

      expect((await back(again.body.undoId)).status).toBe(200);
      expect((await songs()).One.parts).toEqual(before.One.parts);
      // Used up. Removing them now is a new removal.
      const next = await remove();
      expect(next.status).toBe(200);
      expect(next.body.undoId).not.toBe(first.body.undoId);

      // One of them stands there again with somebody: that is news for whoever asks.
      const { One: one } = await songs();
      const theirs = { ...before.One.parts[1], memberIds: [manager.id] };
      await http(app, mgr).put(
        `${base}/songs/${one.id}`,
        songBody(one.version, { title: 'One', parts: [theirs] }),
      );
      expect((await remove()).status).toBe(409);
    });

    it('waits with the undo until a full song has room again', async () => {
      const { base, songs, before, remove, back } = await drumsInTwoSongs();
      const { undoId } = (await remove()).body;
      const url = `${base}/songs/${before.Two.id}`;
      const write = async (count: number) =>
        http(app, mgr).put(
          url,
          songBody((await songs()).Two.version, {
            title: 'Two',
            parts: Array.from({ length: count }, (_, i) => ({
              name: `Part ${i}`,
              memberIds: [],
            })),
          }),
        );
      await write(LIMITS.partsPerSong);
      const now = await songs();
      const refused = await back(undoId);
      expect(refused.status).toBe(409);
      expect(refused.body.reason).toBe('part/max');
      expect(await songs()).toEqual(now);
      await write(1);
      expect((await back(undoId)).status).toBe(200);
      expect(names((await songs()).Two)).toEqual(['DRUMS', 'Part 0']);
    });
  });

  it('unfinalize returns the song to Ideas; a second unfinalize is 409 song/not-finalized', async () => {
    const show = await newShow();
    const main = await firstSection(show.id);
    const song = (await propose(mem, show.id, 'Back to ideas')).body.song;
    const url = `/api/spaces/${show.id}/songs/${song.id}/unfinalize`;
    await http(app, mgr).post(
      `/api/spaces/${show.id}/songs/${song.id}/finalize`,
      { sectionId: main },
    );
    const out1 = await http(app, mgr).post(url);
    expect(out1.status).toBe(200);
    expect(out1.body.lineup[0].songIds).toEqual([]);
    expect(out1.body.removedFromRehearsals).toBe(0);
    const out2 = await http(app, mgr).post(url);
    expect(out2.status).toBe(409);
    expect(out2.body.code).toBe('song/not-finalized');
  });

  it('publishes a lineup change after the commit', async () => {
    const show = await newShow();
    const main = await firstSection(show.id);
    const song = (await propose(mem, show.id, 'Announced')).body.song;
    const spy = jest.spyOn(hub, 'publish');
    const res = await http(app, mgr).post(
      `/api/spaces/${show.id}/songs/${song.id}/finalize`,
      {
        sectionId: main,
      },
    );
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        entity: 'lineup',
        action: 'changed',
        spaceId: show.id,
        workspaceId: club.id,
      }),
    );
  });

  describe('limits', () => {
    it('a full show takes no new song, but its songs can still be edited and used', async () => {
      const show = await newShow();
      await prisma.spaceSong.createMany({
        data: Array.from({ length: LIMITS.songsPerShow - 1 }, (_, i) => ({
          spaceId: show.id,
          title: `Filler ${i}`,
          dedupeKey: `filler ${i}|`,
          parts: [],
        })),
      });
      const last = await propose(mem, show.id, 'The last one');
      expect(last.status).toBe(201);
      const over = await propose(mem, show.id, 'One too many');
      expect(over.status).toBe(409);
      expect(over.body).toMatchObject({
        code: 'limit/reached',
        detail: `A show can have up to ${LIMITS.songsPerShow} songs. Delete some ideas first.`,
      });
      // Which song it is matters more than how many there are.
      const same = await propose(mem, show.id, 'the LAST one');
      expect(same.body.code).toBe('song/duplicate');

      const url = `/api/spaces/${show.id}/songs/${last.body.song.id}`;
      expect((await http(app, mgr).put(url, songBody(1))).status).toBe(200);
      const finalized = await http(app, mgr).post(`${url}/finalize`, {
        sectionId: await firstSection(show.id),
      });
      expect(finalized.status).toBe(200);
      await http(app, mgr).delete(url);
      expect((await propose(mem, show.id, 'Room again')).status).toBe(201);
    });

    it('a show holds a fixed number of sections; the ones it has can still be renamed', async () => {
      const show = await newShow();
      const sections = Array.from(
        { length: LIMITS.sectionsPerShow - 1 },
        (_, i) => ({ id: randomUUID(), name: `Part ${i}`, songIds: [] }),
      );
      await prisma.space.update({
        where: { id: show.id },
        data: { lineup: sections },
      });
      const path = `/api/spaces/${show.id}/sections`;
      const last = await http(app, mgr).post(path, { name: 'Encore' });
      expect(last.status).toBe(201);
      const over = await http(app, mgr).post(path, { name: 'One too many' });
      expect(over.status).toBe(409);
      expect(over.body.code).toBe('limit/reached');
      expect(await lineupOf(show.id)).toHaveLength(LIMITS.sectionsPerShow);
      const renamed = await http(app, mgr).patch(`${path}/${sections[0].id}`, {
        name: 'Opening',
      });
      expect(renamed.status).toBe(200);
    });
  });

  describe('practice', () => {
    const songUrl = (spaceId: string, songId: string) =>
      `/api/spaces/${spaceId}/songs/${songId}`;

    it('a person on a part reports readiness; liking needs no part; clearing everything removes the row', async () => {
      const show = await newShow();
      const song = (await propose(mem, show.id, 'Ready')).body.song;
      const url = songUrl(show.id, song.id);
      const early = await http(app, mem).patch(`${url}/me`, {
        readiness: 'ready',
      });
      expect(early.status).toBe(403);
      const cast = await http(app, mgr).put(
        url,
        songBody(1, { parts: [{ name: 'Vocals', memberIds: [member.id] }] }),
      );
      expect(cast.status).toBe(200);

      expect(
        (await http(app, mem).patch(`${url}/me`, { liked: true })).status,
      ).toBe(200);
      const ready = await http(app, mem).patch(`${url}/me`, {
        readiness: 'nearly',
        tone: 'Dm',
      });
      expect(ready.body.takes).toEqual([
        { memberId: member.id, liked: true, readiness: 'nearly', tone: 'Dm' },
      ]);
      // A personal answer is not an edit of the song: nobody's open form goes stale.
      expect(ready.body.version).toBe(cast.body.version);

      const cleared = await http(app, mem).patch(`${url}/me`, {
        liked: false,
        readiness: null,
        tone: null,
      });
      expect(cleared.body.takes).toEqual([]);
      expect(await prisma.songTake.count({ where: { songId: song.id } })).toBe(
        0,
      );
      expect((await http(app, mem).patch(`${url}/me`, {})).status).toBe(422);
      expect(
        (await http(app, out).patch(`${url}/me`, { liked: true })).status,
      ).toBe(404);
    });

    it('anyone in the show sets section markers; they are sorted, and go when the recording changes', async () => {
      const show = await newShow();
      const song = (await propose(mem, show.id, 'Marked')).body.song;
      const url = songUrl(show.id, song.id);
      const recordingUrl = 'https://youtu.be/dQw4w9WgXcQ';
      await http(app, mgr).put(url, songBody(1, { recordingUrl }));
      const set = await http(app, mem).put(`${url}/cues`, {
        cues: [
          { label: 'Chorus', atSec: 42 },
          { label: 'Intro', atSec: 0 },
        ],
      });
      expect(set.status).toBe(200);
      expect((set.body as SongDto).cues.map((cue) => cue.label)).toEqual([
        'Intro',
        'Chorus',
      ]);
      const same = await http(app, mgr).put(url, songBody(2, { recordingUrl }));
      expect(same.body.cues).toHaveLength(2);
      const other = await http(app, mgr).put(
        url,
        songBody(3, { recordingUrl: 'https://youtu.be/9bZkp7q19f0' }),
      );
      expect(other.body.cues).toEqual([]);
      expect(
        (await http(app, out).put(`${url}/cues`, { cues: [] })).status,
      ).toBe(404);
    });

    it('people on a marked section: only from the show, kept by pages that do not know them, gone and back with the person', async () => {
      const show = await newShow();
      const song = (await propose(mem, show.id, 'Shared out')).body.song;
      const url = songUrl(show.id, song.id);
      const cuesOf = (body: unknown) =>
        (body as SongDto).cues.map((cue) => [cue.label, cue.memberIds]);
      const put = (cues: object[]) =>
        http(app, mem).put(`${url}/cues`, { cues });
      const set = await put([
        { label: 'Verse', atSec: 10, memberIds: [member.id] },
        {
          label: 'Chorus',
          atSec: 40,
          // Not in the show.
          memberIds: [manager.id, outsider.id, member.id],
        },
        { label: 'Outro', atSec: 90 },
      ]);
      expect(set.status).toBe(200);
      const shared = [
        ['Verse', [member.id]],
        ['Chorus', [manager.id, member.id]],
        ['Outro', []],
      ];
      expect(cuesOf(set.body)).toEqual(shared);
      const { cues } = set.body as SongDto;
      const old = await put(
        cues.map(({ id, label, atSec }) => ({ id, label, atSec })),
      );
      expect(cuesOf(old.body)).toEqual(shared);
      const twice = { ...cues[0], memberIds: [member.id, member.id] };
      expect((await put([twice])).status).toBe(422);

      const place = `/api/spaces/${show.id}/members/${member.id}`;
      const read = async () =>
        (
          (await http(app, mgr).get(`/api/spaces/${show.id}/songs`))
            .body as SongDto[]
        )[0];
      const removed = await http(app, mgr).delete(place);
      expect(removed.status).toBe(200);
      expect(cuesOf(await read())).toEqual([
        ['Verse', []],
        ['Chorus', [manager.id]],
        ['Outro', []],
      ]);
      const { undoId } = removed.body as { undoId: string };
      const back = await http(app, mgr).post(`${place}/restore`, { undoId });
      expect(back.body).toMatchObject({ skippedSongs: 0 });
      expect(cuesOf(await read())).toEqual(shared);
      // It is a note about the recording: nobody is on a part of the song because of it.
      expect((await read()).parts).toEqual(song.parts);
    });

    it('the proposer edits and removes their own idea, but not its cast and not once it is in the lineup', async () => {
      const show = await newShow();
      const mine = (await propose(mem, show.id, 'Mine')).body.song;
      const theirs = (await propose(mgr, show.id, 'Theirs')).body.song;
      const url = songUrl(show.id, mine.id);
      const edited = await http(app, mem).put(url, songBody(1, { tone: 'Am' }));
      expect(edited.status).toBe(200);
      expect(
        (
          await http(app, mem).put(
            url,
            songBody(2, {
              parts: [{ name: 'Vocals', memberIds: [member.id] }],
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (await http(app, mem).delete(songUrl(show.id, theirs.id))).status,
      ).toBe(403);
      await http(app, mgr).post(`${url}/finalize`, {
        sectionId: await firstSection(show.id),
      });
      expect((await http(app, mem).put(url, songBody(2))).status).toBe(403);
      expect((await http(app, mem).delete(url)).status).toBe(403);
    });

    it('keeps a chosen cover and derives one otherwise', async () => {
      const show = await newShow();
      const song = (await propose(mem, show.id, 'Covered')).body.song;
      expect(song.cover).toEqual({
        ink: expect.any(String),
        motif: expect.any(String),
      });
      const cover = { ink: 'plum', motif: 'lotus' };
      const url = songUrl(show.id, song.id);
      const chosen = await http(app, mgr).put(url, songBody(1, { cover }));
      expect(chosen.body.cover).toEqual(cover);
      const kept = await http(app, mgr).put(url, songBody(2));
      expect(kept.body.cover).toEqual(cover);
    });
  });
});
