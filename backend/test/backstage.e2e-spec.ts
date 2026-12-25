import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { IncomingMessage, request as open } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SILENT_MS } from '../src/common/http-middleware';
import { ENV } from '../src/config/env';
import type { Env } from '../src/config/env';
import { BACKSTAGE } from '../src/contracts/constants';
import type {
  BackstageDto,
  HomeDto,
  MemberImpactDto,
  ProblemDto,
  TakeBackResultDto,
  WorkspaceDto,
} from '../src/contracts/api';
import { DAY, HOUR, MINUTE, zonedParts } from '../src/contracts/logic';
import { PICTURES } from '../src/database/online/own-tables';
import type { PrismaService } from '../src/database/prisma.service';
import type { Member, Prisma, Space } from '../src/generated/prisma/client';
import {
  BackstageService,
  NEWS_EVERY,
} from '../src/modules/backstage/backstage.service';
import { PictureStore } from '../src/modules/backstage/picture-store';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { TEST_ORIGIN, http, loginAs } from './helpers/http';
import { A_PICTURE, aBackstagePicture, storedFiles } from './helpers/pictures';
import { createTestApp } from './helpers/test-app';

const WHO = ['an', 'binh', 'lead', 'next', 'outside', 'boss'] as const;
type Who = (typeof WHO)[number];

/*
 * An and Bình are in the show, Lead runs it, Boss is an admin of the club. Next runs another show, and Outside is in the
 * club and in none. What each kind of person gets from each route is in access.e2e-spec.ts.
 */
