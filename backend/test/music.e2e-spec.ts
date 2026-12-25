/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment -- supertest response bodies are untyped JSON */
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, loginAs } from './helpers/http';
import { songDedupeKey } from '../src/contracts/logic';
import type { SongSearchDto } from '../src/contracts/api';
import type { PrismaService } from '../src/database/prisma.service';
import { FETCH } from '../src/modules/music/outbound.client';

// Nothing here reaches the internet: every outside answer comes from `answer`.
describe('music (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let clubId: string;
  let autumnShowId: string;
  let admin: string;
  let singer: string;
  let stranger: string;
  let answer: (url: URL) => Response;
  const fetch = jest.fn((url: URL) => Promise.resolve(answer(url)));

  const search = (cookie: string, q: string) =>
    http(app, cookie).get(
      `/api/workspaces/${clubId}/songs/search?q=${encodeURIComponent(q)}`,
    );
  const lookup = (cookie: string, url: string) =>
    http(app, cookie).get(
      `/api/workspaces/${clubId}/songs/lookup?url=${encodeURIComponent(url)}`,
    );
  const clubOf = async (cookie: string, q: string) =>
    ((await search(cookie, q).expect(200)).body as SongSearchDto).club;

  const addSong = (
    spaceId: string,
    title: string,
    artist: string,
    daysAgo: number,
    more: {
      tone?: string;
      tempo?: number;
      meter?: string;
      recordingUrl?: string;
      durationSec?: number;
    } = {},
  ) =>
    prisma.spaceSong.create({
      data: {
        spaceId,
        title,
        artist,
        dedupeKey: songDedupeKey(title, artist),
        parts: [],
        createdAt: new Date(Date.now() - daysAgo * 86_400_000),
        ...more,
      },
    });

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    ({ app, prisma } = await createTestApp((builder) =>
      builder.overrideProvider(FETCH).useValue(fetch),
    ));
    await resetDb(prisma);
    clubId = (await createClub(prisma)).id;
    const otherClubId = (await createClub(prisma, 'Other Club')).id;
    await addPerson(prisma, clubId, {
      email: 'admin@lossify.local',
      role: 'admin',
    });
    const { member } = await addPerson(prisma, clubId, {
      email: 'singer@lossify.local',
    });
    const { member: strangerMember } = await addPerson(prisma, otherClubId, {
      email: 'stranger@lossify.local',
    });

    const mine = await createShow(prisma, clubId, {
      name: 'Autumn Show',
      members: [member.id],
    });
    autumnShowId = mine.id;
    const hidden = await createShow(prisma, clubId, { name: 'Secret Show' });
    const elsewhere = await createShow(prisma, otherClubId, {
      members: [strangerMember.id],
    });
    await addSong(mine.id, 'Đừng Làm Trái Tim Anh Đau', 'Sơn Tùng M-TP', 9, {
      tone: 'G',
      tempo: 104,
      meter: '6/8',
      recordingUrl: 'https://youtu.be/7u4g483WTzw',
      durationSec: 279,
    });
    await addSong(mine.id, 'Lạ Lùng', 'Vũ.', 8, { tone: 'C' });
    await addSong(hidden.id, 'LẠ LÙNG', 'Vũ', 2, { tone: 'D' });
    await addSong(hidden.id, 'Bước Qua Nhau', 'Vũ.', 3);
    await addSong(elsewhere.id, 'Bước Qua Nhau', 'Vũ.', 1);
    // Newest first, both shows take turns: 1, 1, 2, 2, 3, 3, …
    for (let i = 1; i <= 7; i++) {
      await addSong(hidden.id, `Encore ${i}`, 'House Band', 10 + i);
      await addSong(mine.id, `Encore ${i}`, 'House Band', 10.5 + i);
    }

    admin = await loginAs(app, 'admin@lossify.local');
    singer = await loginAs(app, 'singer@lossify.local');
    stranger = await loginAs(app, 'stranger@lossify.local');
  });

  beforeEach(() => {
    fetch.mockClear();
    answer = () => Response.json({ resultCount: 0, results: [] });
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  describe('search', () => {
    it('finds songs without accents, by words of the title and the artist', async () => {
      const found = await clubOf(singer, 'son tung DUNG LAM');
      expect(found).toEqual([
        {
          songId: expect.any(String),
          spaceId: autumnShowId,
          spaceName: 'Autumn Show',
          title: 'Đừng Làm Trái Tim Anh Đau',
          artist: 'Sơn Tùng M-TP',
          durationSec: 279,
          recordingUrl: 'https://youtu.be/7u4g483WTzw',
          recordingTone: null,
          tone: 'G',
          toneChange: null,
          tempo: 104,
          meter: '6/8',
          chartUrl: null,
        },
      ]);
      // "ung" is inside "dung" and "tung", but starts no word.
      expect(await clubOf(singer, 'ung')).toEqual([]);
      expect(await clubOf(singer, '??')).toEqual([]);
    });

    it('gives a song everything it needs to be added to another show as it was played', async () => {
      const [found] = await clubOf(admin, 'son tung trai tim');
      const next = await createShow(prisma, clubId, { name: 'Next Show' });
      const { title, artist, tone, tempo, meter } = found;
      const res = await http(app, admin)
        .post(`/api/spaces/${next.id}/songs`, {
          title,
          artist,
          tone,
          tempo,
          meter,
        })
        .expect(201);
      expect(res.body.song).toMatchObject({
        title,
        tone: 'G',
        tempo: 104,
        meter: '6/8',
      });
      await prisma.space.delete({ where: { id: next.id } });
    });

    it('shows members only their own shows, and club admins every show of the club', async () => {
      const singerSees = await clubOf(singer, 'vũ');
      expect(singerSees.map((s) => [s.title, s.spaceName])).toEqual([
        ['Lạ Lùng', 'Autumn Show'],
      ]);
      const adminSees = await clubOf(admin, 'vu');
      // One row per song: the newer "Lạ Lùng" wins.
      expect(adminSees.map((s) => [s.title, s.tone, s.spaceName])).toEqual([
        ['LẠ LÙNG', 'D', 'Secret Show'],
        ['Bước Qua Nhau', null, 'Secret Show'],
      ]);
    });

    it('returns the five newest songs, each once', async () => {
      const newest = [1, 2, 3, 4, 5].map((i) => `Encore ${i}`);
      for (const cookie of [singer, admin]) {
        const found = await clubOf(cookie, 'house band');
        expect(found.map((s) => s.title)).toEqual(newest);
      }
    });

    it('adds the public catalogue', async () => {
      answer = () =>
        Response.json({
          resultCount: 1,
          results: [
            {
              trackName: 'Mùa Mưa Ấy',
              artistName: 'Vũ.',
              trackTimeMillis: 228_400,
            },
          ],
        });
      const res = await search(singer, 'mùa mưa').expect(200);
      expect(res.body).toEqual({
        club: [],
        catalog: [
          {
            title: 'Mùa Mưa Ấy',
            artist: 'Vũ.',
            durationSec: 228,
            recordingUrl: null,
          },
        ],
        catalogAvailable: true,
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('still finds club songs while the catalogue is down', async () => {
      answer = () => new Response('oops', { status: 500 });
      const res = await search(singer, 'trai tim').expect(200);
      expect(res.body).toMatchObject({
        club: [{ title: 'Đừng Làm Trái Tim Anh Đau' }],
        catalog: [],
        catalogAvailable: false,
      });
    });

    it('leaves the catalogue alone when only club songs are wanted', async () => {
      const res = await http(app, singer)
        .get(`/api/workspaces/${clubId}/songs/search?q=trai&scope=club`)
        .expect(200);
      expect(res.body).toMatchObject({
        club: [{ title: 'Đừng Làm Trái Tim Anh Đau' }],
        catalog: [],
        catalogAvailable: true,
      });
      expect(fetch).not.toHaveBeenCalled();
    });

    it('needs a signed-in member of this club and a usable query', async () => {
      await http(app)
        .get(`/api/workspaces/${clubId}/songs/search?q=vu`)
        .expect(401);
      await search(stranger, 'vu').expect(404);
      const res = await search(singer, 'v').expect(422);
      expect(res.body.errors[0].path).toBe('query.q');
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('lookup', () => {
    it('reads the title and the artist behind a link', async () => {
      answer = () =>
        Response.json({
          title: 'Nàng Thơ | Hoàng Dũng | Official MV',
          author_name: 'Hoàng Dũng',
        });
      const pasted = 'https://youtu.be/Zzn9-ATB9aU?t=30';
      const res = await lookup(singer, pasted).expect(200);
      expect(res.body).toEqual({
        title: 'Nàng Thơ',
        artist: 'Hoàng Dũng',
        durationSec: null,
        recordingUrl: pasted,
      });
    });

    it('explains a link it cannot read, without calling it', async () => {
      const res = await lookup(singer, 'http://localhost:3000/x').expect(422);
      expect(res.body).toMatchObject({
        code: 'validation/failed',
        errors: [{ path: 'query.url' }],
      });
      expect(res.body.errors[0].message).toMatch(/type the title yourself/);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('answers 422 for a missing video and 503 while the service is down', async () => {
      answer = () => new Response('Bad Request', { status: 400 });
      const missing = await lookup(singer, 'https://youtu.be/xxxxxxxxxxx');
      expect(missing.status).toBe(422);
      expect(missing.body.errors[0].message).toMatch(/type the title yourself/);

      answer = () => new Response('busy', { status: 503 });
      const down = await lookup(singer, 'https://youtu.be/yyyyyyyyyyy');
      expect(down.status).toBe(503);
      expect(down.headers['content-type']).toMatch('application/problem+json');
      expect(down.body.code).toBe('unavailable');
    });

    it('stops one person after 30 links a minute, before anything is called', async () => {
      answer = () => Response.json({ title: 'Nàng Thơ' });
      const nth = (i: number) =>
        lookup(admin, `https://youtu.be/${String(i).padStart(11, '0')}`);
      for (let i = 0; i < 30; i++) await nth(i).expect(200);
      const res = await nth(30).expect(429);
      expect(res.body.code).toBe('rate-limited');
      expect(fetch).toHaveBeenCalledTimes(30);
      await lookup(singer, 'https://youtu.be/Zzn9-ATB9aU').expect(200);
    });

    it('is only for members of this club', async () => {
      await lookup(stranger, 'https://youtu.be/Zzn9-ATB9aU').expect(404);
      expect(fetch).not.toHaveBeenCalled();
    });
  });
});
