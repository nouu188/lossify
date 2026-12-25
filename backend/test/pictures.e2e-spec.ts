import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { UndoMemory } from '../src/common/undo-memory';
import { ENV, loadEnv } from '../src/config/env';
import type { Env } from '../src/config/env';
import { LIMITS } from '../src/contracts/api';
import type {
  FolderViewDto,
  PictureAlbumDto,
  PicturesChangedDto,
  ProblemDto,
  ShowPicturesDto,
} from '../src/contracts/api';
import type { PrismaService } from '../src/database/prisma.service';
import type { Space } from '../src/generated/prisma/client';
import { FETCH } from '../src/modules/music/outbound.client';
import type { Fetch } from '../src/modules/music/outbound.client';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, loginAs, TEST_ORIGIN } from './helpers/http';
import { createTestApp } from './helpers/test-app';

/** Ids that nobody has. */
const id = (name: string) => `made-up-picture-${name}`;
const file = (name: string, key?: string) =>
  `https://drive.google.com/file/d/${id(name)}/view${key ? `?resourcekey=${key}` : ''}`;
const folder = (name: string, key?: string) =>
  `https://drive.google.com/drive/folders/${id(name)}${key ? `?resourcekey=${key}` : ''}`;
const ref = (name: string, resourceKey: string | null = null) => ({
  driveId: id(name),
  resourceKey,
});

