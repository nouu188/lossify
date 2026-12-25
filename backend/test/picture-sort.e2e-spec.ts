import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import { ENV, loadEnv } from '../src/config/env';
import type { Env } from '../src/config/env';
import { LIMITS } from '../src/contracts/api';
import type {
  FolderViewDto,
  PictureAlbumDto,
  PicturesChangedDto,
  PictureSortDto,
  ProblemDto,
  ShowPicturesDto,
  SortAnswer,
  SortDto,
  SortList,
  SortListDto,
  SortNamesDto,
  SortNextDto,
  SortSavedDto,
} from '../src/contracts/api';
import type { PrismaService } from '../src/database/prisma.service';
import type { Space } from '../src/generated/prisma/client';
import { FETCH } from '../src/modules/music/outbound.client';
import type { Fetch } from '../src/modules/music/outbound.client';
import { SortCleanupService } from '../src/modules/pictures/sort-cleanup.service';
import { SortLooks } from '../src/modules/pictures/sort-looks';
import { SortNames } from '../src/modules/pictures/sort-names';
import { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, loginAs, TEST_ORIGIN } from './helpers/http';
import { createTestApp } from './helpers/test-app';

/** Ids that nobody has. */
const id = (n: number) => `made-up-picture-${n}`;
type Portion = Extract<SortNextDto, { state: 'portion' }>;

