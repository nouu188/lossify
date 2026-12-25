import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import { UndoMemory } from '../src/common/undo-memory';
import { LIMITS } from '../src/contracts/api';
import type {
  GearDto,
  GearThingDto,
  GearWriteResultDto,
  HomeDto,
  ProblemDto,
  RemoveSpaceMemberResultDto,
  SpaceDto,
} from '../src/contracts/api';
import { DEFAULT_TIMEZONE } from '../src/contracts/constants';
import {
  DAY,
  addDaysYmd,
  todayYmd,
  zonedToInstant,
} from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import { SessionsService } from '../src/modules/identity/sessions.service';
import type { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, TEST_ORIGIN } from './helpers/http';
import { createTestApp } from './helpers/test-app';

const VENUE = 'Hội trường A';
/** Club time. Negative: in the past. */
const at = (inDays: number, time = '19:30') =>
  zonedToInstant(
    addDaysYmd(todayYmd(DEFAULT_TIMEZONE), inDays),
    time,
    DEFAULT_TIMEZONE,
  );

/** Who brings what to a show. Who gets which status: access.e2e-spec.ts. What counts when: gear-list.spec.ts. */
describe('what to bring to a show (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let hub: RealtimeHub;
  let undo: UndoMemory;

  beforeAll(async () => {
    ({ app, prisma, hub } = await createTestApp());
    await app.listen(0);
    undo = app.get(UndoMemory);
  });
  beforeEach(() => resetDb(prisma));
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  /**
   * Chu is the club admin and in no show. Tam and Quan run the show, Linh, Duy and Hoa are in it, Vi is not.
   * The setlist needs a cajon for two, drums and a bass.
   */
  async function setup(inDays = 14) {
    const club = await createClub(prisma, 'Club A');
    const person = async (name: string, role?: 'admin') => {
      const email = `${name.toLowerCase()}@x.dev`;
      const { user, member } = await addPerson(prisma, club.id, {
        email,
        name,
        role,
      });
      const token = await app.get(SessionsService).create(prisma, user.id);
      const cookie = `lossify_sid=${token}`;
      return Object.assign(http(app, cookie), { id: member.id, name, cookie });
    };
    const chu = await person('Chu', 'admin');
    const tam = await person('Tam');
    const quan = await person('Quan');
    const linh = await person('Linh');
    const duy = await person('Duy');
    const hoa = await person('Hoa');
    const vi = await person('Vi');
    const { id: spaceId } = await createShow(prisma, club.id, {
      name: 'Spring',
      eventAt: at(inDays),
      admins: [tam.id, quan.id],
      members: [linh.id, duy.id, hoa.id],
    });
    const song = async (title: string, parts: Record<string, string[]>) => {
      const { id } = await prisma.spaceSong.create({
        data: {
          spaceId,
          title,
          dedupeKey: title,
          parts: Object.entries(parts).map(([name, memberIds]) => ({
            id: randomUUID(),
            name,
            memberIds,
          })),
        },
      });
      return id;
    };
    const songIds = [
      await song('Về Ăn Cơm', { Vocals: [linh.id], Cajon: [duy.id, hoa.id] }),
      await song('Quá Lâu', { Cajon: [duy.id], Drums: [], Bass: [tam.id] }),
    ];
    await song('Only an idea', { Violin: [] });
    await prisma.space.update({
      where: { id: spaceId },
      data: {
        venue: VENUE,
        lineup: [{ id: randomUUID(), name: 'Main set', songIds }],
      },
    });
    const path = `/api/spaces/${spaceId}/gear`;
    type Person = typeof chu;
    const read = async (who: Person = tam) =>
      (await who.get(path).expect(200)).body as GearDto;
    const thing = async (name: string, who?: Person) =>
      (await read(who)).things.find((t) => t.name === name);
    /** The show as the page has it. */
    const shown = async () => {
      const show = await prisma.space.findUniqueOrThrow({
        where: { id: spaceId },
      });
      return { eventAt: show.eventAt.toISOString(), venue: show.venue };
    };
    /** As the page shows it to an admin. */
    const seen = async (name: string) => {
      const now = await thing(name);
      return {
        ...(await shown()),
        memberIds: now?.bringers.map((b) => b.memberId) ?? [],
        atVenue: now?.atVenue ?? false,
      };
    };
    const add = (name: string, who = tam) => who.post(path, { name });
    const time = async (bringBy: Date | null, who = tam) => {
      const { eventAt } = await shown();
      const seen = { bringBy: (await read()).bringBy, eventAt };
      return who.patch(path, { bringBy, seen });
    };
    const change = async (name: string, what: object, who = tam) =>
      who.patch(`${path}/thing`, {
        thing: name,
        seen: await seen(name),
        ...what,
      });
    const choose = async (name: string, people: Person[], who = tam) =>
      who.put(`${path}/people`, {
        choices: [
          {
            thing: name,
            memberIds: people.map((p) => p.id),
            seen: await seen(name),
          },
        ],
      });
    const answer = async (who: Person, name: string, word: 'yes' | 'no') => {
      const { eventAt } = await shown();
      return who.put(`${path}/me`, { thing: name, answer: word, eventAt });
    };
    const writeDown = async (
      who: Person,
      name: string,
      word: 'yes' | 'no',
      by = tam,
    ) => {
      const { eventAt } = await shown();
      const body = { thing: name, answer: word, eventAt };
      return by.put(`${path}/answers/${who.id}`, body);
    };
    const takeBack = (undoId: string | null, who = tam) =>
      who.post(`${path}/undo`, { undoId });
    const rows = () =>
      prisma.gearItem.findMany({
        where: { spaceId },
        include: { bringers: true },
        orderBy: { createdAt: 'asc' },
      });
    const show = `/api/spaces/${spaceId}`;
    /** An admin saves the details of the show. */
    const move = async (more: object, who = tam) => {
      const { version, name, eventAt, venue, description } = (
        await who.get(show)
      ).body as SpaceDto;
      const details = { version, name, eventAt, venue, description };
      await who.patch(show, { ...details, ...more }).expect(200);
    };
    return {
      ...{ club, spaceId, show, path, songIds, shown, move },
      ...{ chu, tam, quan, linh, duy, hoa, vi },
      ...{ read, thing, seen, add, time, change, choose, answer },
      ...{ writeDown, takeBack, rows },
    };
  }
  const saved = (res: { status: number; body: unknown }, status = 200) => {
    expect(res).toMatchObject({ status });
    return res.body as GearWriteResultDto;
  };
  const reasonOf = (res: { status: number; body: unknown }) => {
    const { reason, values } = res.body as ProblemDto;
    return [res.status, reason, ...Object.values(values ?? {})];
  };
  const named = ({ things }: GearDto, name: string) =>
    things.find((t) => t.name === name) as GearThingDto;

  it('is made from the setlist, and settled step by step', async () => {
    const w = await setup();
    const { linh, duy, hoa } = w;
    expect(await w.read()).toEqual({
      bringBy: null,
      dayChanged: false,
      off: [],
      things: ['Bass', 'Drums', 'Cajon'].map((name) => ({
        name,
        setlist: {
          songs: name === 'Cajon' ? 2 : 1,
          together: name === 'Cajon' ? { song: 'Về Ăn Cơm', players: 2 } : null,
        },
        ...{ isAdded: false, note: '', atVenue: false, wasAt: null },
        ...{ isOpen: true, isHere: false, bringers: [] },
      })),
    });
    expect(await w.rows()).toEqual([]);

    const chosen = saved(await w.choose('Cajon', [duy, hoa])).gear;
    expect(named(chosen, 'Cajon')).toMatchObject({
      isOpen: false,
      bringers: [duy, hoa].map(({ id }) => ({
        memberId: id,
        answer: null,
        setBy: null,
      })),
    });
    const there = saved(await w.change('Drums', { atVenue: true })).gear;
    expect(named(there, 'Drums')).toMatchObject({
      atVenue: true,
      isOpen: false,
    });
    const { gear: added } = saved(await w.add('  Dây  jack '), 201);
    expect(added.things.at(-1)).toMatchObject({
      name: 'Dây jack',
      setlist: null,
      isAdded: true,
      isOpen: true,
    });
    saved(await w.change('Dây jack', { note: '4 sợi' }));
    const by = at(14, '16:00');
    expect(saved(await w.time(by)).gear.bringBy).toBe(by.toISOString());
    // Without an undo: it is one's own word, and one more tap changes it.
    expect(saved(await w.answer(duy, 'Cajon', 'yes')).undoId).toBeNull();
    saved(await w.writeDown(hoa, 'Cajon', 'yes'));
    // Linh owns some.
    expect(named(await w.read(linh), 'Dây jack').isOpen).toBe(true);
    saved(await w.answer(linh, 'Dây jack', 'yes'));

    const now = await w.read();
    expect(now.things.filter((t) => t.isOpen).map((t) => t.name)).toEqual([
      'Bass',
    ]);
    expect(named(now, 'Cajon').bringers).toEqual([
      { memberId: duy.id, answer: 'yes', setBy: null },
      {
        memberId: hoa.id,
        answer: 'yes',
        setBy: { memberId: w.tam.id, name: 'Tam' },
      },
    ]);
    const home = (await linh.get(`/api/workspaces/${w.club.id}/home`))
      .body as HomeDto;
    expect(home.shows[0].gear).toEqual({
      bringBy: by.toISOString(),
      things: [{ name: 'Dây jack', note: '4 sợi', answer: 'yes', setBy: null }],
    });
  });

  describe('people', () => {
    it('are chosen for several things at once: all of it, or nothing when one is out of date', async () => {
      const w = await setup();
      const nobody = await w.seen('Bass');
      const all = (seen: object) =>
        w.tam.put(`${w.path}/people`, {
          choices: [
            { thing: 'Cajon', memberIds: [w.duy.id, w.hoa.id], seen },
            { thing: 'Bass', memberIds: [w.linh.id], seen: nobody },
          ],
        });
      for (const seen of [
        { ...nobody, memberIds: [w.linh.id] },
        { ...nobody, atVenue: true },
      ]) {
        const late = await all(seen);
        expect(reasonOf(late)).toEqual([409, 'changed-meanwhile']);
        // What stands there now, so that the page can show it at once.
        expect((late.body as ProblemDto).current).toEqual(await w.read());
        expect(await w.rows()).toEqual([]);
      }
      const { undoId } = saved(await all(nobody));
      expect((await w.rows()).map((r) => r.name)).toEqual(['Cajon', 'Bass']);
      const { things } = saved(await w.takeBack(undoId)).gear;
      expect(things.every((t) => t.isOpen)).toBe(true);
      expect(await w.rows()).toEqual([]);

      const twice = { thing: 'Bass', memberIds: [w.linh.id], seen: nobody };
      const res = await w.tam.put(`${w.path}/people`, {
        choices: [twice, { ...twice, memberIds: [w.duy.id] }],
      });
      expect(reasonOf(res)).toEqual([409, 'changed-meanwhile']);
      expect(await w.rows()).toEqual([]);
    });

    it('stand there in the order they were chosen, and keep their answer when somebody joins them', async () => {
      const w = await setup();
      const people = [w.hoa, w.linh, w.duy];
      saved(await w.choose('Cajon', people));
      saved(await w.answer(w.linh, 'Cajon', 'yes'));
      const { gear } = saved(await w.choose('Cajon', [w.quan, w.linh, w.duy]));
      expect(
        named(gear, 'Cajon').bringers.map((b) => [b.memberId, b.answer]),
      ).toEqual([
        [w.linh.id, 'yes'],
        [w.duy.id, null],
        [w.quan.id, null],
      ]);
    });

    it('who choose themselves have said yes; an admin who joins somebody else later does too', async () => {
      const w = await setup();
      const { gear } = saved(await w.choose('Bass', [w.tam, w.linh]));
      expect(named(gear, 'Bass').bringers).toMatchObject([
        { memberId: w.tam.id, answer: 'yes', setBy: null },
        { memberId: w.linh.id, answer: null },
      ]);
    });

    it('who choose for many things at once are asked themselves, too', async () => {
      const w = await setup();
      const seen = await w.seen('Bass');
      const choices = ['Bass', 'Drums'].map((name) => ({
        ...{ thing: name, memberIds: [w.tam.id], seen },
      }));
      const { gear } = saved(await w.tam.put(`${w.path}/people`, { choices }));
      expect(named(gear, 'Bass').bringers).toEqual([
        { memberId: w.tam.id, answer: null, setBy: null },
      ]);
    });

    it('take the place of "already there"', async () => {
      const w = await setup();
      saved(await w.change('Drums', { atVenue: true }));
      const { gear, undoId } = saved(await w.choose('Drums', [w.duy]));
      expect(named(gear, 'Drums')).toMatchObject({
        atVenue: false,
        wasAt: null,
      });
      // And the other way round.
      const back = saved(await w.change('Drums', { atVenue: true })).gear;
      expect(named(back, 'Drums')).toMatchObject({
        atVenue: true,
        bringers: [],
      });
      expect(reasonOf(await w.takeBack(undoId))).toEqual([
        409,
        'changed-meanwhile',
      ]);
    });

    it('are in the show, each once, and at most five for one thing', async () => {
      const w = await setup();
      const seen = await w.seen('Bass');
      const send = (memberIds: string[]) =>
        w.tam.put(`${w.path}/people`, {
          choices: [{ thing: 'Bass', memberIds, seen }],
        });
      const errorOf = (res: { status: number; body: unknown }) => {
        const { code, errors = [] } = res.body as ProblemDto;
        return [res.status, code, errors[0]?.path, errors[0]?.reason];
      };
      for (const outside of [w.vi.id, w.chu.id, randomUUID()])
        expect(errorOf(await send([w.duy.id, outside]))).toEqual([
          422,
          'member/not-in-space',
          'body.choices.0.memberIds.1',
          'person/not-in-show',
        ]);
      expect(errorOf(await send([w.duy.id, w.duy.id]))[3]).toBe('person/twice');
      const six = Array.from({ length: LIMITS.peoplePerThing + 1 }, () =>
        randomUUID(),
      );
      expect(errorOf(await send(six))[3]).toBe('gear/max-people');
      expect(await w.rows()).toEqual([]);
    });
  });

  describe('an answer', () => {
    it("of somebody who can't opens the thing again, and whoever takes it takes their place", async () => {
      const w = await setup();
      saved(await w.choose('Cajon', [w.duy, w.linh]));
      const { gear } = saved(await w.answer(w.duy, 'Cajon', 'no'));
      // Their own "no", and nothing about the answer of the other.
      expect(named(gear, 'Cajon')).toMatchObject({
        isOpen: true,
        bringers: [
          { memberId: w.duy.id, answer: 'no', setBy: null },
          { memberId: w.linh.id },
        ],
      });
      // Nobody else learns who refused.
      expect(named(await w.read(w.hoa), 'Cajon')).toMatchObject({
        isOpen: true,
        bringers: [{ memberId: w.linh.id }],
      });
      saved(await w.answer(w.hoa, 'Cajon', 'yes'));
      expect((await w.thing('Cajon'))?.bringers).toEqual([
        { memberId: w.linh.id, answer: null, setBy: null },
        { memberId: w.hoa.id, answer: 'yes', setBy: null },
      ]);
      expect(reasonOf(await w.answer(w.duy, 'Cajon', 'no'))).toEqual([
        409,
        'gear/not-asked',
        'Cajon',
      ]);
    });

    it('lets one of two people who take the same thing have it, and tells the other who that is', async () => {
      const w = await setup();
      const both = await Promise.all(
        [w.linh, w.duy].map((who) => w.answer(who, 'Bass', 'yes')),
      );
      expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
      const [first, second] =
        both[0].status === 200 ? [w.linh, both[1]] : [w.duy, both[0]];
      expect(reasonOf(second)).toEqual([409, 'gear/taken', first.name, 'Bass']);
      expect(await prisma.gearBringer.count()).toBe(1);
      // A second click of the same person changes nothing.
      const publish = jest.spyOn(hub, 'publish');
      const again = saved(await w.answer(first, 'Bass', 'yes'));
      expect(named(again.gear, 'Bass').isOpen).toBe(false);
      expect(publish).not.toHaveBeenCalled();
    });

    it('is not needed for what is there already, and not possible for what is not on the list', async () => {
      const w = await setup();
      saved(await w.change('Drums', { atVenue: true }));
      expect(reasonOf(await w.answer(w.duy, 'Drums', 'yes'))).toEqual([
        409,
        'gear/there',
        'Drums',
      ]);
      expect(reasonOf(await w.answer(w.duy, 'Violin', 'yes'))).toEqual([
        404,
        'gear/gone',
        'Violin',
      ]);
      expect(reasonOf(await w.writeDown(w.duy, 'Bass', 'yes'))).toEqual([
        409,
        'gear/not-theirs',
        'Bass',
      ]);
    });

    it('that an admin writes down carries their name until the person says it themselves', async () => {
      const w = await setup();
      saved(await w.choose('Bass', [w.linh, w.quan]));
      const { undoId } = saved(await w.writeDown(w.linh, 'Bass', 'no'));
      const setBy = { memberId: w.tam.id, name: 'Tam' };
      const own = async (who = w.linh) =>
        (await w.thing('Bass', who))?.bringers.find(
          (b) => b.memberId === who.id,
        );
      expect(await own()).toMatchObject({ answer: 'no', setBy });
      saved(await w.answer(w.linh, 'Bass', 'no'));
      expect(await own()).toMatchObject({ answer: 'no', setBy: null });
      // The same answer adds nothing to their own word.
      expect(saved(await w.writeDown(w.linh, 'Bass', 'no')).undoId).toBeNull();
      expect(await own()).toMatchObject({ setBy: null });
      expect(reasonOf(await w.takeBack(undoId))).toEqual([
        409,
        'changed-meanwhile',
      ]);
      // An admin's answer about themselves is an ordinary one.
      saved(await w.writeDown(w.quan, 'Bass', 'yes', w.quan));
      expect(await own(w.quan)).toMatchObject({ answer: 'yes', setBy: null });
    });

    it('comes only from people in the show, also when somebody is taken out at that moment', async () => {
      const w = await setup();
      expect(reasonOf(await w.answer(w.chu, 'Bass', 'yes'))).toEqual([
        403,
        'gear/not-in-show',
      ]);
      // The club admin decides here all the same.
      saved(await w.choose('Bass', [w.linh], w.chu));
      await Promise.all([
        w.tam.delete(`${w.show}/members/${w.duy.id}`),
        w.answer(w.duy, 'Cajon', 'yes'),
        w.choose('Drums', [w.duy], w.quan),
      ]);
      expect(
        await prisma.gearBringer.count({ where: { memberId: w.duy.id } }),
      ).toBe(0);
    });
  });

  it('is ticked from the day on that it has to be there, for that day of the show', async () => {
    const w = await setup();
    const tick = (isHere: boolean) => w.change('Bass', { isHere });
    expect(reasonOf(await tick(true))).toEqual([409, 'gear/not-yet', 'Bass']);
    // From the morning of the day on.
    saved(await w.time(at(0, '23:45')));
    const { gear, undoId } = saved(await tick(true));
    expect(undoId).toBeNull();
    expect(named(gear, 'Bass')).toMatchObject({ isHere: true, isOpen: false });
    expect(reasonOf(await w.answer(w.duy, 'Bass', 'yes'))).toEqual([
      409,
      'gear/there',
      'Bass',
    ]);
    expect(named(saved(await tick(false)).gear, 'Bass').isHere).toBe(false);
    expect(await w.rows()).toEqual([]);
  });

  it('has a time to bring everything by, from today on and before the show', async () => {
    const w = await setup();
    for (const [wrong, reason] of [
      [at(14), 'gear/after-start'],
      [at(15), 'gear/after-start'],
      [at(-1, '23:59'), 'time/past'],
      [at(-3650), 'time/past'],
    ] as const) {
      const res = await w.time(wrong);
      expect(res).toMatchObject({ status: 422 });
      expect((res.body as ProblemDto).errors).toMatchObject([
        { path: 'body.bringBy', reason },
      ]);
    }
    // An hour that is over already is still the right day.
    saved(await w.time(at(0, '00:00')));
    const { version } = await prisma.space.findFirstOrThrow();
    saved(await w.time(at(12, '18:00')));
    expect(saved(await w.time(null)).gear.bringBy).toBeNull();
    expect(await prisma.space.findFirst()).toMatchObject({
      gearBy: null,
      gearByFor: null,
      // An open form with the details of the show can still be saved.
      version,
    });
  });

  it('has one time: whoever is second, or takes back an older one, does not overwrite it', async () => {
    const w = await setup();
    const { eventAt } = await w.shown();
    const [four, five] = [at(14, '16:00'), at(14, '17:00')];
    const first = saved(await w.time(four));
    // Quan had opened the sheet before.
    const late = await w.quan.patch(w.path, {
      bringBy: five,
      seen: { bringBy: null, eventAt },
    });
    expect(reasonOf(late)).toEqual([409, 'changed-meanwhile']);
    expect((late.body as ProblemDto).current).toEqual(await w.read());

    const second = saved(await w.time(five, w.quan));
    expect(reasonOf(await w.takeBack(first.undoId))).toEqual([
      409,
      'changed-meanwhile',
    ]);
    expect((await w.read()).bringBy).toBe(five.toISOString());
    expect(saved(await w.takeBack(second.undoId, w.quan))).toMatchObject({
      gear: { bringBy: four.toISOString() },
      undoId: null,
    });
  });

  it('takes no word that was meant for another day or venue of the show', async () => {
    const w = await setup();
    saved(await w.choose('Cajon', [w.duy, w.hoa]));
    // Every page here still shows the show as it is now.
    const then = await w.shown();
    const { eventAt } = then;
    const said = { thing: 'Cajon', answer: 'yes', eventAt };
    const drums = { ...then, memberIds: [], atVenue: false };
    const requests = {
      own: () => w.duy.put(`${w.path}/me`, said),
      written: () => w.tam.put(`${w.path}/answers/${w.hoa.id}`, said),
      time: () =>
        w.tam.patch(w.path, {
          bringBy: at(14, '16:00'),
          seen: { bringBy: null, eventAt },
        }),
      there: () =>
        w.tam.patch(`${w.path}/thing`, {
          ...{ thing: 'Drums', atVenue: true, seen: drums },
        }),
      chosen: () =>
        w.tam.put(`${w.path}/people`, {
          choices: [{ thing: 'Drums', memberIds: [w.tam.id], seen: drums }],
        }),
    };
    const refused = async (...names: (keyof typeof requests)[]) => {
      const list = await w.read();
      for (const name of names) {
        const res = await requests[name]();
        expect([name, ...reasonOf(res)]).toEqual([name, 409, 'gear/moved']);
      }
      expect(await w.read()).toEqual(list);
    };
    await w.move({ eventAt: at(15) }, w.quan);
    await refused('own', 'written', 'time', 'there', 'chosen');

    // At another hour of the same day the word still counts. "Already there" was about another place.
    await w.move({ eventAt: at(14, '18:00'), venue: 'Sân trường' }, w.quan);
    await refused('there', 'chosen');
    saved(await requests.own());
    saved(await requests.written());
    saved(await requests.time());
  });

  describe('adding and removing', () => {
    it('knows what is on the list already, and brings back with its note what was taken off', async () => {
      const w = await setup();
      for (const [typed, there] of [
        ['bass', 'Bass'],
        ['Cajón', 'Cajon'],
      ])
        expect(reasonOf(await w.add(typed))).toEqual([
          409,
          'gear/on-list',
          there,
        ]);
      saved(await w.change('Drums', { note: 'kèm ghế' }));
      const { gear: without } = saved(await w.change('Drums', { isOff: true }));
      expect(without.things.map((t) => t.name)).toEqual(['Bass', 'Cajon']);
      expect(without.off).toEqual(['Drums']);
      expect((await w.read(w.linh)).off).toEqual([]);
      expect(reasonOf(await w.choose('Drums', [w.duy]))).toEqual([
        404,
        'gear/gone',
        'Drums',
      ]);

      const { gear } = saved(await w.add('drums'), 201);
      expect(gear.off).toEqual([]);
      expect(named(gear, 'Drums')).toMatchObject({
        note: 'kèm ghế',
        // The setlist needs it: without a song it would go.
        isAdded: false,
      });
      // One accent more is another thing.
      saved(await w.add('Dây đàn'), 201);
      saved(await w.add('Dây dẫn'), 201);
      const { gear: gone } = saved(await w.change('Dây dẫn', { isOff: true }));
      expect(gone.off).toEqual([]);
      expect((await w.rows()).map((r) => r.name)).toEqual(['Drums', 'Dây đàn']);
    });

    it('keeps what is said about an instrument for when a song needs it again', async () => {
      const w = await setup();
      saved(await w.change('Drums', { note: 'kèm ghế' }));
      saved(await w.choose('Bass', [w.linh]));
      const lineup = async (songIds: string[]) =>
        prisma.space.update({
          where: { id: w.spaceId },
          data: { lineup: [{ id: randomUUID(), name: 'Main set', songIds }] },
        });
      await lineup([w.songIds[0]]);
      const { things } = await w.read();
      expect(things.map((t) => [t.name, t.setlist?.songs])).toEqual([
        ['Cajon', 1],
        // Somebody was asked for it, so it does not go by itself.
        ['Bass', undefined],
      ]);
      // Added by hand it stays without songs.
      const { gear } = saved(await w.add('Drums'), 201);
      expect(named(gear, 'Drums')).toMatchObject({
        isAdded: true,
        note: 'kèm ghế',
      });
      await lineup(w.songIds);
      expect(await w.thing('Bass')).toMatchObject({ setlist: { songs: 1 } });
    });

    it('takes a name that can be read, and as many things as a list can hold', async () => {
      const w = await setup();
      for (const name of ['🎸', ' ', 'x'.repeat(LIMITS.gearNameMax + 1)])
        await w.add(name).expect(422);
      await prisma.gearItem.createMany({
        data: Array.from({ length: LIMITS.gearPerShow - 4 }, (_, i) => ({
          spaceId: w.spaceId,
          name: `Thing ${i}`,
          key: `thing ${i}`,
          isAdded: true,
        })),
      });
      const { undoId } = saved(await w.change('Drums', { isOff: true }));
      saved(await w.add('One'), 201);
      saved(await w.add('Two'), 201);
      const full = [409, 'gear/max', LIMITS.gearPerShow];
      expect(reasonOf(await w.add('Three'))).toEqual(full);
      expect((await w.read()).things).toHaveLength(LIMITS.gearPerShow);
      // What is there can be changed, and the undo waits until there is room.
      saved(await w.choose('Two', [w.duy]));
      expect(reasonOf(await w.takeBack(undoId))).toEqual(full);
      saved(await w.change('One', { isOff: true }));
      expect(named(saved(await w.takeBack(undoId)).gear, 'Drums')).toBeTruthy();
    });

    it('does not pile up what no song needs any more', async () => {
      const w = await setup();
      await prisma.gearItem.createMany({
        data: Array.from({ length: 2 * LIMITS.gearPerShow }, (_, i) => ({
          spaceId: w.spaceId,
          name: `Old ${i}`,
          key: `old ${i}`,
          note: 'x',
        })),
      });
      expect((await w.read()).things).toHaveLength(3);
      expect(reasonOf(await w.change('Bass', { note: 'x' }))).toEqual([
        409,
        'gear/max',
        LIMITS.gearPerShow,
      ]);
    });
  });

  describe('Undo', () => {
    it('puts everything back as it was, after each kind of change', async () => {
      const w = await setup();
      saved(await w.add('Micro'), 201);
      saved(await w.choose('Micro', [w.linh, w.duy, w.hoa]));
      saved(await w.answer(w.linh, 'Micro', 'yes'));
      saved(await w.writeDown(w.duy, 'Micro', 'no', w.quan));
      saved(await w.change('Micro', { note: '3 cái' }));
      const list = await w.read();
      const ids = (await w.rows()).map((r) => r.id);
      const changes = [
        () => w.add('Loa'),
        () => w.choose('Micro', [w.linh, w.quan]),
        () => w.choose('Micro', []),
        () => w.change('Micro', { note: '' }),
        () => w.change('Micro', { atVenue: true }),
        // The row goes, and comes back with its id.
        () => w.change('Micro', { isOff: true }),
        () => w.change('Bass', { isOff: true }),
        () => w.writeDown(w.linh, 'Micro', 'no'),
        () => w.writeDown(w.hoa, 'Micro', 'yes'),
        () => w.time(at(12, '18:00')),
      ];
      for (const change of changes) {
        const res = await change();
        const { gear, undoId } = res.body as GearWriteResultDto;
        expect(gear).not.toEqual(list);
        const back = saved(await w.takeBack(undoId));
        expect(back).toEqual({ gear: list, undoId: null });
        expect((await w.rows()).map((r) => r.id)).toEqual(ids);
        // Once.
        expect(reasonOf(await w.takeBack(undoId))).toEqual([
          404,
          'too-late-to-undo',
        ]);
      }
    });

    it('is only for whoever made the change, and never over what came after it', async () => {
      const w = await setup();
      const { undoId } = saved(await w.choose('Cajon', [w.duy]));
      expect(reasonOf(await w.takeBack(undoId, w.quan))).toEqual([
        404,
        'too-late-to-undo',
      ]);
      saved(await w.answer(w.duy, 'Cajon', 'yes'));
      const late = await w.takeBack(undoId);
      expect(reasonOf(late)).toEqual([409, 'changed-meanwhile']);
      expect((late.body as ProblemDto).current).toEqual(await w.read());
      expect((await w.thing('Cajon'))?.bringers).toMatchObject([
        { memberId: w.duy.id, answer: 'yes' },
      ]);

      // Nothing was stored after this one, and now there is something.
      saved(await w.change('Bass', { note: 'x' }));
      const { undoId: emptied } = saved(await w.change('Bass', { note: '' }));
      saved(await w.answer(w.hoa, 'Bass', 'yes'));
      expect(reasonOf(await w.takeBack(emptied))).toEqual([
        409,
        'changed-meanwhile',
      ]);
    });

    it('keeps nothing about somebody who has left the show or the club by themselves', async () => {
      const w = await setup();
      for (const [who, leave] of [
        [w.duy, `${w.show}/members/${w.duy.id}`],
        [w.hoa, `/api/workspaces/${w.club.id}/members/${w.hoa.id}`],
      ] as const) {
        saved(await w.choose('Cajon', [who]));
        saved(await w.answer(who, 'Cajon', 'no'));
        const size = undo.size;
        const { undoId } = saved(await w.choose('Cajon', [w.linh]));
        // Without anything of theirs, so it stays.
        const { undoId: other } = saved(await w.change('Bass', { note: 'x' }));
        expect(undo.size).toBe(size + 2);
        expect((await who.delete(leave)).status).toBeLessThan(300);
        expect(undo.size).toBe(size + 1);
        expect(reasonOf(await w.takeBack(undoId))).toEqual([
          404,
          'too-late-to-undo',
        ]);
        saved(await w.takeBack(other));
        saved(await w.choose('Cajon', []));
      }
    });

    it('leaves out whoever is not in the show any more, and the name of whoever has left the club', async () => {
      const w = await setup();
      saved(await w.choose('Bass', [w.linh]));
      saved(await w.writeDown(w.linh, 'Bass', 'yes', w.quan));
      const { undoId } = saved(await w.change('Bass', { atVenue: true }));
      await w.quan
        .delete(`/api/workspaces/${w.club.id}/members/${w.quan.id}`)
        .expect(204);
      const { gear } = saved(await w.takeBack(undoId));
      expect(named(gear, 'Bass').bringers).toEqual([
        {
          memberId: w.linh.id,
          answer: 'yes',
          setBy: { memberId: null, name: 'A former member' },
        },
      ]);
    });

    it('is forgotten with the show', async () => {
      const w = await setup();
      const size = undo.size;
      saved(await w.choose('Bass', [w.linh]));
      expect(undo.size).toBe(size + 1);
      await w.chu.delete(w.show).expect(204);
      expect(undo.size).toBe(size);
      expect(await prisma.gearItem.count()).toBe(0);
      expect(await prisma.gearBringer.count()).toBe(0);
    });
  });

  it('is only read by members once the show is over; its admins can still correct it', async () => {
    const w = await setup(-3);
    // Nothing was decided, so there is no list.
    expect((await w.read()).things).toEqual([]);
    const { gear } = saved(await w.add('Cajon'), 201);
    expect(gear.things).toMatchObject([{ name: 'Cajon', isAdded: true }]);
    saved(await w.choose('Cajon', [w.duy]));
    expect(reasonOf(await w.answer(w.duy, 'Cajon', 'yes'))).toEqual([
      403,
      'gear/over',
    ]);
    saved(await w.writeDown(w.duy, 'Cajon', 'yes'));
    saved(await w.change('Cajon', { isHere: true }));
    saved(await w.time(at(-3, '16:00')));
    expect((await w.read(w.linh)).things).toMatchObject([
      { name: 'Cajon', isHere: true, bringers: [{ memberId: w.duy.id }] },
    ]);
  });

  it('is a word for the calendar and for open pages, and none for the history', async () => {
    const w = await setup();
    const changedAt = async () =>
      (await prisma.space.findFirstOrThrow()).updatedAt.getTime();
    await prisma.space.updateMany({ data: { updatedAt: new Date(0) } });
    const publish = jest.spyOn(hub, 'publish');
    const { undoId } = saved(await w.choose('Bass', [w.linh]));
    expect(await changedAt()).toBeGreaterThan(Date.now() - DAY);
    saved(await w.takeBack(undoId));
    saved(await w.time(at(14, '16:00')));
    expect(publish).toHaveBeenCalledTimes(3);
    for (const [event] of publish.mock.calls)
      expect(event).toEqual({
        workspaceId: w.club.id,
        spaceId: w.spaceId,
        entity: 'gear',
        action: 'changed',
        origin: undefined,
      });
    expect(await prisma.clubEvent.count()).toBe(0);
  });

  it('is heard by the people of the show and club admins, and by nobody else', async () => {
    const w = await setup();
    const { port } = app.getHttpServer().address() as AddressInfo;
    const stop = new AbortController();
    /** What the page of this person hears until something comes that is for everybody in the club. */
    const listen = async ({ cookie }: typeof w.linh) => {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/events?workspaceId=${w.club.id}`,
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
    const [linh, chu, vi] = [
      await listen(w.linh),
      await listen(w.chu),
      await listen(w.vi),
    ];
    saved(await w.choose('Bass', [w.duy]));
    hub.publish({
      workspaceId: w.club.id,
      entity: 'workspace',
      action: 'updated',
    });
    for (const heard of [linh, chu]) {
      const text = await heard();
      expect(text).toContain(`"spaceId":"${w.spaceId}","entity":"gear"`);
      expect(text).not.toMatch(new RegExp(`Bass|${w.duy.id}`));
    }
    expect(await vi()).not.toContain('gear');
    stop.abort();
  });

  it('asks again when the show gets another day, except whoever moves it, and remembers the venue', async () => {
    const w = await setup();
    const { move } = w;
    saved(await w.choose('Bass', [w.tam, w.linh]));
    saved(await w.answer(w.linh, 'Bass', 'yes'));
    saved(await w.change('Drums', { atVenue: true }));
    saved(await w.time(at(14, '16:00')));
    const answers = async () =>
      (await w.thing('Bass'))?.bringers.map((b) => b.answer);

    // Another hour changes nothing.
    await move({ eventAt: at(14, '20:00') });
    expect(await answers()).toEqual(['yes', 'yes']);
    await move({ eventAt: at(15), venue: 'Sân trường' });
    expect(await answers()).toEqual(['yes', null]);
    expect(await w.read()).toMatchObject({ bringBy: null, dayChanged: true });
    expect(await w.thing('Drums')).toMatchObject({
      atVenue: false,
      wasAt: VENUE,
      isOpen: true,
    });
    // Corrected back, everything counts again.
    await move({ eventAt: at(14), venue: VENUE });
    expect(await answers()).toEqual(['yes', 'yes']);
    expect(await w.thing('Drums')).toMatchObject({ atVenue: true });
    expect(await w.read()).toMatchObject({
      bringBy: at(14, '16:00').toISOString(),
      dayChanged: false,
    });
  });

  it('takes the first venue of a show for the one that was meant', async () => {
    const w = await setup();
    const venue = (name: string) => w.move({ venue: name });
    await venue('');
    saved(await w.change('Drums', { atVenue: true }));
    await venue('Sân trường');
    expect(await w.thing('Drums')).toMatchObject({ atVenue: true });
    await venue('Hội trường B');
    expect(await w.thing('Drums')).toMatchObject({
      atVenue: false,
      wasAt: 'Sân trường',
    });
  });

  it('loses a person with everything they said, and what they were to bring is open again', async () => {
    const w = await setup();
    saved(await w.choose('Bass', [w.linh]));
    saved(await w.answer(w.linh, 'Bass', 'yes'));
    const impact = await w.tam.get(`${w.show}/members/${w.linh.id}/impact`);
    expect(impact.body).toMatchObject({ gear: ['Bass'] });
    const { undoId } = (await w.tam.delete(`${w.show}/members/${w.linh.id}`))
      .body as RemoveSpaceMemberResultDto;
    expect(undoId).toBeTruthy();
    expect(await w.thing('Bass')).toMatchObject({ isOpen: true, bringers: [] });
  });
});