describe('backstage pictures (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let service: BackstageService;
  let files: PictureStore;
  let env: Env;
  let base: string;
  let clubId: string;
  let member: Record<Who, Member>;
  let cookie: Record<Who, string>;
  /** In ten days, at "Hội trường A". */
  let show: Space;

  const inDays = (days: number) => new Date(Date.now() + days * DAY);

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    await app.listen(0);
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    service = app.get(BackstageService);
    files = app.get(PictureStore);
    env = app.get(ENV);
  });
  beforeEach(async () => {
    await resetDb(prisma);
    clubId = (await createClub(prisma)).id;
    const people = await Promise.all(
      WHO.map(async (who) => {
        const email = `${who}@lossify.local`;
        const role = who === 'boss' ? 'admin' : 'member';
        const person = await addPerson(prisma, clubId, { email, role });
        return [who, person.member, await loginAs(app, email)] as const;
      }),
    );
    member = Object.fromEntries(people.map(([who, m]) => [who, m])) as never;
    cookie = Object.fromEntries(people.map(([who, , c]) => [who, c])) as never;
    show = await createShow(prisma, clubId, {
      eventAt: inDays(10),
      admins: [member.lead.id],
      members: [member.an.id, member.binh.id],
    });
    await change({ venue: 'Hội trường A', createdAt: inDays(-20) });
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    env.PICTURES_MAX_MB = 5_000;
    env.SENT_MAX_MB = 0;
    // The files of the test go as well.
    await resetDb(prisma);
    await service.sweep(Date.now() + HOUR);
    expect(await stored()).toEqual([]);
  });
  afterAll(() => app.close());

  const change = async (data: Prisma.SpaceUpdateInput, id = show.id) => {
    const changed = await prisma.space.update({ where: { id }, data });
    if (id === show.id) show = changed;
  };
  const stored = () => storedFiles(files, prisma);
  /** The bytes are gone and the row is there. The server itself does not do that. */
  const lose = async (id: string) => {
    const { fileId } = (await find(id))!;
    if (!prisma.online) return files.remove(fileId);
    const sql = `DELETE FROM "${PICTURES}" WHERE id = ?`;
    await prisma.online.put([{ sql, args: [fileId] }]);
  };
  const table = () => prisma.backstagePicture;
  const find = (id: string) => table().findUnique({ where: { id } });
  const url = (path = '', at = show) =>
    `/api/spaces/${at.id}/backstage${path && `/${path}`}`;
  const put = (
    who: Who,
    id: string = randomUUID(),
    form = aBackstagePicture(),
    at = show,
  ) =>
    fetch(base + url(id, at), {
      method: 'PUT',
      headers: { Origin: TEST_ORIGIN, Cookie: cookie[who] },
      body: form,
    });
  const sent = async (...args: Parameters<typeof put>) => {
    const res = await put(...args);
    expect(res.status).toBe(200);
    return ((await res.json()) as { isThere: boolean }).isThere;
  };
  const add = async (
    who: Who,
    fields: Record<string, string> = {},
    at = show,
  ) => {
    const id = randomUUID();
    expect(await sent(who, id, aBackstagePicture(fields), at)).toBe(true);
    return id;
  };
  const refused = async (res: Response) => {
    const { reason, errors } = (await res.json()) as ProblemDto;
    return [res.status, errors?.[0].reason ?? reason];
  };
  const list = async (who: Who, at = show) => {
    const res = await http(app, cookie[who]).get(url('', at)).expect(200);
    return res.body as BackstageDto;
  };
  const sees = async (who: Who) =>
    (await list(who)).pictures.map((picture) => picture.id);
  const remove = (who: Who, id: string, at = show) =>
    http(app, cookie[who]).delete(url(id, at));
  const restore = (who: Who, id: string) =>
    http(app, cookie[who]).post(url(`${id}/restore`));
  const keep = (who: Who, id: string, isKept = true, at = show) =>
    http(app, cookie[who]).post(url(`${id}/keep`, at), { isKept });
  const look = (who: Who, id: string, at = show) =>
    http(app, cookie[who]).get(url(`${id}/picture`, at));
  const whyNot = (res: { status: number; body: unknown }) => [
    res.status,
    (res.body as ProblemDto).reason,
  ];
  /** Rows without files, for what depends on their number. Two days old, so none is of today. */
  const rows = async (
    count: number,
    more: Partial<Prisma.BackstagePictureCreateManyInput> = {},
  ) => {
    const made = Array.from({ length: count }, () => ({
      id: randomUUID(),
      fileId: randomUUID(),
      spaceId: show.id,
      memberId: member.binh.id,
      width: 36,
      height: 64,
      bytes: 1,
      takenAt: inDays(-2),
      createdAt: inDays(-2),
      ...more,
    }));
    await table().createMany({ data: made });
    return made.map((row) => row.id);
  };
  /** While the files of the next picture are written, something else happens. */
  const meanwhile = (what: () => Promise<unknown>) => {
    const write = files.write.bind(files);
    jest.spyOn(files, 'write').mockImplementationOnce(async (...args) => {
      await write(...args);
      await what();
    });
  };

  describe('a picture', () => {
    it('is there for everybody in the show at once, with who took it and nothing else about them', async () => {
      const id = await add('an', { note: '  Dây ở\nthùng \u202e2 ' });
      const { pictures, names } = await list('binh');
      expect(pictures).toEqual([
        {
          id,
          by: member.an.id,
          note: 'Dây ở thùng 2',
          width: 36,
          height: 64,
          takenAt: expect.any(String) as string,
          addedAt: expect.any(String) as string,
          isKept: false,
        },
      ]);
      expect(names).toEqual({ [member.an.id]: 'an' });
    });

    it('is a private file that the browser asks for each time', async () => {
      const id = await add('an');
      const res = await look('binh', id).expect(200);
      expect(res.body).toEqual(A_PICTURE);
      expect(res.headers).toMatchObject({
        'content-type': 'image/jpeg',
        'content-disposition': 'inline',
        'cache-control': 'private, no-cache',
        'x-content-type-options': 'nosniff',
        'cross-origin-resource-policy': 'same-origin',
        'content-security-policy': expect.stringContaining(
          "default-src 'none'",
        ) as string,
      });
      const again = () => look('binh', id).set('If-None-Match', `"${id}"`);
      await again().expect(304);
      await http(app, cookie.binh)
        .get(url(`${id}/huge`))
        .expect(404);

      await prisma.spaceMember.deleteMany({
        where: { memberId: member.binh.id },
      });
      await again().expect(404);
    });

    it('whose file is lost leaves nothing in the browser that would stay', async () => {
      const id = await add('an');
      await lose(id);
      const res = await look('binh', id).expect(404);
      expect(res.headers.etag).not.toBe(`"${id}"`);
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('was taken between the beginning of the show and now, whatever the phone says', async () => {
      const takenAt = async (time?: string) => {
        const id = await add('an', time ? { takenAt: time } : {});
        return (await find(id))!.takenAt.getTime();
      };
      const hourAgo = new Date(Date.now() - HOUR);
      expect(await takenAt(hourAgo.toISOString())).toBe(hourAgo.getTime());
      expect(await takenAt('1999-01-01T00:00:00Z')).toBe(
        show.createdAt.getTime(),
      );
      for (const wrong of ['2099-01-01T00:00:00Z', 'yesterday', undefined])
        expect(Math.abs(Date.now() - (await takenAt(wrong)))).toBeLessThan(
          5_000,
        );
    });

    it('is refused when it is none, too large or comes from elsewhere, and leaves no file', async () => {
      const wrong = async (...form: Parameters<typeof aBackstagePicture>) =>
        refused(await put('an', undefined, aBackstagePicture(...form)));
      const NONE = [422, 'backstage/not-a-picture'];
      const svg = Buffer.from('<svg onload="alert(1)"/>');
      expect(await wrong({}, { picture: svg })).toEqual(NONE);
      expect(await wrong({}, { small: svg })).toEqual(NONE);
      expect(await wrong({}, { small: null })).toEqual(NONE);
      const heavy = (bytes: number) =>
        Buffer.concat([A_PICTURE, Buffer.alloc(bytes)]);
      expect(await wrong({}, { small: heavy(BACKSTAGE.smallBytes) })).toEqual(
        NONE,
      );
      expect(
        await wrong({}, { picture: heavy(BACKSTAGE.pictureBytes) }),
      ).toEqual([413, 'backstage/not-a-picture']);
      expect(await wrong({ note: 'a'.repeat(91) })).toEqual([
        422,
        'field/too-long',
      ]);
      expect((await wrong({ isKept: 'maybe' }))[0]).toBe(422);
      expect(await wrong({ a: '1', b: '2', c: '3', d: '4' })).toEqual([
        400,
        'unreadable',
      ]);

      const more = aBackstagePicture();
      more.append('evil', new Blob(['x']), '../../x');
      expect((await put('an', undefined, more)).status).toBe(400);
      expect((await put('an', '..%2f..%2fx')).status).toBe(404);
      const json = await http(app, cookie.an).put(url(randomUUID()), {});
      expect(json.status).toBe(422);
      const foreign = await fetch(base + url(randomUUID()), {
        method: 'PUT',
        headers: { Origin: 'https://evil.example', Cookie: cookie.an },
        body: aBackstagePicture(),
      });
      expect(foreign.status).toBe(403);
      expect(await stored()).toEqual([]);
    });

    it('waits for the next month once this server has sent what it may, and so do the ones that are there', async () => {
      const id = await add('an');
      // Everything before this counts.
      env.SENT_MAX_MB = 0.001;
      const [status, reason] = await refused(await put('an'));
      expect([status, reason]).toEqual([503, 'pictures/paused']);
      expect(await stored()).toHaveLength(2);
      const { pictures, mayAdd, paused } = await list('an');
      expect(pictures).toHaveLength(1);
      expect([mayAdd, paused?.what]).toEqual([false, 'all']);
      const small = await http(app, cookie.an).get(url(`${id}/small`));
      expect(small.status).toBe(503);
      expect(Number(small.headers['retry-after'])).toBeGreaterThan(3);
      // Deleting one helps.
      await remove('an', id).expect(204);

      env.SENT_MAX_MB = 0;
      expect((await put('an')).status).toBe(200);
      expect((await list('an')).mayAdd).toBe(true);
    });

    it('that is sent twice is one picture, and its id belongs to who took it', async () => {
      const id = randomUUID();
      const five = await Promise.all([1, 2, 3, 4, 5].map(() => sent('an', id)));
      expect(five).toEqual([true, true, true, true, true]);
      expect(await sees('binh')).toEqual([id]);
      expect(await stored()).toHaveLength(2);

      expect((await put('binh', id)).status).toBe(404);
      const other = await createShow(prisma, clubId, {
        members: [member.an.id],
      });
      expect((await put('an', id, undefined, other)).status).toBe(404);
      await remove('an', id, other).expect(404);
      expect(await sees('an')).toEqual([id]);
    });

    /** Sends the beginning of a picture and then nothing, like a phone that has lost its network. */
    const beginToSend = async (id: string) => {
      const whole = new Request(base, {
        method: 'POST',
        body: aBackstagePicture(),
      });
      const body = Buffer.from(await whole.arrayBuffer());
      const req = open(base + url(id), {
        method: 'PUT',
        headers: {
          Origin: TEST_ORIGIN,
          Cookie: cookie.an,
          'Content-Type': whole.headers.get('content-type')!,
          'Content-Length': body.length,
        },
      });
      req.on('error', () => undefined);
      req.write(body.subarray(0, 500));
      await new Promise((later) => setTimeout(later, 100));
      return req;
    };

    it('whose upload breaks off is not there, and no error for the log', async () => {
      const error = jest.spyOn(Logger.prototype, 'error');
      const id = randomUUID();
      const filter = jest.spyOn(
        jest.requireActual<typeof import('../src/common/problem')>(
          '../src/common/problem',
        ),
        'sendProblem',
      );
      (await beginToSend(id)).destroy();
      while (filter.mock.calls.length === 0)
        await new Promise((later) => setTimeout(later, 10));
      expect(filter.mock.calls[0][1]).toMatchObject({ status: 400 });
      expect(error).not.toHaveBeenCalled();
      expect(await sees('an')).toEqual([]);
      expect(await sent('an', id)).toBe(true);
    });

    it('that hangs half way is given up, and holds back nothing else of that person', async () => {
      const wait = jest.spyOn(IncomingMessage.prototype, 'setTimeout');
      wait.mockImplementation(function (this: IncomingMessage, ms) {
        expect(ms).toBe(SILENT_MS);
        this.socket.setTimeout(300);
        return this;
      });
      // As many as may run at the same time.
      const hanging = await Promise.all(
        [1, 2, 3, 4].map(() => beginToSend(randomUUID())),
      );
      await http(app, cookie.an).get('/api/me').expect(200);
      // One that goes makes room. The others follow.
      for (const req of hanging)
        if (!req.closed) await new Promise((gone) => req.once('close', gone));
      expect(await stored()).toEqual([]);
    }, 10_000);
  });

  describe('deleting', () => {
    it('takes a picture away at once, and only whoever did it can undo it for 15 minutes', async () => {
      const log = jest.spyOn(Logger.prototype, 'log');
      const id = await add('an');
      await remove('binh', id).expect(204);
      expect(await sees('an')).toEqual([]);
      await look('an', id).expect(404);
      expect(log).toHaveBeenCalledWith({
        event: 'picture-deleted',
        userId: member.binh.userId,
        targetId: id,
        spaceId: show.id,
        traceId: expect.any(String) as string,
      });
      // Whoever took it hears that it is gone, not from whom, and cannot send it again.
      expect(await sent('an', id)).toBe(false);
      for (const who of ['an', 'lead', 'boss'] as const)
        expect(whyNot(await restore(who, id))).toEqual([
          404,
          'too-late-to-undo',
        ]);

      await restore('binh', id).expect(204);
      expect(await sees('an')).toEqual([id]);
      await remove('binh', id).expect(204);
      await remove('an', id).expect(204);
      await table().update({
        where: { id },
        data: { removedAt: new Date(Date.now() - 15 * MINUTE) },
      });
      expect(whyNot(await restore('binh', id))).toEqual([
        404,
        'too-late-to-undo',
      ]);
    });

    it('by a second person takes the undo from the first: what two people want gone stays gone', async () => {
      // Of somebody in the picture, and of whoever took it: their pages had not heard of the first deletion yet.
      for (const second of ['lead', 'an'] as const) {
        const id = await add('an');
        await remove('binh', id).expect(204);
        await remove(second, id).expect(204);
        for (const who of ['binh', second] as const)
          expect(whyNot(await restore(who, id))).toEqual([
            404,
            'too-late-to-undo',
          ]);
        expect(await sees('an')).toEqual([]);
      }
      // The same person twice, because the answer got lost: that is one deletion.
      const id = await add('an');
      await remove('binh', id).expect(204);
      await remove('binh', id).expect(204);
      await restore('binh', id).expect(204);
      expect(await sees('an')).toEqual([id]);
    });

    it('erases note and files after the 15 minutes, and remembers the id for a week', async () => {
      const id = await add('an', { note: 'secret' });
      await remove('an', id).expect(204);
      const { fileId } = (await find(id))!;
      const isStored = async () => (await stored()).includes(`${fileId}.jpg`);
      await service.sweep(Date.now() + 14 * MINUTE);
      expect(await isStored()).toBe(true);
      await service.sweep(Date.now() + 16 * MINUTE);
      expect(await isStored()).toBe(false);
      expect(await find(id)).toMatchObject({ note: '', bytes: 0 });
      expect(await sent('an', id)).toBe(false);

      await service.sweep(Date.now() + 1.1 * DAY);
      expect(await find(id)).toMatchObject({ removedById: null });
      await service.sweep(Date.now() + 8.1 * DAY);
      expect(await find(id)).toBeNull();
    });

    it('before the picture has arrived, it never appears', async () => {
      const id = randomUUID();
      await remove('an', id).expect(204);
      expect(await sent('an', id)).toBe(false);
      expect((await restore('an', id)).status).toBe(404);

      // Taken back while the request hangs.
      const late = randomUUID();
      meanwhile(() => remove('an', late).expect(204));
      expect(await sent('an', late)).toBe(false);
      expect(await sees('an')).toEqual([]);
      expect(await stored()).toEqual([]);

      // No more marks than pictures.
      await rows(BACKSTAGE.perDay, {
        memberId: member.an.id,
        createdAt: new Date(),
      });
      const before = await table().count();
      await remove('an', randomUUID()).expect(204);
      expect(await table().count()).toBe(before);
    });

    it('others’ pictures has a limit a day for people who run nothing', async () => {
      const [last] = await rows(1);
      const deleted = (who: Who, count: number, memberId: string | null) =>
        rows(count, {
          memberId,
          removedById: member[who].id,
          removedAt: new Date(),
        });
      await deleted('lead', BACKSTAGE.deletedPerDay, member.binh.id);
      await deleted('an', BACKSTAGE.deletedPerDay - 11, member.binh.id);
      // Also those that were kept from somebody who has left.
      await deleted('an', 10, null);
      // Not their own.
      await deleted('an', 20, member.an.id);
      const [one] = await rows(1);
      await remove('an', one).expect(204);
      expect(whyNot(await remove('an', last))).toEqual([
        409,
        'backstage/max-deleted',
      ]);
      await remove('an', await add('an')).expect(204);
      await remove('lead', last).expect(204);
    });

    it('is undone only when there is room again', async () => {
      const [id, ...others] = await rows(BACKSTAGE.keptPerShow, {
        isKept: true,
      });
      const [more] = await rows(1);
      await remove('lead', id).expect(204);
      await keep('lead', more).expect(204);
      expect(whyNot(await restore('lead', id))).toEqual([
        409,
        'backstage/max-kept',
      ]);
      await keep('lead', others[0], false).expect(204);
      await restore('lead', id).expect(204);

      await remove('lead', more).expect(204);
      await rows(BACKSTAGE.perShow - BACKSTAGE.keptPerShow);
      expect(whyNot(await restore('lead', more))).toEqual([
        409,
        'backstage/max',
      ]);
    });
  });

  describe('limits', () => {
    const MAX_DAY = [409, 'backstage/max-day'];
    const NO_ROOM = [409, 'backstage/no-room'];

    it('of one person in a day, also for several at the same moment', async () => {
      await rows(BACKSTAGE.perDay - 1, {
        memberId: member.an.id,
        createdAt: new Date(),
      });
      const three = await Promise.all([1, 2, 3].map(() => put('an')));
      expect(three.map((res) => res.status).sort()).toEqual([200, 409, 409]);
      expect(await refused(await put('an'))).toEqual(MAX_DAY);
      expect(await stored()).toHaveLength(2);
      // What was taken back counts.
      const [mine] = await sees('an');
      await remove('an', mine).expect(204);
      expect(await refused(await put('an'))).toEqual(MAX_DAY);
      // Thirty chosen at once are never too many for a minute: the page would speak of the network then.
      const more = await Promise.all(
        Array.from({ length: 31 }, () => put('an')),
      );
      expect(new Set(more.map((res) => res.status))).toEqual(new Set([409]));
      await add('binh');
    });

    it('of one show, and of what is kept', async () => {
      await rows(BACKSTAGE.keptPerShow - 1, { isKept: true });
      const others = await rows(BACKSTAGE.perShow - BACKSTAGE.keptPerShow);
      const three = await Promise.all(
        others.slice(0, 3).map((id) => keep('lead', id)),
      );
      expect(three.map((res) => res.status).sort()).toEqual([204, 409, 409]);
      const res = three.find(({ status }) => status === 409)!;
      expect(whyNot(res)).toEqual([409, 'backstage/max-kept']);

      // There is no room to keep it. It still arrives, as the last one.
      const last = await add('lead', { isKept: 'true' });
      expect((await find(last))!.isKept).toBe(false);
      expect(await refused(await put('an'))).toEqual([409, 'backstage/max']);
      await remove('lead', others[5]).expect(204);
      await add('an');
    });

    it('of the club, the server and its disk', async () => {
      const [large] = await rows(1, { bytes: BACKSTAGE.clubBytes - 100 });
      expect(await refused(await put('an'))).toEqual(NO_ROOM);
      await table().delete({ where: { id: large } });

      const elsewhere = await createShow(
        prisma,
        (await createClub(prisma, 'Another club')).id,
      );
      // More than 32 bits can count.
      await rows(5, { spaceId: elsewhere.id, bytes: BACKSTAGE.clubBytes });
      expect(await refused(await put('an'))).toEqual(NO_ROOM);
      env.PICTURES_MAX_MB = 5_001;
      await add('an');

      jest.spyOn(files, 'hasRoom').mockResolvedValueOnce(false);
      expect(await refused(await put('an'))).toEqual(NO_ROOM);
      expect(await stored()).toHaveLength(2);
    });

    it('turns the camera off for everybody when the server has no room at all', async () => {
      env.PICTURES_MAX_MB = 0;
      expect(await refused(await put('boss'))).toEqual(NO_ROOM);
      expect((await list('boss')).mayAdd).toBe(false);
    });

    it('of looking at pictures is one of its own', async () => {
      const id = await add('an');
      const statuses: number[] = [];
      for (let n = 0; n < 16; n++)
        statuses.push(
          ...(await Promise.all(
            Array.from({ length: 100 }, async () => {
              const res = await fetch(base + url(`${id}/small`), {
                headers: { Cookie: cookie.binh, 'If-None-Match': `"${id}"` },
              });
              await res.arrayBuffer();
              return res.status;
            }),
          )),
        );
      expect(statuses.slice(0, 1_400)).toEqual(Array(1_400).fill(304));
      expect(statuses.filter((status) => status === 429)).toHaveLength(100);
      expect(await sees('binh')).toEqual([id]);
    });
  });

  describe('who adds', () => {
    it('are only admins when the club wants it so', async () => {
      const mayAdd = async () =>
        Promise.all(
          (['an', 'lead', 'boss'] as const).map(
            async (who) => (await list(who)).mayAdd,
          ),
        );
      expect(await mayAdd()).toEqual([true, true, true]);
      const path = `/api/workspaces/${clubId}`;
      const off = { membersAddPictures: false };
      await http(app, cookie.lead).patch(path, off).expect(403);
      const res = await http(app, cookie.boss).patch(path, off).expect(200);
      expect((res.body as WorkspaceDto).membersAddPictures).toBe(false);
      expect(await mayAdd()).toEqual([false, true, true]);
      expect(await refused(await put('an'))).toEqual([
        403,
        'backstage/only-admins',
      ]);
      await add('lead');
    });

    it('has to be in the show until the picture is there', async () => {
      meanwhile(() =>
        http(app, cookie.lead)
          .delete(`/api/spaces/${show.id}/members/${member.an.id}`)
          .expect(200),
      );
      expect((await put('an')).status).toBe(404);
      meanwhile(() =>
        prisma.workspace.update({
          where: { id: clubId },
          data: { membersAddPictures: false },
        }),
      );
      expect((await put('binh')).status).toBe(403);
      expect(await table().count()).toBe(0);
      expect(await stored()).toEqual([]);
    });
  });

  describe('time', () => {
    it('ends adding two weeks after the show, looking after 30 days, and what is kept after two years', async () => {
      const [plain, kept] = [await add('an'), await add('an')];
      await keep('lead', kept).expect(204);
      const after = async (days: number) => {
        await change({ eventAt: inDays(-days) });
        const { mayAdd, pictures } = await list('an');
        return [mayAdd, pictures.map((picture) => picture.id)];
      };
      const all = [plain, kept];
      expect(await after(13.9)).toEqual([true, all]);
      expect(await after(14.1)).toEqual([false, all]);
      expect(await refused(await put('boss'))).toEqual([409, 'backstage/over']);
      expect(await after(29.9)).toEqual([false, all]);
      expect(await after(30.1)).toEqual([false, [kept]]);
      await look('an', plain).expect(404);
      expect(whyNot(await keep('lead', kept, false))).toEqual([
        409,
        'backstage/ended',
      ]);
      expect(await after(729)).toEqual([false, [kept]]);
      expect(await after(731)).toEqual([false, []]);
    });

    it('ends also for a show that has a date years ahead', async () => {
      await change({ eventAt: inDays(3_000) });
      const [old] = await rows(1, { createdAt: inDays(-401) });
      const [kept] = await rows(1, { createdAt: inDays(-401), isKept: true });
      const id = await add('an');
      const { pictures, endsAt } = await list('an');
      expect(pictures.map((picture) => picture.id)).toEqual([kept, id]);
      // Not kept any more it would be gone at once, and Undo with it.
      expect(whyNot(await keep('lead', kept, false))).toEqual([
        409,
        'backstage/ended',
      ]);
      expect(Date.parse(endsAt)).toBeLessThan(Date.now() + 401 * DAY);
      await service.sweep();
      await service.sweep(Date.now() + 3.1 * DAY);
      expect(await find(old)).toBeNull();
    });

    it('that was wrong and is put right within three days costs no picture', async () => {
      const ids = [await add('an'), await add('an'), await add('binh')];
      await keep('lead', ids[0]).expect(204);
      const now = Date.now();
      await change({ eventAt: inDays(-365) });
      expect(await sees('an')).toEqual([ids[0]]);
      await service.sweep(now);
      expect((await service.sweep(now + 2.9 * DAY)).rows).toBe(0);
      await change({ eventAt: inDays(10) });
      expect(await sees('an')).toEqual(ids);
      await service.sweep(now);

      // The three days begin anew.
      await change({ eventAt: inDays(-31) });
      await service.sweep(now + 2.9 * DAY);
      expect((await service.sweep(now + 3.1 * DAY)).rows).toBe(0);
      expect((await service.sweep(now + 6 * DAY)).rows).toBe(2);
      expect((await table().findMany()).map((row) => row.id)).toEqual([ids[0]]);
    });
  });

  describe('keeping', () => {
    it('is for admins, also from the start, and stays after the others are gone', async () => {
      const byMember = await add('an', { isKept: 'true' });
      const byAdmin = await add('lead', { isKept: 'true' });
      const { pictures } = await list('an');
      expect(pictures.map(({ id, isKept }) => [id, isKept])).toEqual([
        [byMember, false],
        [byAdmin, true],
      ]);
      await keep('lead', byAdmin, false).expect(204);
      await keep('lead', byAdmin, false).expect(204);
      expect((await find(byAdmin))!.isKept).toBe(false);
      await keep('lead', randomUUID()).expect(404);
    });

    it('shows them to the next team at the same place, and nothing else', async () => {
      const kept = await add('an', { note: 'Dây ở thùng 2' });
      const plain = await add('an');
      await keep('lead', kept).expect(204);
      const next = await createShow(prisma, clubId, {
        eventAt: inDays(20),
        admins: [member.next.id],
        members: [member.binh.id],
      });
      await change({ venue: 'HỘI TRƯỜNG A, tầng 2' }, next.id);
      const before = async (who: Who) => (await list(who, next)).before;
      // It has not been yet, and nobody there has to know that it is planned.
      expect(await before('next')).toBeNull();
      await look('next', kept, next).expect(404);

      // Its own people still see all of them after five days.
      for (const days of [5, 100]) {
        await change({ eventAt: inDays(-days) });
        expect(await before('next')).toMatchObject({
          show: show.name,
          pictures: [{ id: kept, by: null, note: 'Dây ở thùng 2' }],
        });
        await look('next', plain, next).expect(404);
      }
      expect(await before('boss')).not.toBeNull();
      expect(await before('binh')).toBeNull();
      await look('next', kept, next).expect(200);
      await look('next', kept).expect(404);
      await look('binh', kept, next).expect(404);
      // Looking only.
      await remove('next', kept, next).expect(404);
      await keep('next', kept, false, next).expect(404);

      await change({ venue: 'Hội trường A2' }, next.id);
      expect(await before('next')).toBeNull();
      await look('next', kept, next).expect(404);
      await change({ venue: 'Hội trường A', eventAt: inDays(-1.1) }, next.id);
      expect(await before('next')).toBeNull();
      await look('next', kept, next).expect(404);
    });

    it('gives admins all pictures in one file, a folder for each day and no names', async () => {
      const hourAgo = new Date(Date.now() - HOUR).toISOString();
      await add('an', { takenAt: inDays(-3).toISOString() });
      await add('an', { takenAt: hourAgo });
      await add('binh', { takenAt: hourAgo });
      const lost = await add('binh');
      await lose(lost);
      const res = await fetch(base + url('zip'), {
        headers: { Cookie: cookie.lead },
      });
      expect(Object.fromEntries(res.headers)).toMatchObject({
        'content-type': 'application/zip',
        'content-disposition': 'attachment; filename="hau-truong.zip"',
        'cache-control': 'no-store',
      });
      const names = namesIn(Buffer.from(await res.arrayBuffer()));
      expect(names).toHaveLength(3);
      expect(names[2]).toBe(names[1].replace('.jpg', '-2.jpg'));
      expect(names[0].slice(0, 10) < names[1].slice(0, 10)).toBe(true);
      await http(app, cookie.an).get(url('zip')).expect(403);
    });

    it('names them so that the night stands behind the evening it belongs to', async () => {
      // 19:05 and 01:30 in the time zone of the club.
      const taken = ['12:05:07', '18:30:09'].map(
        (time) => new Date(`${inDays(-5).toISOString().slice(0, 10)}T${time}Z`),
      );
      for (const takenAt of taken)
        await add('an', { takenAt: takenAt.toISOString() });
      const res = await fetch(base + url('zip'), {
        headers: { Cookie: cookie.lead },
      });
      const names = namesIn(Buffer.from(await res.arrayBuffer()));
      const [day, next] = [0, 1].map((n) =>
        new Date(taken[0].getTime() + n * DAY).toISOString().slice(0, 10),
      );
      expect(names.sort()).toEqual([
        `${day}/${day}-19-05-07.jpg`,
        `${day}/${next}-01-30-09.jpg`,
      ]);
    });
  });

  describe('live updates', () => {
    it('tell the first picture at once and all others in one line, never whose they are', async () => {
      const publish = jest.spyOn(hub, 'publish');
      // Ten seconds after a picture of a test before this one there can be news of its show.
      const calls = () =>
        publish.mock.calls.filter(([{ spaceId }]) => spaceId === show.id);
      const wait = global.setTimeout;
      let later: (() => void) | undefined;
      jest
        .spyOn(global, 'setTimeout')
        .mockImplementation((run: () => void, ms?: number) => {
          if (ms !== NEWS_EVERY) return wait(run, ms);
          later = run;
          return wait(() => undefined, 0);
        });
      const tenSecondsLater = () => {
        const run = later;
        later = undefined;
        run?.();
      };
      const NEWS = {
        workspaceId: clubId,
        spaceId: show.id,
        entity: 'backstage',
        action: 'changed',
        origin: undefined,
      };

      await add('an');
      expect(calls()).toEqual([[NEWS]]);
      await Promise.all([add('an'), add('binh'), add('lead')]);
      expect(calls()).toHaveLength(1);
      tenSecondsLater();
      expect(calls()).toEqual([[NEWS], [NEWS]]);
      tenSecondsLater();
      expect(calls()).toHaveLength(2);

      const [id] = await sees('an');
      await remove('binh', id).expect(204);
      expect(calls().at(-1)).toEqual([NEWS]);
      await restore('binh', id).expect(204);
      await keep('lead', id).expect(204);
      expect(calls()).toHaveLength(5);
      // Nothing is different, so nobody loads it again.
      await keep('lead', id).expect(204);
      await remove('an', randomUUID()).expect(204);
      expect(calls()).toHaveLength(5);
    });
  });

  describe('Home', () => {
    const home = async (who: Who) => {
      const res = await http(app, cookie[who])
        .get(`/api/workspaces/${clubId}/home`)
        .expect(200);
      return (res.body as HomeDto).backstage;
    };
    /** The time zone in which it is about this hour now, so that these tests do not depend on the clock. */
    const itIs = async (hour: number) => {
      const east = ((hour - new Date().getUTCHours() + 36) % 24) - 12;
      const timezone = `Etc/GMT${east > 0 ? '-' : '+'}${Math.abs(east)}`;
      expect(zonedParts(Date.now(), timezone).hm.slice(0, 2)).toBe(
        String(hour).padStart(2, '0'),
      );
      await prisma.workspace.update({
        where: { id: clubId },
        data: { timezone },
      });
    };
    const rehearse = async (from: number, to: number, fullCast = true) => {
      await prisma.rehearsal.deleteMany();
      await prisma.rehearsal.create({
        data: {
          spaceId: show.id,
          startsAt: new Date(Date.now() + from * HOUR),
          endsAt: new Date(Date.now() + to * HOUR),
          fullCast,
          songIds: [],
          location: '',
        },
      });
    };

    it('has the row around a rehearsal that calls the person', async () => {
      await itIs(15);
      expect(await home('an')).toBeNull();
      await rehearse(0.9, 3);
      expect(await home('an')).toEqual({
        spaceId: show.id,
        isNow: true,
        mayAdd: true,
        paused: null,
        wantsStage: false,
        count: 0,
        pictures: [],
      });
      // Not in the show, although an admin of the club.
      expect(await home('boss')).toBeNull();
      await rehearse(0.9, 3, false);
      expect(await home('an')).toBeNull();
    });

    it('has it afterwards only with pictures, also when the show has left the list', async () => {
      await itIs(15);
      await rehearse(-4, -2);
      expect(await home('an')).toBeNull();
      const id = await add('binh');
      const row = { isNow: false, count: 1, pictures: [{ id, isOwn: false }] };
      expect(await home('an')).toMatchObject(row);
      expect(await home('binh')).toMatchObject({
        pictures: [{ id, isOwn: true }],
      });
      await prisma.rehearsal.deleteMany();
      expect(await home('an')).toBeNull();
      await change({ eventAt: new Date(Date.now() - 25 * HOUR) });
      expect(await home('an')).toMatchObject(row);
      await change({ eventAt: new Date(Date.now() - 50 * HOUR) });
      expect(await home('an')).toBeNull();
    });

    it('has none for somebody who can neither add nor see anything', async () => {
      await itIs(15);
      await rehearse(0.5, 2);
      await prisma.workspace.update({
        where: { id: clubId },
        data: { membersAddPictures: false },
      });
      expect(await home('an')).toBeNull();
      expect(await home('lead')).toMatchObject({ mayAdd: true });
      await add('lead');
      expect(await home('an')).toMatchObject({ mayAdd: false, count: 1 });
    });

    it('asks the admins of a show for the stage on its day, until one of that day is kept', async () => {
      await itIs(15);
      await change({ eventAt: new Date(Date.now() + 4 * HOUR) });
      const asked = async (who: Who) => [
        (await list(who)).wantsStage,
        (await home(who))?.wantsStage,
      ];
      expect(await asked('lead')).toEqual([true, true]);
      expect(await asked('an')).toEqual([false, false]);
      await rows(1, { isKept: true });
      await add('lead');
      expect(await asked('lead')).toEqual([true, true]);
      await add('lead', { isKept: 'true' });
      expect(await asked('lead')).toEqual([false, false]);
      await change({ eventAt: new Date(Date.now() - 1 * HOUR) });
      await table().deleteMany();
      expect(await asked('lead')).toEqual([false, false]);
    });
  });

  describe('whoever goes', () => {
    const isStored = async (id: string) =>
      (await stored()).includes(`${(await find(id))?.fileId}.jpg`);

    it('from the club takes their pictures along, except the kept ones, which lose the name', async () => {
      const kept = await add('an');
      const plain = await add('an');
      const theirs = await add('binh');
      const deleted = await add('an');
      await keep('lead', kept).expect(204);
      await keep('lead', deleted).expect(204);
      await remove('binh', deleted).expect(204);
      const { fileId } = (await find(plain))!;

      await http(app, cookie.boss)
        .delete(`/api/workspaces/${clubId}/members/${member.an.id}`)
        .expect(204);
      const { pictures, names } = await list('binh');
      expect(pictures.map(({ id, by }) => [id, by])).toEqual([
        [kept, null],
        [theirs, member.binh.id],
      ]);
      expect(names).toEqual({ [member.binh.id]: 'binh' });
      await restore('binh', deleted).expect(404);

      await service.sweep(Date.now() + 11 * MINUTE);
      expect(await stored()).not.toContain(`${fileId}.jpg`);
      expect(await isStored(kept)).toBe(true);
      expect(await isStored(theirs)).toBe(true);
    });

    it('from the club is news in every show that had pictures of them', async () => {
      const second = await addPerson(prisma, clubId, {
        email: 'second@lossify.local',
        role: 'admin',
      });
      await add('boss');
      const publish = jest.spyOn(hub, 'publish');
      const who = await loginAs(app, second.user.email);
      await http(app, who)
        .delete(`/api/workspaces/${clubId}/members/${member.boss.id}`)
        .expect(204);
      expect(publish).toHaveBeenCalledWith(
        expect.objectContaining({ spaceId: show.id, action: 'deleted' }),
      );
      expect(await sees('an')).toEqual([]);
    });

    it('with a show that is deleted: no row at once, no file ten minutes later', async () => {
      await add('an');
      await keep('lead', await add('an')).expect(204);
      await http(app, cookie.boss).delete(`/api/spaces/${show.id}`).expect(204);
      expect(await table().count()).toBe(0);
      await service.sweep();
      expect(await stored()).toHaveLength(4);
      await service.sweep(Date.now() + 11 * MINUTE);
      expect(await stored()).toEqual([]);
    });
  });

  describe('whoever leaves only the show', () => {
    const members = () => `/api/spaces/${show.id}/members`;
    const left = async (who: Who) => {
      const res = await http(app, cookie[who])
        .get(`${members()}/${member[who].id}/impact`)
        .expect(200);
      return (res.body as MemberImpactDto).pictures;
    };

    it('hears how many pictures of theirs stay, with the name and out of their reach', async () => {
      expect(await left('an')).toBe(0);
      const id = await add('an');
      await add('binh');
      await remove('an', await add('an')).expect(204);
      expect(await left('an')).toBe(1);

      await http(app, cookie.an)
        .delete(`${members()}/${member.an.id}`)
        .expect(200);
      expect((await list('binh')).names[member.an.id]).toBe('an');
      await remove('an', id).expect(404);
    });

    it('is not taken back by the undo of adding them, once a picture of theirs is there', async () => {
      const join = async (...who: Who[]) => {
        const memberIds = who.map((one) => member[one].id);
        await http(app, cookie.lead)
          .post(members(), { memberIds })
          .expect((res) => expect(res.status).toBeLessThan(300));
        return () =>
          http(app, cookie.lead)
            .post(`${members()}/take-back`, { memberIds })
            .expect(200)
            .then(({ body }) => (body as TakeBackResultDto).takenBackIds);
      };
      const takeBack = await join('next', 'outside');
      const id = await add('outside');
      expect(await takeBack()).toEqual([member.next.id]);
      expect(await sees('outside')).toEqual([id]);

      // Deleted again it holds nobody.
      await remove('outside', id).expect(204);
      expect(await takeBack()).toEqual([member.outside.id]);
    });
  });

  it('writes no name, no note and no file name into the log', async () => {
    const lines: unknown[] = [];
    for (const level of ['log', 'warn', 'error'] as const)
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...line: unknown[]) => void lines.push(line));
    const id = await add('an', { note: 'Ghi chú riêng' });
    const { fileId } = (await find(id))!;
    await look('binh', id).expect(200);
    await remove('binh', id).expect(204);
    await restore('an', id).expect(404);
    await put('outside', id);
    await service.sweep(Date.now() + 16 * MINUTE);
    expect(JSON.stringify(lines)).toContain('picture-deleted');
    for (const secret of ['Ghi chú', '@lossify', fileId])
      expect(JSON.stringify(lines)).not.toContain(secret);
  });
});

/** The names in a zip without compression: each file begins with its header. */
function namesIn(zip: Buffer): string[] {
  const names: string[] = [];
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
    const [bytes, length] = [
      zip.readUInt32LE(at + 18),
      zip.readUInt16LE(at + 26),
    ];
    names.push(zip.toString('utf8', at + 30, at + 30 + length));
    expect(zip.subarray(at + 30 + length, at + 30 + length + bytes)).toEqual(
      A_PICTURE,
    );
    at += 30 + length + bytes;
  }
  return names;
}