// The show is a week ago: pictures come after it. Every test has a show of its own. Nothing here reaches Google.
describe('pictures of a show (e2e)', () => {
  const google = jest.fn<Promise<Response>, Parameters<Fetch>>();
  const start = (settings: Partial<Env> = {}) =>
    createTestApp((builder) =>
      builder
        .overrideProvider(ENV)
        .useValue({ ...loadEnv(), ...settings } satisfies Env)
        .overrideProvider(FETCH)
        .useValue(google),
    );
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let clubId: string;
  let adminId: string;
  let otherId: string;
  let memberId: string;
  let admin: string;
  let other: string;
  let member: string;
  /** In the club, and in none of the shows here: a member, and an admin of the club. */
  let outside: string;
  let boss: string;
  let show: Space;

  beforeAll(async () => {
    ({ app, prisma, hub } = await start());
    await app.listen(0);
    await resetDb(prisma);
    clubId = (await createClub(prisma)).id;
    const join = async (email: string, role?: 'admin') =>
      (await addPerson(prisma, clubId, { email, role })).member.id;
    adminId = await join('an@lossify.local');
    otherId = await join('binh@lossify.local');
    admin = await loginAs(app, 'an@lossify.local');
    other = await loginAs(app, 'binh@lossify.local');
    memberId = await join('chi@lossify.local');
    member = await loginAs(app, 'chi@lossify.local');
    await join('dung@lossify.local');
    outside = await loginAs(app, 'dung@lossify.local');
    await join('boss@lossify.local', 'admin');
    boss = await loginAs(app, 'boss@lossify.local');
  });
  beforeEach(async () => {
    show = await createShow(prisma, clubId, {
      eventAt: new Date(Date.now() - 7 * 86_400_000),
      admins: [adminId, otherId],
      members: [memberId],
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
  const add = (body: object, who = admin) => http(app, who).post(url(), body);
  const added = async (body: object, who = admin) => {
    const res = await add(body, who).expect(201);
    return res.body as PicturesChangedDto;
  };
  const taken = async (album: PictureAlbumDto, name: string) => {
    const res = await http(app, admin)
      .post(url(`/${album.id}/remove`), { driveId: id(name) })
      .expect(200);
    return res.body as PicturesChangedDto;
  };
  const undo = (undoId: string, who = admin) =>
    http(app, who).post(url('/undo'), { undoId });
  const albums = async () => {
    const res = await http(app, admin).get(url()).expect(200);
    return (res.body as ShowPicturesDto).albums;
  };
  const history = async () => {
    const lines = await prisma.clubEvent.findMany({
      where: { spaceId: show.id },
      orderBy: { createdAt: 'asc' },
    });
    return lines.map(({ kind, subject }) => [kind, subject]);
  };
  const refused = (body: unknown) => {
    const { reason, errors = [] } = body as ProblemDto;
    return [reason, ...errors.map((error) => [error.path, error.reason])];
  };

  it('makes an album of each folder and one of all single pictures, the first link on top', async () => {
    const { albums: made } = await added({
      links: [file('a'), folder('f'), file('b', 'k'), file('a')],
      names: ['Poster', ''],
    });
    expect(made).toMatchObject([
      { name: 'Poster', folder: null, files: [ref('a'), ref('b', 'k')] },
      { name: '', folder: ref('f'), files: [] },
    ]);
    expect(await albums()).toEqual(made);
    expect(await history()).toEqual([['pictures-added', show.name]]);

    const [newer] = (await added({ links: [folder('g')] })).albums;
    expect((await albums()).map((album) => album.id)).toEqual([
      newer.id,
      ...made.map((album) => album.id),
    ]);
    // One line for whatever somebody adds within ten minutes.
    expect(await history()).toHaveLength(1);
  });

  it('puts more pictures into an album, and folders beside it', async () => {
    const [album] = (await added({ links: [file('a')] })).albums;
    const more = { links: [file('a'), folder('f'), file('b')] };
    const { albums: changed } = await added({ ...more, albumId: album.id });
    expect(changed).toHaveLength(2);
    expect(changed.find((one) => one.id === album.id)?.files).toEqual([
      ref('a'),
      ref('b'),
    ]);
    const shared = changed.find((one) => one.folder)!;
    for (const albumId of [shared.id, randomUUID()]) {
      const res = await add({ links: [file('c')], albumId }).expect(404);
      expect(refused(res.body)).toEqual(['album/gone']);
    }
  });

  it('refuses what is here already, and takes a key that is new', async () => {
    const { albums: made } = await added({ links: [folder('f'), file('a')] });
    const single = made.find((album) => !album.folder)!;
    for (const body of [
      { links: [folder('f')] },
      { links: [file('a')], albumId: single.id },
    ]) {
      const res = await add(body).expect(409);
      expect(refused(res.body)).toEqual(['picture/known']);
    }
    const [shared] = (await added({ links: [folder('f', 'k')] })).albums;
    expect(shared).toEqual({
      ...made.find((album) => album.folder),
      folder: ref('f', 'k'),
    });
    expect(await albums()).toHaveLength(2);
  });

  it('two people who paste the same folder at once get one album', async () => {
    const both = await Promise.all(
      [admin, other].map((who) => add({ links: [folder('f')] }, who)),
    );
    expect(both.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await albums()).toHaveLength(1);
  });

  it('one wrong link refuses all of them and says which', async () => {
    const links = [
      file('a'),
      'https://photos.app.goo.gl/abc',
      'https://example.com',
      `https://drive.google.com@example.com/file/d/${id('a')}`,
    ];
    const res = await add({ links }).expect(422);
    expect(refused(res.body)).toEqual([
      'check-fields',
      ['body.links.1', 'link/google-photos'],
      ['body.links.2', 'link/not-drive'],
      ['body.links.3', 'link/hidden'],
    ]);
    expect(refused((await add({ links: [] }).expect(422)).body)).toEqual([
      'check-fields',
      ['body.links', 'picture/none'],
    ]);
    expect(await albums()).toEqual([]);
    expect(await history()).toEqual([]);
  });

  it('keeps the limits, and changes nothing beyond them', async () => {
    const many = (n: number, link: (name: string) => string) =>
      Array.from({ length: n }, (_, i) => link(`n${i}`));
    const [full] = (await added({ links: many(LIMITS.picturesPerAlbum, file) }))
      .albums;
    const over = await add({ links: [file('x')], albumId: full.id });
    expect([over.status, refused(over.body)]).toEqual([409, ['picture/max']]);
    const pasted = many(LIMITS.picturesPerAlbum + 1, file);
    await add({ links: pasted }).expect(422);

    const folders = many(LIMITS.albumsPerShow, folder);
    const tooMany = await add({ links: folders });
    expect([tooMany.status, refused(tooMany.body)]).toEqual([
      409,
      ['album/max'],
    ]);
    expect(await albums()).toHaveLength(1);
    await added({ links: folders.slice(1) });
    expect(await albums()).toHaveLength(LIMITS.albumsPerShow);
  });

  it('names an album without a line in the history', async () => {
    const [album] = (await added({ links: [folder('f')] })).albums;
    const publish = jest.spyOn(hub, 'publish');
    const name = (value: string) =>
      http(app, admin)
        .patch(url(`/${album.id}`), { name: value })
        .expect(200);
    expect((await name(' Đêm diễn ')).body).toEqual({
      ...album,
      name: 'Đêm diễn',
    });
    await name('Đêm diễn');
    expect(publish).toHaveBeenCalledTimes(1);
    expect(await history()).toHaveLength(1);
  });

  it('brings an album back with its id, name and place', async () => {
    await added({ links: [folder('f'), file('a')], names: ['Ảnh', 'Poster'] });
    await added({ links: [folder('g')] });
    const before = await albums();
    for (const album of before) {
      const res = await http(app, admin)
        .delete(url(`/${album.id}`))
        .expect(200);
      const { albums: left, undoId } = res.body as PicturesChangedDto;
      expect(left).toEqual([]);
      expect(await albums()).toHaveLength(before.length - 1);
      await undo(undoId).expect(204);
      expect(await albums()).toEqual(before);
      // It works once.
      expect(refused((await undo(undoId).expect(404)).body)).toEqual([
        'too-late-to-undo',
      ]);
    }
  });

  it('brings single pictures back in any order, and the album that went with the last one', async () => {
    const links = [file('a'), file('b')];
    const [album] = (await added({ links, names: ['Poster'] })).albums;
    const first = await taken(album, 'a');
    expect(first.albums).toEqual([{ ...album, files: [ref('b')] }]);
    const last = await taken(album, 'b');
    expect([last.albums, await albums()]).toEqual([[], []]);
    await undo(first.undoId).expect(204);
    await undo(last.undoId).expect(204);
    expect(await albums()).toEqual([album]);

    const gone = http(app, admin).post(url(`/${album.id}/remove`), {
      driveId: id('c'),
    });
    expect(refused((await gone.expect(404)).body)).toEqual(['picture/gone']);
  });

  it('an undo leaves alone what somebody added since', async () => {
    const start = await added({ links: [file('a')] });
    const [{ id: albumId }] = start.albums;
    await added({ links: [file('b')], albumId }, other);
    await undo(start.undoId).expect(204);
    expect((await albums()).map((album) => album.files)).toEqual([[ref('b')]]);

    const shared = await added({ links: [folder('f')] });
    const removed = await http(app, admin)
      .delete(url(`/${shared.albums[0].id}`))
      .expect(200);
    const [again] = (await added({ links: [folder('f')] }, other)).albums;
    const { undoId } = removed.body as PicturesChangedDto;
    const res = await undo(undoId).expect(409);
    expect(refused(res.body)).toEqual(['picture/known']);
    expect((await albums())[0]).toEqual(again);
  });

  it('an undo is only for whoever made the change, and only while they run the show', async () => {
    const { undoId } = await added({ links: [file('a')] });
    await undo(undoId, other).expect(404);
    const mine = {
      where: { spaceId_memberId: { spaceId: show.id, memberId: adminId } },
    };
    await prisma.spaceMember.update({ ...mine, data: { role: 'member' } });
    await undo(undoId).expect(403);
    await prisma.spaceMember.delete(mine);
    await undo(undoId).expect(404);
    expect(await prisma.pictureAlbum.count()).toBeGreaterThan(0);
  });

  it('an undo ends with the show, and with the person in it', async () => {
    const undos = app.get(UndoMemory);
    const size = undos.size;
    const { undoId } = await added({ links: [file('a')] }, other);
    const mine = await added({ links: [file('b')] });
    expect(undos.size).toBe(size + 2);
    const person = `/api/spaces/${show.id}/members`;
    await http(app, admin).delete(`${person}/${otherId}`).expect(200);
    // They lose the page at once. The undo does not come back with them.
    await http(app, other).get(url()).expect(404);
    await undo(undoId, other).expect(404);
    await prisma.spaceMember.create({
      data: { spaceId: show.id, memberId: otherId, role: 'admin' },
    });
    const late = await undo(undoId, other).expect(404);
    expect(refused(late.body)).toEqual(['too-late-to-undo']);

    await http(app, boss).delete(`/api/spaces/${show.id}`).expect(204);
    const inShow = { where: { spaceId: show.id } };
    expect(await prisma.pictureAlbum.count(inShow)).toBe(0);
    await undo(mine.undoId).expect(404);
    expect(await prisma.pictureAlbum.count(inShow)).toBe(0);
    expect(undos.size).toBe(size);
  });

  it('an undo keeps the limits as well', async () => {
    const folders = Array.from({ length: LIMITS.albumsPerShow }, (_, i) =>
      folder(`n${i}`),
    );
    const { albums: made } = await added({ links: folders });
    const removed = await http(app, admin)
      .delete(url(`/${made[0].id}`))
      .expect(200);
    const more = await added({ links: [folder('one-more')] }, other);
    const { undoId } = removed.body as PicturesChangedDto;
    const full = await undo(undoId);
    expect([full.status, refused(full.body)]).toEqual([409, ['album/max']]);
    expect(await albums()).toHaveLength(LIMITS.albumsPerShow);

    // The answer says how to make room. After that the same undo works.
    await http(app, other)
      .delete(url(`/${more.albums[0].id}`))
      .expect(200);
    await undo(undoId).expect(204);
    expect(await albums()).toEqual(made);
    await undo(undoId).expect(404);
  });

  it('an undo of a new key puts the old one back', async () => {
    const links = [folder('f'), file('a')];
    const { albums: made } = await added({ links });
    const { id: albumId } = made.find((album) => !album.folder)!;
    const keys = { links: [folder('f', 'k'), file('a', 'k')], albumId };
    const { albums: changed, undoId } = await added(keys);
    expect(changed.map((album) => album.folder ?? album.files[0])).toEqual([
      ref('f', 'k'),
      ref('a', 'k'),
    ]);
    await undo(undoId).expect(204);
    expect(await albums()).toEqual(made);
    // The history says what happened, so taking something back is a line of its own.
    expect(await history()).toEqual([
      ['pictures-added', show.name],
      ['pictures-removed', show.name],
    ]);
  });

  it('of two who do the same at once, one changes something', async () => {
    const [album] = (await added({ links: [file('a'), file('b')] })).albums;
    const both = async (
      ask: (who: string) => PromiseLike<{ status: number }>,
    ) =>
      (await Promise.all([admin, other].map(ask)))
        .map((res) => res.status)
        .sort();
    const body = { driveId: id('a') };
    const path = url(`/${album.id}`);
    expect(
      await both((who) => http(app, who).post(`${path}/remove`, body)),
    ).toEqual([200, 404]);
    expect(await albums()).toEqual([{ ...album, files: [ref('b')] }]);
    expect(await both((who) => http(app, who).delete(path))).toEqual([
      200, 404,
    ]);
    expect(await albums()).toEqual([]);

    const { undoId } = await added({ links: [file('c')] });
    expect(await both(() => undo(undoId))).toEqual([204, 404]);
    expect(await albums()).toEqual([]);
  });

  it('taking off and undoing always work, also after many lines in the history', async () => {
    const { albums: made, undoId } = await added({ links: [file('a')] });
    const { userId } = await prisma.member.findUniqueOrThrow({
      where: { id: adminId },
    });
    const line = { workspaceId: clubId, kind: 'show-changed', actorName: 'An' };
    const data = Array.from({ length: 400 }, () => ({
      ...line,
      actorId: userId,
      subject: 'Many lines',
    }));
    await prisma.clubEvent.createMany({ data });
    // Longer ago than what goes into one line.
    await prisma.clubEvent.updateMany({
      where: { spaceId: show.id },
      data: { createdAt: new Date(Date.now() - 3_600_000) },
    });
    const more = await add({ links: [file('b')] }).expect(409);
    expect(refused(more.body)).toEqual(['changed-a-lot']);
    const removed = await http(app, admin)
      .delete(url(`/${made[0].id}`))
      .expect(200);
    await undo((removed.body as PicturesChangedDto).undoId).expect(204);
    await undo(undoId).expect(204);
    expect(await albums()).toEqual([]);
  });

  it('tells the show with every change, and no id of a picture', async () => {
    const publish = jest.spyOn(hub, 'publish');
    const { albums: made, undoId } = await added({ links: [file('a')] });
    await taken(made[0], 'a');
    await undo(undoId).expect(204);
    // It was gone already: the undo of adding it changes nothing, and nobody hears of it.
    expect(publish).toHaveBeenCalledTimes(2);
    for (const [event] of publish.mock.calls)
      expect(event).toEqual({
        workspaceId: clubId,
        spaceId: show.id,
        entity: 'pictures',
        action: 'changed',
        origin: undefined,
      });
  });

  it('is heard by the people of the show and club admins, and by nobody else', async () => {
    const { id: elsewhere } = await createClub(prisma, 'Other club');
    await addPerson(prisma, elsewhere, { email: 'far@lossify.local' });
    const far = await loginAs(app, 'far@lossify.local');
    const { port } = app.getHttpServer().address() as AddressInfo;
    const stop = new AbortController();
    /** What the page of this person hears until something comes that is for everybody in the club. */
    const listen = async (cookie: string, workspaceId = clubId) => {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/events?workspaceId=${workspaceId}`,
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
    const inShow = await Promise.all(
      [admin, member, boss].map((c) => listen(c)),
    );
    const others = [await listen(outside), await listen(far, elsewhere)];

    await added({ links: [file('a')], names: ['Poster'] });
    for (const workspaceId of [clubId, elsewhere])
      hub.publish({ workspaceId, entity: 'workspace', action: 'updated' });
    for (const heard of inShow) {
      const text = await heard();
      expect(text).toContain(`"spaceId":"${show.id}","entity":"pictures"`);
      expect(text).not.toMatch(/made-up|Poster/);
    }
    for (const heard of others) expect(await heard()).not.toContain('pictures');
    stop.abort();
  });

  it('stands on no other page: no id, name or number', async () => {
    const names = ['Tên của album'];
    await added({ links: [file('a'), folder('f')], names });
    const club = `/api/workspaces/${clubId}`;
    for (const path of [
      '/api/me',
      `${club}/spaces`,
      `${club}/home`,
      `${club}/overview`,
      `${club}/stats`,
      `${club}/history`,
      `/api/spaces/${show.id}`,
      `/api/spaces/${show.id}/members`,
      `/api/spaces/${show.id}/songs`,
    ])
      for (const who of [admin, boss]) {
        const { text, status } = await http(app, who).get(path);
        expect(text).not.toMatch(/made-up|Tên của album|album/i);
        // What is no page of a show admin says so.
        expect([200, 403]).toContain(status);
      }
    const lines = await http(app, boss).get(`${club}/history`).expect(200);
    expect(lines.text).toContain('"kind":"pictures-added"');
    expect(lines.text).toContain(show.name);
  });

  it('without a key a folder shows in the view of Google', async () => {
    const { albums: made } = await added({ links: [folder('f'), file('a')] });
    const res = await http(app, admin).get(url()).expect(200);
    expect((res.body as ShowPicturesDto).listsFolders).toBe(false);
    for (const album of made) {
      const files = http(app, admin).get(url(`/${album.id}/files`));
      if (album.folder)
        expect((await files.expect(200)).body as FolderViewDto).toEqual({
          show: 'google',
        });
      else
        expect(refused((await files.expect(404)).body)).toEqual(['album/gone']);
    }
  });

  describe('with a key', () => {
    const KEY = 'sEcReT-of-the-server';
    const printed = ['log', 'warn', 'error'] as const;
    let keyed: NestExpressApplication;
    let logs: jest.SpyInstance[];

    // A server of its own each time: it remembers when Google was in trouble.
    beforeEach(async () => {
      ({ app: keyed } = await start({ GOOGLE_DRIVE_API_KEY: KEY }));
      logs = printed.map((level) =>
        jest.spyOn(Logger.prototype, level).mockImplementation(),
      );
    });
    afterEach(async () => {
      google.mockReset();
      await keyed.close();
    });

    const FOLDER = 'application/vnd.google-apps.folder';
    const holds = (files: object[]) =>
      google.mockImplementation((url) => {
        const isList = (url as URL).pathname.endsWith('/files');
        return Promise.resolve(
          Response.json(
            isList ? { files } : { name: 'Tổng duyệt', mimeType: FOLDER },
          ),
        );
      });
    const answers = (status: number) =>
      google.mockImplementation(() =>
        Promise.resolve(new Response(KEY, { status })),
      );
    /** Like fetch, it ends with the signal. */
    const isSilent = () =>
      google.mockImplementation(
        (_url, init) =>
          new Promise((_, fail) => {
            const signal = init!.signal!;
            signal.addEventListener('abort', () =>
              fail(signal.reason as Error),
            );
          }),
      );
    const look = async (album: PictureAlbumDto, who = member, query = '') => {
      const path = url(`/${album.id}/files${query}`);
      const res = await http(keyed, who).get(path).expect(200);
      expect(res.text).not.toContain(KEY);
      return res.body as FolderViewDto;
    };
    const theFolder = async (name: string, key?: string) =>
      (await added({ links: [folder(name, key)] })).albums[0];

    it('lists the folder of the album, and asks Google about nothing else', async () => {
      const album = await theFolder('f', 'k');
      holds([{ id: id('p'), name: 'IMG_1.JPG', mimeType: 'image/jpeg' }]);
      const res = await http(keyed, member).get(url()).expect(200);
      expect((res.body as ShowPicturesDto).listsFolders).toBe(true);
      expect(google).not.toHaveBeenCalled();

      const more = `?driveId=${id('x')}&folderId=${id('x')}&pageToken=x&q=x`;
      expect(await look(album, member, more)).toEqual({
        show: 'pictures',
        name: 'Tổng duyệt',
        files: [{ ...ref('p'), name: 'IMG_1.JPG', type: 'image' }],
        folders: [],
        more: false,
      });
      const [first, second] = google.mock.calls.map(([asked, init]) => {
        const { origin, pathname, searchParams } = asked as URL;
        expect(origin).toBe('https://www.googleapis.com');
        expect(String(asked as URL)).not.toMatch(/made-up-picture-x|sEcReT/);
        expect(searchParams.has('pageToken')).toBe(false);
        const headers = new Headers(init?.headers);
        expect(headers.get('x-goog-api-key')).toBe(KEY);
        expect(headers.get('x-goog-drive-resource-keys')).toBe(`${id('f')}/k`);
        // Nothing says who looks.
        expect([...headers.keys()].sort()).toEqual([
          'accept',
          'user-agent',
          'x-goog-api-key',
          'x-goog-drive-resource-keys',
        ]);
        return pathname;
      });
      expect([first, second]).toEqual([
        `/drive/v3/files/${id('f')}`,
        '/drive/v3/files',
      ]);
      expect(google).toHaveBeenCalledTimes(2);
    });

    it('asks nothing for somebody who may not see the show, or for an album of single pictures', async () => {
      const album = await theFolder('f');
      const [single] = (await added({ links: [file('a')] })).albums;
      const far = await createShow(prisma, clubId, { admins: [adminId] });
      const files = (path: string, who: string) =>
        http(keyed, who).get(path).expect(404);
      await files(url(`/${single.id}/files`), admin);
      await files(url(`/${album.id}/files`), outside);
      // The album of another show, also for somebody who runs both.
      await files(`/api/spaces/${far.id}/pictures/${album.id}/files`, admin);
      await files(`/api/spaces/${far.id}/pictures/${album.id}/files`, member);
      await http(app, admin)
        .delete(url(`/${album.id}`))
        .expect(200);
      await files(url(`/${album.id}/files`), member);
      expect(google).not.toHaveBeenCalled();
    });

    it('says that a folder is closed, and shows the view of Google when the key is refused', async () => {
      const album = await theFolder('f');
      answers(404);
      expect(await look(album)).toEqual({ show: 'closed' });
      answers(403);
      expect(await look(album)).toEqual({ show: 'google' });
      expect(await look(album)).toEqual({ show: 'google' });
      expect(google).toHaveBeenCalledTimes(3);

      // For whoever runs the server, once, and without the key or the folder.
      const lines = logs.flatMap((log) => log.mock.calls as unknown[][]);
      expect(lines.filter(([line]) => /check/.test(String(line)))).toEqual([
        [
          'www.googleapis.com answered 403: check GOOGLE_DRIVE_API_KEY, or it was asked too often (README, "Pictures from Google Drive")',
        ],
      ]);
      expect(JSON.stringify(lines)).not.toMatch(/sEcReT|made-up/);
    });

    it('is not held up by folders that Google does not answer for', async () => {
      const slow = [await theFolder('f'), await theFolder('g')];
      isSilent();
      const waiting = Promise.all(slow.map((album) => look(album)));
      await new Promise((done) => setTimeout(done, 100));
      const since = performance.now();
      await http(keyed, member).get(url()).expect(200);
      expect(performance.now() - since).toBeLessThan(1_000);
      expect(await waiting).toEqual([{ show: 'google' }, { show: 'google' }]);
      expect(performance.now() - since).toBeLessThan(6_000);

      // A minute of rest, for every folder and everybody.
      google.mockClear();
      holds([]);
      expect(await look(slow[0], admin)).toEqual({ show: 'google' });
      expect(google).not.toHaveBeenCalled();
      const now = Date.now();
      jest.spyOn(Date, 'now').mockReturnValue(now + 61_000);
      expect(await look(slow[0])).toMatchObject({
        show: 'pictures',
        files: [],
      });
    });

    it('looks into folders 120 times a minute for one person', async () => {
      const album = await theFolder('f');
      holds([]);
      const path = url(`/${album.id}/files`);
      const statuses: number[] = [];
      for (let i = 0; i < 121; i++)
        statuses.push((await http(keyed, member).get(path)).status);
      expect(statuses.filter((status) => status === 200)).toHaveLength(120);
      expect(statuses.at(-1)).toBe(429);
      await look(album, admin);
    });
  });
});
