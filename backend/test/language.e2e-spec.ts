import type { NestExpressApplication } from '@nestjs/platform-express';
import type {
  CalendarLinkDto,
  MeDto,
  MembershipDto,
  ProblemDto,
  SpaceDto,
} from '../src/contracts/api';
import { DEFAULT_TIMEZONE } from '../src/contracts/constants';
import { zonedParts } from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import { SessionsService } from '../src/modules/identity/sessions.service';
import { resetDb } from './helpers/db';
import { createShow } from './helpers/factory';
import { http } from './helpers/http';
import { createTestApp } from './helpers/test-app';

/* Which language the server writes in, and the reasons it gives instead of sentences. */

const soon = () => new Date(Date.now() + 86_400_000 * 3);

describe('language (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  beforeEach(() => resetDb(prisma));
  afterAll(() => app.close());

  async function person(name = 'Lan') {
    const email = `${name.toLowerCase()}@x.dev`;
    const user = await prisma.user.create({ data: { email, name } });
    const token = await app.get(SessionsService).create(prisma, user.id);
    return http(app, `lossify_sid=${token}`);
  }
  type Person = Awaited<ReturnType<typeof person>>;
  const language = async (who: Person) =>
    ((await who.get('/api/me')).body as MeDto).user.language;
  const club = async (who: Person, body: object = {}) =>
    (
      await who.post('/api/workspaces', {
        name: 'CLB Mới',
        timezone: 'Asia/Ho_Chi_Minh',
        ...body,
      })
    ).body as MembershipDto;
  const partsOf = async (id: string) =>
    (await prisma.workspace.findUniqueOrThrow({ where: { id } })).parts;

  it('keeps the choice in the account, and null until there is one', async () => {
    const lan = await person();
    const minh = await person('Minh');
    expect(await language(lan)).toBeNull();
    expect((await lan.patch('/api/me', { language: 'en' })).status).toBe(204);
    expect(await language(lan)).toBe('en');
    expect(await language(minh)).toBeNull();
  });

  it('takes only the two languages, and changes nothing else of the account', async () => {
    const lan = await person();
    for (const body of [{ language: 'fr' }, { language: null }, {}]) {
      expect((await lan.patch('/api/me', body)).status).toBe(422);
    }
    await lan.patch('/api/me', { language: 'vi', name: 'X', email: 'x@y.z' });
    const { user } = (await lan.get('/api/me')).body as MeDto;
    expect(user).toMatchObject({ name: 'Lan', email: 'lan@x.dev' });
  });

  it('names the first parts and the first section in the language on the screen, else in that of the account', async () => {
    const lan = await person();
    const { workspaceId } = await club(lan);
    expect(await partsOf(workspaceId)).toContain('Hát chính');
    const show = { name: 'Đêm nhạc', eventAt: soon().toISOString() };
    const path = `/api/workspaces/${workspaceId}/spaces`;
    const first = (await lan.post(path, show)).body as SpaceDto;
    expect(first.lineup[0].name).toBe('Phần 1');
    const second = await lan.post(path, {
      ...show,
      name: 'Hai',
      language: 'en',
    });
    expect((second.body as SpaceDto).lineup[0].name).toBe('Section 1');

    const minh = await person('Minh');
    const other = await club(minh, { language: 'en' });
    expect(await partsOf(other.workspaceId)).toContain('Drums');
  });

  it('writes the calendar feed in the language of the person, and says nothing about a change of language', async () => {
    const lan = await person();
    const { workspaceId, memberId } = await club(lan);
    const show = await createShow(prisma, workspaceId, {
      name: 'Đêm nhạc',
      admins: [memberId],
    });
    await prisma.rehearsal.create({
      data: {
        spaceId: show.id,
        startsAt: soon(),
        endsAt: new Date(soon().getTime() + 7_200_000),
        location: 'P.101',
        fullCast: true,
        songIds: [],
      },
    });
    const day = show.eventAt.getTime();
    await prisma.space.update({
      where: { id: show.id },
      data: {
        venue: 'Sân trường',
        gearBy: new Date(day - 3_600_000),
        gearByFor: zonedParts(show.eventAt, DEFAULT_TIMEZONE).ymd,
        gear: {
          create: {
            name: 'Cajon',
            key: 'cajon',
            bringers: { create: { memberId } },
          },
        },
      },
    });
    const { url } = (
      await lan.post(`/api/workspaces/${workspaceId}/calendar-link`)
    ).body as CalendarLinkDto;
    const feed = async () => {
      const path = new URL(url!).pathname;
      return (await http(app).get(path)).text.replace(/\r\n /g, '');
    };
    const before = await feed();
    expect(before).toContain('SUMMARY:Buổi tập Đêm nhạc');
    expect(before).toContain('SUMMARY:Buổi diễn Đêm nhạc');
    expect(before).toContain('Giờ kết thúc là ước tính.');
    expect(before).toContain('SUMMARY:Mang Cajon đến Sân trường');

    await lan.patch('/api/me', { language: 'en' });
    const after = await feed();
    expect(after).toContain('SUMMARY:Rehearsal: Đêm nhạc');
    expect(after).toContain('The end time is estimated.');
    expect(after).toContain('SUMMARY:Bring Cajon to Sân trường');
    // Else calendar apps would announce every date as changed.
    const marks = /^(SEQUENCE|LAST-MODIFIED|DTSTAMP|UID).*$/gm;
    expect(after.match(marks)).toEqual(before.match(marks));
  });

  it('gives the reason and its values next to the English sentence', async () => {
    const lan = await person();
    const { workspaceId } = await club(lan);
    const path = `/api/workspaces/${workspaceId}/spaces`;
    const show = { name: 'Đêm nhạc', eventAt: soon().toISOString() };
    await lan.post(path, show);
    const twice = (await lan.post(path, show)).body as ProblemDto;
    expect(twice).toMatchObject({
      code: 'space/duplicate-name',
      detail: "There's already a show called “Đêm nhạc”. Choose another name.",
      reason: 'show/same-name',
      values: { name: 'Đêm nhạc' },
      errors: [
        {
          path: 'body.name',
          message: "There's already a show with this name",
          reason: 'show/name-taken',
        },
      ],
    });

    const long = await lan.post(path, { ...show, name: 'x'.repeat(200) });
    expect(long.body as ProblemDto).toMatchObject({
      reason: 'check-fields',
      errors: [
        {
          path: 'body.name',
          reason: 'field/too-long',
          values: { field: 'show-name' },
        },
      ],
    });
    // zod's own sentence, for a value that no form sends.
    const wrong = await lan.post(path, { ...show, name: 7 });
    expect((wrong.body as ProblemDto).errors?.[0].reason).toBe('field/wrong');
  });

  it('gives a reason without a session and for an unknown address, too', async () => {
    const nobody = http(app);
    const reason = async (path: string) =>
      ((await nobody.get(path)).body as ProblemDto).reason;
    expect(await reason('/api/me')).toBe('sign-in');
    expect(await reason('/api/nowhere')).toBe('not-found');
  });
});