// The show is a week ago: people sort after it. Every test has a show of its own. Nothing here reaches Google.
describe('sorting the pictures of a show together (e2e)', () => {
  const google = jest.fn<Promise<Response>, Parameters<Fetch>>();
  const start = (GOOGLE_DRIVE_API_KEY: string | null) =>
    createTestApp((builder) =>
      builder
        .overrideProvider(ENV)
        .useValue({ ...loadEnv(), GOOGLE_DRIVE_API_KEY } satisfies Env)
        .overrideProvider(FETCH)
        .useValue(google),
    );
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let clubId: string;
  let show: Space;
  /** Runs the shows here. Starting is limited by the hour, so there are several of them. */
  let admin: string;
  const admins: { id: string; cookie: string }[] = [];
  let an: { id: string; cookie: string };
  let ha: { id: string; cookie: string };
  /** In the club, and in none of the shows. */
  let outside: { id: string; cookie: string };

  const join = async (name: string) => {
    const email = `${name}@lossify.local`;
    const { member } = await addPerson(prisma, clubId, { email });
    return { id: member.id, cookie: await loginAs(app, email) };
  };
  const joinAsAdmin = async () => {
    const email = `boss-${show.id}@lossify.local`;
    await addPerson(prisma, clubId, { email, role: 'admin' });
    return loginAs(app, email);
  };
  beforeAll(async () => {
    ({ app, prisma } = await start(null));
    await app.listen(0);
    await resetDb(prisma);
    clubId = (await createClub(prisma)).id;
    for (let i = 0; i < 6; i++) admins.push(await join(`admin${i}`));
    an = await join('an');
    ha = await join('ha');
    outside = await join('outside');
  });
  beforeEach(async () => {
    const [first] = admins.splice(0, 1);
    admins.push(first);
    admin = first.cookie;
    show = await createShow(prisma, clubId, {
      eventAt: new Date(Date.now() - 7 * 86_400_000),
      admins: [first.id],
      members: [an.id, ha.id],
    });
  });
  afterEach(async () => {
    // The tests with a key are further down, and forget their own questions.
    expect(google).not.toHaveBeenCalled();
    jest.restoreAllMocks();
    await prisma.clubEvent.deleteMany();
  });
  afterAll(() => app.close());

  const url = (path = '') => `/api/spaces/${show.id}/pictures${path}`;
  const pasted = async (from: number, to: number) => {
    const links = Array.from(
      { length: to - from },
      (_, i) => `https://drive.google.com/file/d/${id(from + i)}/view`,
    );
    const res = await http(app, admin).post(url(), { links }).expect(201);
    return (res.body as PicturesChangedDto).albums[0].id;
  };
  const sortOf = (body: unknown) => {
    const { sort } = body as SortDto;
    if (!sort) throw new Error('nobody sorts here');
    return sort;
  };
  const begin = async (albumId: string, more: object = {}) => {
    const body = { albumId, ...more };
    const res = await http(app, admin).post(url('/sort'), body).expect(201);
    return sortOf(res.body);
  };
  const stands = async (): Promise<PictureSortDto> =>
    sortOf((await http(app, an.cookie).get(url('/sort')).expect(200)).body);
  const edit = async (body: object) => {
    const res = await http(app, admin).patch(url('/sort'), body).expect(200);
    return sortOf(res.body);
  };
  const next = async (who: string, after?: string): Promise<SortNextDto> => {
    const res = await http(app, who).post(url('/sort/next'), { after });
    expect(res.status).toBe(200);
    return res.body as SortNextDto;
  };
  const portion = async (who: string, after?: string): Promise<Portion> => {
    const got = await next(who, after);
    if (got.state !== 'portion') throw new Error(got.state);
    return got;
  };
  const save = async (
    who: string,
    { id: portionId }: Pick<Portion, 'id'>,
    answers: { at: number; answer: SortAnswer }[],
  ): Promise<SortSavedDto> => {
    const res = await http(app, who)
      .put(url(`/sort/portions/${portionId}`), { answers })
      .expect(200);
    return res.body as SortSavedDto;
  };
  /** The whole portion at once. */
  const answerAll = (
    who: string,
    one: Portion,
    answer: (at: number) => SortAnswer,
  ) =>
    save(
      who,
      one,
      one.portion.map(({ at }) => ({ at, answer: answer(at) })),
    );
  const list = async (only: SortList, who = admin) => {
    const res = await http(app, who).get(url(`/sort/pictures?only=${only}`));
    expect(res.status).toBe(200);
    return (res.body as SortListDto).pictures;
  };
  const history = async () =>
    (await prisma.clubEvent.findMany({ orderBy: { createdAt: 'asc' } })).map(
      ({ kind, subject }) => [kind, subject],
    );
  const reason = (body: unknown) => (body as ProblemDto).reason;

  it('goes from the first press to the lists', async () => {
    expect((await http(app, an.cookie).get(url('/sort'))).body).toEqual({
      sort: null,
    });
    const albumId = await pasted(0, 90);
    expect(await begin(albumId)).toMatchObject({
      state: 'open',
      pictures: 90,
      seen: 0,
      helping: 0,
      trouble: null,
      forClub: true,
      hint: '',
      albumIds: [albumId],
    });
    const one = await portion(an.cookie);
    expect(one).toMatchObject({
      showName: show.name,
      inShow: true,
      pictures: 90,
      left: 90,
    });
    expect(one.portion).toHaveLength(40);
    expect(one.portion[0]).toEqual({
      driveId: id(0),
      resourceKey: null,
      at: 0,
      answer: null,
    });
    // The same person on another device has the same, somebody else has not.
    expect((await portion(an.cookie)).id).toBe(one.id);
    expect((await portion(ha.cookie)).id).not.toBe(one.id);
    // Only the reader's own number, and only while they have some.
    expect(await stands()).toMatchObject({ helping: 2, yours: 40 });
    const others = await http(app, admin).get(url('/sort')).expect(200);
    expect(sortOf(others.body).yours).toBeNull();

    const saved = await answerAll(an.cookie, one, (at) =>
      at < 2 ? 'best' : at < 10 ? 'choose' : 'skip',
    );
    expect(saved).toEqual({ left: 50, isYours: true });
    expect(await stands()).toMatchObject({
      state: 'open',
      seen: 40,
      chosen: 10,
      best: 2,
      helping: 2,
      yours: null,
    });
    expect((await list('best')).map((p) => p.driveId)).toEqual([id(0), id(1)]);
    const chosen = await list('chosen', an.cookie);
    expect(chosen.map((p) => p.answer)).toEqual([
      ...Array<string>(2).fill('best'),
      ...Array<string>(8).fill('choose'),
    ]);
    expect(await list('skipped')).toHaveLength(30);
    expect(await history()).toEqual([
      ['pictures-added', show.name],
      ['sort-started', show.name],
    ]);
  });

  it('ends when everything was seen, and later pictures wait for an admin', async () => {
    const albumId = await pasted(0, 60);
    await begin(albumId);
    let last: string | undefined;
    for (;;) {
      const got = await next(an.cookie, last);
      if (got.state !== 'portion') {
        expect(got).toMatchObject({ state: 'done', left: 0, pictures: 60 });
        break;
      }
      await answerAll(an.cookie, got, () => 'skip');
      last = got.id;
    }
    const links = [`https://drive.google.com/file/d/${id(99)}/view`];
    await http(app, admin).post(url(), { links, albumId }).expect(201);
    // Written down behind the answer.
    while ((await stands()).waiting === 0) await new Promise(setImmediate);
    expect(await stands()).toMatchObject({ state: 'done', pictures: 60 });
    expect(await edit({ more: true })).toMatchObject({
      state: 'open',
      pictures: 61,
      waiting: 0,
    });
  });

  it('forty people at once get forty different portions, and nothing is forgotten', async () => {
    const albums = [];
    for (let i = 0; i < 4; i++)
      albums.push(await pasted(i * 500, (i + 1) * 500));
    await begin(albums[0]);
    for (const addAlbumId of albums.slice(1)) await edit({ addAlbumId });
    const people = [];
    for (let i = 0; i < 40; i++) people.push(await join(`helper${i}`));

    const given: string[] = [];
    await Promise.all(
      people.map(async ({ cookie }) => {
        const one = await portion(cookie);
        given.push(one.id);
        await answerAll(cookie, one, () => 'choose');
      }),
    );
    expect(new Set(given).size).toBe(40);
    const { seen, pictures, chosen } = await stands();
    expect({ pictures, chosen }).toEqual({ pictures: 2000, chosen: seen });
    const all = await list('chosen');
    expect(new Set(all.map((p) => p.driveId)).size).toBe(seen);
  });

  it('lets people from outside the show help only while an admin wants it', async () => {
    const who = outside.cookie;
    await http(app, who).post(url('/sort/next'), {}).expect(404);
    const albumId = await pasted(0, 120);
    await begin(albumId);
    const one = await portion(who);
    expect(one.inShow).toBe(false);
    await answerAll(who, one, () => 'skip');
    for (const path of ['', '/sort', '/sort/pictures', '/sort/names'])
      await http(app, who).get(url(path)).expect(404);
    const picture = { driveId: id(0) };
    for (const [path, body] of [
      ['', { links: [`https://drive.google.com/file/d/${id(500)}/view`] }],
      ['/sort', { albumId }],
      ['/sort/decide', { ...picture, answer: 'best' }],
      ['/hide', { ...picture, isHidden: true }],
    ] as const)
      await http(app, who).post(url(path), body).expect(404);
    const stop = { isStopped: true };
    await http(app, who).patch(url('/sort'), stop).expect(404);
    await http(app, who).delete(url('/sort')).expect(404);

    await edit({ forClub: false });
    const res = await http(app, who).post(url('/sort/next'), {}).expect(404);
    expect(reason(res.body)).toBe('not-found');
  });

  it('after the end nobody gets pictures, and the last answers still count', async () => {
    await begin(await pasted(0, 40));
    const one = await portion(an.cookie);
    expect((await edit({ isStopped: true })).state).toBe('stopped');
    expect((await next(an.cookie)).state).toBe('stopped');
    const late = await save(an.cookie, one, [{ at: 0, answer: 'choose' }]);
    expect(late).toEqual({ left: 39, isYours: false });
    expect(await edit({ isStopped: false })).toMatchObject({
      state: 'open',
      chosen: 1,
    });
  });

  it('an admin changes one picture, and takes one off every page of the show', async () => {
    await begin(await pasted(0, 40));
    await answerAll(an.cookie, await portion(an.cookie), () => 'skip');
    const decide = (n: number, who = admin) =>
      http(app, who).post(url('/sort/decide'), {
        driveId: id(n),
        answer: 'best',
      });
    await decide(4).expect(204);
    expect(await list('best')).toMatchObject([{ driveId: id(4) }]);
    expect(reason((await decide(99).expect(404)).body)).toBe('picture/gone');

    const hide = (isHidden: boolean) =>
      http(app, admin)
        .post(url('/hide'), { driveId: id(4), isHidden })
        .expect(204);
    const shown = async () => {
      const res = await http(app, an.cookie).get(url()).expect(200);
      return (res.body as ShowPicturesDto).albums[0].files.length;
    };
    await hide(true);
    await hide(true);
    expect([await list('best'), await shown()]).toEqual([[], 39]);
    expect(reason((await decide(4).expect(404)).body)).toBe('picture/gone');
    await hide(false);
    expect([(await list('best')).length, await shown()]).toEqual([1, 40]);
  });

  it('starts once, only with an album of the show, and without a key not with a folder', async () => {
    const link = 'https://drive.google.com/drive/folders/made-up-folder-7';
    const res = await http(app, admin).post(url(), { links: [link] });
    const [folder] = (res.body as PicturesChangedDto).albums;
    const press = (albumId: string) =>
      http(app, admin).post(url('/sort'), { albumId });
    const needsKey = await press(folder.id).expect(409);
    expect(reason(needsKey.body)).toBe('sort/needs-key');
    const unknown = await press('0197a1b2-0000-7000-8000-000000000001');
    expect([unknown.status, reason(unknown.body)]).toEqual([404, 'album/gone']);

    const albumId = await pasted(0, 5);
    const both = await Promise.all([press(albumId), press(albumId)]);
    expect(both.map((one) => one.status).sort()).toEqual([201, 409]);
    const again = both.find((one) => one.status === 409);
    expect(reason(again?.body)).toBe('sort/exists');
  });

  it('the word of an admin stays, whatever whoever sorts it says after that', async () => {
    await begin(await pasted(0, 40));
    const one = await portion(an.cookie);
    await answerAll(an.cookie, one, () => 'choose');
    const decide = (answer: SortAnswer) =>
      http(app, admin)
        .post(url('/sort/decide'), { driveId: id(2), answer })
        .expect(204);
    await decide('skip');
    // They still have it on their screen, and mark it as one of the best.
    await save(an.cookie, one, [{ at: 2, answer: 'best' }]);
    expect(await list('skipped')).toMatchObject([{ driveId: id(2) }]);
    await edit({ isStopped: true });
    await save(an.cookie, one, [{ at: 2, answer: 'choose' }]);
    expect(await list('skipped')).toMatchObject([{ driveId: id(2) }]);
    await decide('best');
    expect(await list('best')).toMatchObject([{ driveId: id(2) }]);
  });

  it('an undo of adding does not take away what people have sorted', async () => {
    const links = (from: number, to: number) =>
      Array.from(
        { length: to - from },
        (_, i) => `https://drive.google.com/file/d/${id(from + i)}/view`,
      );
    const add = async (body: object) => {
      const res = await http(app, admin).post(url(), body).expect(201);
      return res.body as PicturesChangedDto;
    };
    const undo = (undoId: string) =>
      http(app, admin).post(url('/undo'), { undoId });
    const { albums, undoId } = await add({ links: links(0, 40) });
    const [{ id: albumId }] = albums;
    await begin(albumId);
    const one = await portion(an.cookie);
    await answerAll(an.cookie, one, () => 'choose');
    const refused = await undo(undoId).expect(409);
    expect(reason(refused.body)).toBe('album/sorted');
    expect(await stands()).toMatchObject({ state: 'done', chosen: 40 });

    // Nobody has seen anything of this one yet.
    const other = await add({ links: links(100, 140) });
    await edit({ addAlbumId: other.albums[0].id });
    await undo(other.undoId).expect(204);
    expect(await stands()).toMatchObject({ pictures: 40, chosen: 40 });
  });

  it('what is taken out of an album of single pictures is nowhere, and comes back with its answer', async () => {
    const albumId = await pasted(0, 5);
    await begin(albumId);
    const wrong = [5, 6].map(
      (n) => `https://drive.google.com/file/d/${id(n)}/view`,
    );
    const paste = async () => {
      const body = { links: wrong, albumId };
      const res = await http(app, admin).post(url(), body).expect(201);
      await app.get(SortLooks).of(show.id)?.running;
      return (res.body as PicturesChangedDto).undoId;
    };
    const undoId = await paste();
    for (let last: string | undefined; ;) {
      const got = await next(an.cookie, last);
      if (got.state !== 'portion') break;
      await answerAll(an.cookie, got, () => 'choose');
      last = got.id;
    }
    const chosen = async () =>
      (await list('chosen', an.cookie)).map(({ driveId }) => driveId);
    const all = [0, 1, 2, 3, 4].map(id);
    expect(await chosen()).toEqual([...all, id(5), id(6)]);
    // With the answer already, not only after the next look.
    await http(app, admin).post(url('/undo'), { undoId }).expect(204);
    expect(await chosen()).toEqual(all);
    expect((await stands()).pictures).toBe(5);
    await paste();
    expect(await chosen()).toEqual([...all, id(5), id(6)]);

    const taken = await http(app, admin)
      .post(url(`/${albumId}/remove`), { driveId: id(0) })
      .expect(200);
    expect(await chosen()).not.toContain(id(0));
    const back = (taken.body as PicturesChangedDto).undoId;
    await http(app, admin).post(url('/undo'), { undoId: back }).expect(204);
    expect(await chosen()).toContain(id(0));
  });

  it('a picture that lies in two albums counts once', async () => {
    const first = await pasted(0, 20);
    await begin(first);
    await answerAll(an.cookie, await portion(an.cookie), () => 'choose');
    await edit({ addAlbumId: await pasted(0, 60), dropAlbumId: first });
    expect(await stands()).toMatchObject({ pictures: 60, seen: 0 });
    for (let last: string | undefined; ;) {
      const got = await next(an.cookie, last);
      if (got.state !== 'portion') break;
      await answerAll(an.cookie, got, () => 'skip');
      last = got.id;
    }
    await edit({ addAlbumId: first });
    expect(await stands()).toMatchObject({ pictures: 60, chosen: 20 });
    expect(await list('skipped')).toHaveLength(40);
    const decide = { driveId: id(3), answer: 'best' };
    await http(app, admin).post(url('/sort/decide'), decide).expect(204);
    expect(await list('best')).toHaveLength(1);
    expect(await list('skipped')).toHaveLength(40);
  });

  it('is over when none of its albums is left, and the next one is chosen anew', async () => {
    const remove = async (albumId: string) => {
      const res = await http(app, admin).delete(url(`/${albumId}`));
      return (res.body as PicturesChangedDto).undoId;
    };
    const one = await pasted(0, 40);
    await begin(one, { hint: 'Chỉ ảnh có ca sĩ' });
    await answerAll(an.cookie, await portion(an.cookie), () => 'choose');
    await edit({ isStopped: true });
    const undoId = await remove(one);
    const none = async (who: string) => {
      const res = await http(app, who).post(url('/sort/next'), {}).expect(404);
      return reason(res.body);
    };
    expect((await http(app, an.cookie).get(url('/sort'))).body).toEqual({
      sort: null,
    });
    expect(await none(an.cookie)).toBe('sort/gone');
    // Not even the name of the show.
    expect(await none(outside.cookie)).toBe('not-found');
    await http(app, admin).post(url('/undo'), { undoId }).expect(204);
    expect(await stands()).toMatchObject({ state: 'stopped', chosen: 40 });

    const undoOne = await remove(one);
    const two = await pasted(100, 140);
    expect(await begin(two, { forClub: false })).toMatchObject({
      state: 'open',
      forClub: false,
      hint: '',
      albumIds: [two],
      seen: 0,
    });
    expect(await none(outside.cookie)).toBe('not-found');

    // The first one can still come back, and into this one too, with everything that was said.
    await http(app, admin).post(url('/undo'), { undoId: undoOne }).expect(204);
    expect(await stands()).toMatchObject({ pictures: 40, chosen: 0 });
    await edit({ addAlbumId: one });
    expect(await stands()).toMatchObject({ pictures: 80, chosen: 40 });
    await remove(one);

    // After a restart no undo can bring one back.
    await remove(two);
    await app.get(SortCleanupService).forgetAlbums();
    const inShow = { where: { spaceId: show.id } };
    expect(await prisma.pictureSort.count(inShow)).toBe(0);
  });

  it('an album of which every picture is hidden takes no room and is not named', async () => {
    const albumId = await pasted(0, 2);
    await begin(albumId);
    const hide = (n: number, isHidden: boolean) =>
      http(app, admin)
        .post(url('/hide'), { driveId: id(n), isHidden })
        .expect(204);
    await hide(0, true);
    await hide(1, true);
    expect((await http(app, admin).get(url('/sort'))).body).toEqual({
      sort: null,
    });
    const { albumsPerShow, picturesPerAlbum } = LIMITS;
    await prisma.pictureAlbum.createMany({
      data: Array.from({ length: albumsPerShow - 1 }, (_, i) => ({
        spaceId: show.id,
        files: [{ driveId: id(1000 + i), resourceKey: null }],
      })),
    });
    const full = await pasted(2000, 2000 + picturesPerAlbum);
    const add = (n: number, more: object = {}) =>
      http(app, admin).post(url(), {
        links: [`https://drive.google.com/file/d/${id(n)}/view`],
        ...more,
      });
    expect(reason((await add(5000).expect(409)).body)).toBe('album/max');
    const intoFull = { albumId: full };
    expect(reason((await add(5000, intoFull).expect(409)).body)).toBe(
      'picture/max',
    );
    await hide(2000, true);
    await add(5000, intoFull).expect(201);
    await hide(0, false);
    expect(await stands()).toMatchObject({ pictures: 1, albumIds: [albumId] });
  });

  it('is gone with one press, and says so', async () => {
    await begin(await pasted(0, 5));
    await http(app, admin).delete(url('/sort')).expect(204);
    for (const res of [
      await http(app, admin).delete(url('/sort')),
      await http(app, an.cookie).post(url('/sort/next'), {}),
      await http(app, an.cookie).get(url('/sort/pictures')),
    ])
      expect([res.status, reason(res.body)]).toEqual([404, 'sort/gone']);
    const here = { where: { spaceId: show.id } };
    expect(await prisma.picturePortion.count(here)).toBe(0);
    expect((await history()).at(-1)).toEqual(['sort-removed', show.name]);
  });

  it('is one line in the history for each thing, and none for what people sort', async () => {
    const albumId = await pasted(0, 40);
    await begin(albumId, { forClub: false });
    await answerAll(an.cookie, await portion(an.cookie), () => 'choose');
    await edit({ hint: 'Đủ cả ban nhạc', isStopped: true });
    await edit({ isStopped: false });
    const kinds = async () => (await history()).map(([kind]) => kind);
    /** Later than what goes into one line. */
    const longAgo = () =>
      prisma.clubEvent.updateMany({
        data: { createdAt: new Date(Date.now() - 3_600_000) },
      });
    expect(await kinds()).toEqual(['pictures-added', 'sort-started']);
    await longAgo();
    // The whole club is asked now. Once.
    await edit({ forClub: true });
    await edit({ forClub: true });
    expect((await kinds()).slice(2)).toEqual(['sort-started']);

    // Taking away always works, also after many lines on one day.
    const { userId } = await prisma.member.findUniqueOrThrow({
      where: { id: admins.at(-1)!.id },
    });
    const line = { workspaceId: clubId, kind: 'show-changed', actorName: 'An' };
    await prisma.clubEvent.createMany({
      data: Array.from({ length: 400 }, () => ({
        ...line,
        actorId: userId,
        subject: 'Many lines',
      })),
    });
    await longAgo();
    const hide = { driveId: id(1), isHidden: true };
    await http(app, admin).post(url('/hide'), hide).expect(204);
    await http(app, admin).delete(url('/sort')).expect(204);
    const again = await http(app, admin).post(url('/sort'), { albumId });
    expect([again.status, reason(again.body)]).toEqual([409, 'changed-a-lot']);
    expect(
      await prisma.pictureSort.count({ where: { spaceId: show.id } }),
    ).toBe(0);
  });

  it('gives what somebody had to others when they leave the club, and keeps their answers', async () => {
    await begin(await pasted(0, 40));
    const leaver = await join('leaver');
    const one = await portion(leaver.cookie);
    await save(leaver.cookie, one, [{ at: 0, answer: 'best' }]);
    expect((await next(an.cookie)).state).toBe('busy');
    await http(app, leaver.cookie)
      .delete(`/api/workspaces/${clubId}/members/${leaver.id}`)
      .expect(({ status }) => expect([200, 204]).toContain(status));
    expect(await stands()).toMatchObject({ helping: 0, best: 1 });
    const same = await portion(an.cookie);
    expect([same.id, same.portion[0].answer]).toEqual([one.id, 'best']);
  });

  it('forgets who had which pictures after half an hour, and albums only with a new start', async () => {
    const albumId = await pasted(0, 120);
    await begin(albumId);
    const mine = await portion(an.cookie);
    await save(an.cookie, mine, [{ at: 0, answer: 'choose' }]);
    await portion(ha.cookie);
    const cleanup = app.get(SortCleanupService);
    const holders = async () => {
      const rows = await prisma.picturePortion.findMany({
        where: { spaceId: show.id, takenById: { not: null } },
      });
      return rows.length;
    };
    const { answeredAt } = await prisma.picturePortion.findUniqueOrThrow({
      where: { id: mine.id },
    });
    const minutes = (n: number) => answeredAt!.getTime() + n * 60_000;
    await cleanup.forgetPeople(minutes(29));
    expect(await holders()).toBe(2);
    await cleanup.forgetPeople(minutes(31));
    expect(await holders()).toBe(0);
    expect(await stands()).toMatchObject({ chosen: 1, helping: 0 });

    const inShow = { where: { spaceId: show.id } };
    await cleanup.forgetAlbums();
    expect(await prisma.picturePortion.count(inShow)).toBe(3);
    await http(app, admin)
      .delete(url(`/${albumId}`))
      .expect(200);
    await app.get(SortLooks).of(show.id)?.running;
    expect(await prisma.picturePortion.count(inShow)).toBe(1);
    await cleanup.forgetAlbums();
    expect(await prisma.picturePortion.count(inShow)).toBe(0);
  });

  it('counts the last answer when two people have the same pictures: yes wins', async () => {
    await begin(await pasted(0, 40));
    const one = await portion(an.cookie);
    await save(an.cookie, one, [{ at: 0, answer: 'skip' }]);
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + 6 * 60_000);
    expect((await portion(ha.cookie)).id).toBe(one.id);
    await save(ha.cookie, one, [
      { at: 1, answer: 'skip' },
      { at: 2, answer: 'choose' },
    ]);
    const late = await save(an.cookie, one, [
      { at: 1, answer: 'choose' },
      { at: 2, answer: 'skip' },
      { at: 3, answer: 'failed' },
      { at: 99, answer: 'choose' },
    ]);
    expect(late).toEqual({ left: 37, isYours: false });
    expect(await list('chosen')).toMatchObject([
      { driveId: id(1) },
      { driveId: id(2) },
    ]);
  });

  it('sets aside what did not load for two people', async () => {
    await begin(await pasted(0, 40));
    for (const who of [an, ha]) {
      const one = await portion(who.cookie);
      await answerAll(who.cookie, one, (at) => (at === 5 ? 'failed' : 'skip'));
      expect((await next(who.cookie, one.id)).state).toBe(
        who === an ? 'busy' : 'done',
      );
    }
    expect(await stands()).toMatchObject({ failed: 1, pictures: 39, seen: 39 });
    expect(await edit({ more: true })).toMatchObject({
      state: 'open',
      failed: 0,
      pictures: 40,
    });
  });

  it('hides a thousand pictures of one show at most', async () => {
    const max = LIMITS.hiddenPicturesPerShow;
    await prisma.hiddenPicture.createMany({
      data: Array.from({ length: max }, (_, i) => ({
        spaceId: show.id,
        driveId: id(i),
      })),
    });
    const hide = (n: number, isHidden: boolean) =>
      http(app, admin).post(url('/hide'), { driveId: id(n), isHidden });
    const full = await hide(max, true).expect(409);
    expect(reason(full.body)).toBe('picture/many-hidden');
    await hide(0, true).expect(204);
    await hide(0, false).expect(204);
    await hide(max, true).expect(204);
  });

  it('brings a hidden picture back when somebody adds its link, and hides it again with an undo', async () => {
    const albumId = await pasted(0, 40);
    await begin(albumId);
    await answerAll(an.cookie, await portion(an.cookie), () => 'choose');
    const hide = { driveId: id(4), isHidden: true };
    await http(app, admin).post(url('/hide'), hide).expect(204);
    const isShown = async () => {
      const res = await http(app, an.cookie).get(url()).expect(200);
      const { albums } = res.body as ShowPicturesDto;
      const inAlbum = albums.map(({ files }) =>
        files.some((file) => file.driveId === id(4)),
      );
      const chosen = await list('chosen');
      return [...inAlbum, chosen.some((file) => file.driveId === id(4))];
    };
    expect(await isShown()).toEqual([false, false]);

    const links = [`https://drive.google.com/file/d/${id(4)}/view`];
    const add = (body: object) => http(app, admin).post(url(), body);
    const res = await add({ links, albumId }).expect(201);
    const { albums, undoId } = res.body as PicturesChangedDto;
    expect(albums).toMatchObject([{ id: albumId }]);
    expect(albums[0].files).toHaveLength(40);
    expect(await isShown()).toEqual([true, true]);
    const known = await add({ links, albumId }).expect(409);
    expect(reason(known.body)).toBe('picture/known');

    await http(app, admin).post(url('/undo'), { undoId }).expect(204);
    expect(await isShown()).toEqual([false, false]);
    // Without an album: a new one on top, and it is back in the old one too.
    await add({ links }).expect(201);
    expect(await isShown()).toEqual([true, true, true]);
  });

  it('a renamed or changed album does not name what is hidden', async () => {
    const albumId = await pasted(0, 5);
    const hide = { driveId: id(4), isHidden: true };
    await http(app, admin).post(url('/hide'), hide).expect(204);
    const renamed = await http(app, admin).patch(url(`/${albumId}`), {
      name: 'Sân khấu',
    });
    expect((renamed.body as PictureAlbumDto).files).toHaveLength(4);
    const taken = await http(app, admin).post(url(`/${albumId}/remove`), {
      driveId: id(0),
    });
    expect((taken.body as PicturesChangedDto).albums[0].files).toHaveLength(3);
  });

  it('tells the people of the show and club admins, not those who only help, and no id', async () => {
    const publish = jest.spyOn(app.get(RealtimeHub), 'publish');
    const albumId = await pasted(0, 120);
    await begin(albumId);
    const { port } = app.getHttpServer().address() as AddressInfo;
    const stop = new AbortController();
    const listen = async (cookie: string) => {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/events?workspaceId=${clubId}`,
        { headers: { cookie, origin: TEST_ORIGIN }, signal: stop.signal },
      );
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let heard = (await reader.read()).value ?? '';
      return async () => {
        while (!heard.includes('"workspace"')) {
          const { value, done } = await reader.read();
          if (done) throw new Error('closed');
          heard += value;
        }
        return heard;
      };
    };
    const [inShow, helper] = [
      await listen(an.cookie),
      await listen(outside.cookie),
    ];
    const one = await portion(outside.cookie);
    const other = await portion(ha.cookie);
    publish.mockClear();
    const began = Date.now();
    // Every answer on its own, as a script would send them.
    for (let i = 0; i < 100; i++) {
      const answers = [{ at: i % 40, answer: 'choose' as const }];
      await save(outside.cookie, one, answers);
      await save(ha.cookie, other, answers);
    }
    // The shows of the tests before may have something left to tell.
    const events = publish.mock.calls
      .map(([event]) => event)
      .filter((event) => event.spaceId === show.id);
    // Ten seconds of rest after each. On a busy computer the answers take longer than that.
    const rests = Math.floor((Date.now() - began) / 10_000);
    expect(events.slice(1 + rests)).toEqual([]);
    await edit({ isStopped: true });
    app.get(RealtimeHub).publish({
      workspaceId: clubId,
      entity: 'workspace',
      action: 'updated',
    });
    const heard = await inShow();
    expect(heard).toContain(`"spaceId":"${show.id}","entity":"sorting"`);
    expect(heard).not.toMatch(/made-up/);
    expect(await helper()).not.toContain('sorting');
    stop.abort();
  });

  describe('folders in Google Drive', () => {
    const KEY = 'sEcReT-of-the-server';
    const FOLDER = 'application/vnd.google-apps.folder';
    const MIN = 60_000;
    type File = Record<string, unknown>;
    /** The server without a key. Two servers that write at once would wait for each other: one file, one process. */
    let without: { app: NestExpressApplication; prisma: PrismaService };
    /** By name: what is in a folder, or the status that Google answers with. */
    let folders: Record<string, File[] | number>;
    /** Each answer takes so long. */
    let delay: number;

    const jpg = (n: number, more: File = {}): File => ({
      id: id(n),
      name: `IMG_${n}.JPG`,
      mimeType: 'image/jpeg',
      hasThumbnail: true,
      md5Checksum: `md5-${n}`,
      ...more,
    });
    const many = (from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => jpg(from + i));
    const sub = (name: string): File => ({
      id: `made-up-folder-${name}`,
      name,
      mimeType: FOLDER,
    });
    const answer = (url: URL): Response => {
      const itself = url.pathname.split('/files/').at(1);
      const inside = /^'([^']+)'/.exec(url.searchParams.get('q') ?? '')?.[1];
      const name = (itself ?? inside)!.replace('made-up-folder-', '');
      const files = folders[name] ?? 404;
      if (typeof files === 'number')
        return new Response('{}', { status: files });
      if (itself) return Response.json({ name, mimeType: FOLDER });
      const from = Number(url.searchParams.get('pageToken') ?? 0);
      const to = from + Number(url.searchParams.get('pageSize'));
      return Response.json({
        files: files.slice(from, to),
        ...(to < files.length && { nextPageToken: String(to) }),
      });
    };

    // One of its own each time: it remembers when Google was in trouble.
    beforeEach(async () => {
      without = { app, prisma };
      ({ app, prisma } = await start(KEY));
      await app.listen(0);
      delay = 0;
      google.mockImplementation(async (asked) => {
        if (delay) await new Promise((done) => setTimeout(done, delay));
        return answer(asked as URL);
      });
    });
    afterEach(async () => {
      await read();
      google.mockReset();
      await app.close();
      ({ app, prisma } = without);
    });

    /** Until the look into the folders is over. */
    const read = async () => {
      await app.get(SortLooks).of(show.id)?.running;
    };
    const shared = async (name: string) => {
      const link = `https://drive.google.com/drive/folders/made-up-folder-${name}`;
      const res = await http(app, admin).post(url(), { links: [link] });
      expect(res.status).toBe(201);
      return (res.body as PicturesChangedDto).albums[0].id;
    };
    const sorted = async (name: string) => {
      const albumId = await shared(name);
      const first = await begin(albumId);
      await read();
      return { albumId, first };
    };
    const visit = async (look: 'visit' | 'again' = 'visit') => {
      const path = url(`/sort?look=${look}`);
      const res = await http(app, an.cookie).get(path).expect(200);
      await read();
      return sortOf(res.body);
    };
    /** From now on the clock of the server stands there. */
    const later = (ms: number) => {
      const now = Date.now();
      jest.spyOn(Date, 'now').mockReturnValue(now + ms);
    };
    const everything = async (who: string, say: SortAnswer = 'choose') => {
      let last: string | undefined;
      for (;;) {
        const got = await next(who, last);
        if (got.state !== 'portion') return got.state;
        await answerAll(who, got, () => say);
        last = got.id;
      }
    };

    it('finds the pictures behind the answer, and says what was left out', async () => {
      const raw = (n: number) =>
        jpg(n, {
          id: `made-up-raw-file-${n}`,
          name: `IMG_${n}.CR3`,
          mimeType: 'image/x-canon-cr3',
          md5Checksum: `raw-${n}`,
        });
      const video = {
        id: 'made-up-video-1',
        name: 'a.mp4',
        mimeType: 'video/mp4',
      };
      folders = {
        raw: [sub('an'), sub('ha'), sub('shut'), video, ...many(0, 1000)],
        an: [
          ...many(1000, 2000),
          ...Array.from({ length: 500 }, (_, i) => raw(1000 + i)),
        ],
        ha: [
          ...many(2000, 3000),
          jpg(3000, { md5Checksum: 'md5-7' }),
          jpg(3001, { hasThumbnail: false }),
        ],
      };
      delay = 5;
      const { albumId, first } = await sorted('raw');
      expect(first).toMatchObject({ state: 'reading', pictures: 0 });
      expect(await stands()).toMatchObject({
        state: 'open',
        pictures: 3000,
        found: 3502,
        leftOut: {
          videos: 1,
          raw: 500,
          doubles: 1,
          unreadable: 1,
          closedFolders: 1,
          more: null,
        },
        trouble: null,
        albumIds: [albumId],
      });
      // One evening in the order of its folders, in portions of 40.
      const portions = await prisma.picturePortion.findMany({
        where: { spaceId: show.id },
        orderBy: { position: 'asc' },
      });
      expect(portions).toHaveLength(75);
      const ids = portions.flatMap((p) => p.pictures as { driveId: string }[]);
      expect(ids.map((ref) => ref.driveId)).toEqual(
        Array.from({ length: 3000 }, (_, i) => id(i)),
      );
      // Nothing but ids is kept.
      const row = await prisma.pictureSort.findUnique({
        where: { spaceId: show.id },
      });
      expect(JSON.stringify([portions, row])).not.toMatch(/IMG_|md5/);
    });

    it('asks Google only when somebody looks, and not more often than every ten minutes', async () => {
      folders = { raw: many(0, 60) };
      await sorted('raw');
      google.mockClear();
      await visit();
      await next(an.cookie);
      later(9 * MIN);
      await visit();
      expect(google).not.toHaveBeenCalled();
      later(2 * MIN);
      await stands();
      await list('chosen');
      expect(google).not.toHaveBeenCalled();
      await next(an.cookie);
      await read();
      expect(google).toHaveBeenCalledTimes(2);
      for (const [asked, init] of google.mock.calls) {
        const { origin, href } = asked as URL;
        expect(origin).toBe('https://www.googleapis.com');
        expect(href).not.toMatch(/location|sEcReT|made-up-picture/);
        expect([...new Headers(init?.headers).keys()].sort()).toEqual([
          'accept',
          'user-agent',
          'x-goog-api-key',
        ]);
      }
    });

    it('follows the folder: deleted pictures go, new ones join, and after the end they wait', async () => {
      folders = { raw: many(0, 80) };
      await sorted('raw');
      await answerAll(an.cookie, await portion(an.cookie), () => 'choose');
      const [{ driveId }] = await list('chosen');
      folders.raw = many(0, 90).filter(
        (file) => file.id !== driveId && file.id !== id(79),
      );
      later(11 * MIN);
      await visit();
      // What was chosen stays, whatever became of the file.
      expect(await stands()).toMatchObject({
        state: 'open',
        pictures: 89,
        chosen: 40,
      });
      expect(await everything(an.cookie)).toBe('done');
      folders.raw = many(0, 95);
      later(11 * MIN);
      // Done stays done while Google is asked again.
      expect((await visit()).state).toBe('done');
      expect(await stands()).toMatchObject({ state: 'done', waiting: 6 });
      expect((await edit({ more: true })).state).toBe('open');
    });

    it('adds a second album to it, takes it out again, and knows its answers when it comes back', async () => {
      folders = { raw: many(0, 80), two: many(100, 180) };
      await sorted('raw');
      const two = await shared('two');
      expect((await stands()).pictures).toBe(80);
      expect((await edit({ addAlbumId: two })).albumIds).toHaveLength(2);
      await read();
      expect((await stands()).pictures).toBe(160);
      await everything(an.cookie);
      expect((await edit({ dropAlbumId: two })).chosen).toBe(80);
      await read();
      expect(await list('chosen')).toHaveLength(80);
      await edit({ addAlbumId: two });
      await read();
      expect(await stands()).toMatchObject({ state: 'done', chosen: 160 });
    });

    it('loses an album with its pictures, and undo brings all of it back', async () => {
      folders = { raw: many(0, 80), two: many(100, 180) };
      const { albumId } = await sorted('raw');
      await edit({ addAlbumId: await shared('two') });
      await read();
      const one = await portion(an.cookie);
      await answerAll(an.cookie, one, () => 'best');
      const gone = one.portion[0].driveId === id(0) ? albumId : null;
      const target =
        gone ?? (await stands()).albumIds.find((other) => other !== albumId)!;
      const res = await http(app, admin)
        .delete(url(`/${target}`))
        .expect(200);
      const { undoId } = res.body as PicturesChangedDto;
      expect(await stands()).toMatchObject({ pictures: 80, seen: 0 });
      expect(await list('best')).toEqual([]);
      const decide = { driveId: one.portion[0].driveId, answer: 'skip' };
      await http(app, admin).post(url('/sort/decide'), decide).expect(404);
      const late = { answers: [{ at: 0, answer: 'skip' }] };
      await http(app, an.cookie)
        .put(url(`/sort/portions/${one.id}`), late)
        .expect(404);
      await read();

      await http(app, admin).post(url('/undo'), { undoId }).expect(204);
      await read();
      expect(await stands()).toMatchObject({
        state: 'open',
        pictures: 160,
        best: 40,
      });
    });

    it('is not done before a new album was read, whatever Google says', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      folders = {
        raw: many(0, 40),
        shut: 404,
        refused: 403,
        slow: many(100, 140),
      };
      await sorted('raw');
      expect(await everything(an.cookie)).toBe('done');
      const shut = await shared('shut');
      await edit({ addAlbumId: shut });
      await read();
      expect(await stands()).toMatchObject({ state: 'closed', seen: 40 });
      expect((await next(an.cookie)).state).toBe('closed');
      await edit({ dropAlbumId: shut });
      await read();
      expect((await stands()).state).toBe('done');

      const slow = await shared('slow');
      delay = 40;
      expect((await edit({ addAlbumId: slow })).state).toBe('reading');
      expect((await next(an.cookie)).state).toBe('reading');
      await read();
      expect(await stands()).toMatchObject({ state: 'open', pictures: 80 });
      expect(await everything(an.cookie)).toBe('done');
      delay = 0;

      const refused = await shared('refused');
      await edit({ addAlbumId: refused });
      await read();
      expect(await stands()).toMatchObject({
        state: 'google',
        trouble: { kind: 'key' },
      });
      // What comes late into the albums that were read before waits all the same.
      folders.raw = many(0, 41);
      folders.refused = [];
      later(61_000);
      await visit();
      expect((await stands()).state).toBe('done');
      later(11 * MIN);
      await visit();
      expect(await stands()).toMatchObject({ state: 'done', waiting: 1 });
    });

    it('goes on after the albums were changed in the middle of a look', async () => {
      folders = { raw: many(0, 80), two: many(100, 180) };
      delay = 40;
      await begin(await shared('raw'));
      const two = await shared('two');
      const before = await edit({ addAlbumId: two });
      expect(before).toMatchObject({ state: 'reading', pictures: 0 });
      await read();
      expect(await stands()).toMatchObject({ state: 'open', pictures: 160 });
    });

    it('starts anew while the look of the one before still runs', async () => {
      folders = { raw: many(0, 80) };
      delay = 40;
      const albumId = await shared('raw');
      await begin(albumId);
      const old = app.get(SortLooks).of(show.id)!.running;
      await http(app, admin).delete(url('/sort')).expect(204);
      await begin(albumId);
      await Promise.all([old, read()]);
      expect(await stands()).toMatchObject({ state: 'open', pictures: 80 });
      const inShow = { where: { spaceId: show.id } };
      expect(await prisma.picturePortion.count(inShow)).toBe(2);
    });

    it('says that a folder is closed, hands out nothing of it, and sees it again when somebody asks', async () => {
      folders = { raw: many(0, 80), two: many(100, 140) };
      const { albumId } = await sorted('raw');
      const one = await portion(an.cookie);
      await answerAll(an.cookie, one, () => 'choose');
      folders.raw = 404;
      later(11 * MIN);
      await visit();
      expect(await stands()).toMatchObject({
        state: 'closed',
        pictures: 80,
        chosen: 40,
        trouble: { kind: 'closed', albumIds: [albumId] },
      });
      expect((await next(ha.cookie)).state).toBe('closed');
      // The other album goes on.
      await edit({ addAlbumId: await shared('two') });
      await read();
      expect(await stands()).toMatchObject({
        state: 'open',
        trouble: { kind: 'closed' },
      });
      expect(await everything(ha.cookie)).toBe('closed');

      folders.raw = many(0, 80);
      later(5_000);
      await visit('again');
      expect((await stands()).state).toBe('closed');
      later(6_000);
      await visit('again');
      expect(await stands()).toMatchObject({ state: 'open', trouble: null });
    });

    it('waits for a Google that does not answer, and says so when it refuses the key', async () => {
      const logs = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      folders = { raw: 503 };
      await sorted('raw');
      expect(await stands()).toMatchObject({
        state: 'google',
        trouble: { kind: 'google', albumIds: [] },
      });
      google.mockClear();
      later(30_000);
      await visit();
      expect(google).not.toHaveBeenCalled();
      later(31_000);
      folders.raw = 403;
      await visit();
      expect(await stands()).toMatchObject({
        state: 'google',
        trouble: { kind: 'key' },
      });
      folders.raw = [];
      later(61_000);
      await visit();
      expect(await stands()).toMatchObject({ state: 'empty', trouble: null });
      const lines = logs.mock.calls as unknown[][];
      expect(lines.length).toBeGreaterThan(0);
      expect(JSON.stringify(lines)).not.toMatch(/sEcReT|made-up/);
    });

    it('goes on after a restart, with the same pictures for the same person', async () => {
      folders = { raw: many(0, 80) };
      await sorted('raw');
      const one = await portion(an.cookie);
      await save(an.cookie, one, [{ at: 0, answer: 'best' }]);
      await app.close();
      ({ app, prisma } = await start(KEY));
      await app.listen(0);
      google.mockClear();
      expect(await stands()).toMatchObject({
        state: 'open',
        pictures: 80,
        best: 1,
        helping: 1,
      });
      expect(google).not.toHaveBeenCalled();
      const same = await portion(an.cookie);
      expect([same.id, same.portion[0].answer]).toEqual([one.id, 'best']);
      expect((await portion(ha.cookie)).id).not.toBe(one.id);
      // The first visit has looked into the folder again.
      await read();
      expect(google).toHaveBeenCalledTimes(2);
      expect((await stands()).pictures).toBe(80);
    });

    it('one hidden picture stays away: from the folder, from people, and from a new sorting', async () => {
      folders = { raw: many(0, 60) };
      const { albumId } = await sorted('raw');
      const one = await portion(an.cookie);
      const { driveId } = one.portion[3];
      const hide = (isHidden: boolean) =>
        http(app, admin).post(url('/hide'), { driveId, isHidden }).expect(204);
      const shownIn = async (portions: boolean) => {
        const res = await http(app, an.cookie).get(url(`/${albumId}/files`));
        const view = res.body as FolderViewDto;
        const files = view.show === 'pictures' ? view.files : [];
        const rows = await everyone();
        return [files, ...(portions ? [rows] : [])].map((some) =>
          some.some((file) => file.driveId === driveId),
        );
      };
      const everyone = async () =>
        (await Promise.all([an, ha].map((who) => next(who.cookie)))).flatMap(
          (got) => (got.state === 'portion' ? got.portion : []),
        );
      expect(await shownIn(true)).toEqual([true, true]);
      await hide(true);
      expect(await shownIn(true)).toEqual([false, false]);
      // A late answer does not bring it back, and the next look does not either.
      await save(an.cookie, one, [{ at: one.portion[3].at, answer: 'best' }]);
      later(11 * MIN);
      await visit();
      expect(await list('best')).toEqual([]);
      expect(await stands()).toMatchObject({ pictures: 59 });

      await http(app, admin).delete(url('/sort')).expect(204);
      await begin(albumId);
      await read();
      expect(await stands()).toMatchObject({ pictures: 59 });
      expect(await shownIn(true)).toEqual([false, false]);
      await hide(false);
      expect(await stands()).toMatchObject({ pictures: 60 });
      expect(await shownIn(true)).toEqual([true, true]);
    });

    it('an exact copy of a hidden picture does not take its place', async () => {
      const copy = jpg(900, {
        name: 'Copy of IMG_3.JPG',
        md5Checksum: 'md5-3',
      });
      folders = { raw: [...many(0, 40), copy] };
      const { albumId } = await sorted('raw');
      expect((await stands()).pictures).toBe(40);
      const hide = async (n: number, isHidden: boolean) => {
        const body = { driveId: id(n), isHidden };
        await http(app, admin).post(url('/hide'), body).expect(204);
      };
      const seen = async () => {
        const res = await http(app, an.cookie).get(url(`/${albumId}/files`));
        const view = res.body as FolderViewDto;
        const files = view.show === 'pictures' ? view.files : [];
        return [3, 900].map((n) => files.some((f) => f.driveId === id(n)));
      };
      expect(await seen()).toEqual([true, true]);
      await hide(3, true);
      await read();
      expect(await seen()).toEqual([false, false]);
      // They come back together, and stay.
      await hide(3, false);
      later(11 * MIN);
      await visit();
      expect(await seen()).toEqual([true, true]);
      await hide(3, true);
      await read();
      // Its owner deletes the first one in Google Drive.
      folders.raw = [...many(0, 40).filter((f) => f.id !== id(3)), copy];
      later(11 * MIN);
      await visit();
      expect(await seen()).toEqual([false, false]);
      expect(await stands()).toMatchObject({ pictures: 39 });
      expect(await everything(an.cookie)).toBe('done');
      expect((await list('chosen')).map((p) => p.driveId)).not.toContain(
        id(900),
      );
    });

    it('reads the names of a list once for everybody who asks at the same moment', async () => {
      folders = { raw: [sub('an'), ...many(0, 40)], an: many(40, 80) };
      await sorted('raw');
      await edit({ addAlbumId: await pasted(200, 240) });
      await read();
      await everything(an.cookie, 'best');
      google.mockClear();
      // Google answers once all nine have asked, however busy this computer is.
      const reading = app.get(SortNames);
      const of = reading.of.bind(reading);
      const allAsked = new Promise<void>((done) => {
        let count = 0;
        jest.spyOn(reading, 'of').mockImplementation((asked) => {
          if (++count === 9) done();
          return of(asked);
        });
      });
      google.mockImplementationOnce(async (asked) => {
        await allAsked;
        return answer(asked as URL);
      });
      const names = async (who: string, only = 'best') => {
        const path = url(`/sort/names?only=${only}`);
        const res = await http(app, who).get(path).expect(200);
        return (res.body as SortNamesDto).names;
      };
      const asked = await Promise.all(
        [an, ha, ...admins.slice(-1)].flatMap(({ cookie }) =>
          ['best', 'chosen', 'best'].map((only) => names(cookie, only)),
        ),
      );
      expect(google).toHaveBeenCalledTimes(3);
      for (const some of asked) {
        // Pasted pictures have none.
        expect(some).toHaveLength(80);
        expect(some?.[0]).toEqual({ driveId: id(0), name: 'IMG_0.JPG' });
      }
      expect(await names(admin, 'skipped')).toEqual([]);

      jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      folders.an = 503;
      expect(await names(an.cookie)).toBeNull();
      const { calls } = google.mock;
      expect(calls.map(([one]) => (one as URL).href).join()).not.toMatch(
        /location/,
      );
    });

    it('ends with the show, also in the middle of a look, and leaves no id in the log', async () => {
      const printed = ['log', 'warn', 'error'] as const;
      const logs = printed.map((level) =>
        jest.spyOn(Logger.prototype, level).mockImplementation(),
      );
      folders = { raw: [sub('shut'), ...many(0, 80)], shut: 404 };
      delay = 40;
      await begin(await shared('raw'));
      const { running } = app.get(SortLooks).of(show.id)!;
      const boss = await joinAsAdmin();
      await http(app, boss).delete(`/api/spaces/${show.id}`).expect(204);
      await running;
      const inShow = { where: { spaceId: show.id } };
      expect(await prisma.pictureSort.count(inShow)).toBe(0);
      expect(await prisma.picturePortion.count(inShow)).toBe(0);
      expect(app.get(SortLooks).of(show.id)).toBeUndefined();
      for (const path of ['/sort', '/sort/pictures', '/sort/names'])
        await http(app, an.cookie).get(url(path)).expect(404);
      await http(app, an.cookie).post(url('/sort/next'), {}).expect(404);
      const lines = logs.flatMap((log) => log.mock.calls as unknown[][]);
      expect(JSON.stringify(lines)).not.toMatch(/made-up|sEcReT/);
    });
  });
});
