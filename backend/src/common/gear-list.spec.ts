import type { GearBringer, GearItem } from '../generated/prisma/client';
import { gearKey, partNames } from '../contracts/logic';
import {
  findThing,
  joinGear,
  listOf,
  onlyFrom,
  renameGear,
  silentPeople,
  toGearDto,
} from './gear-list';
import type { GearRow, GearShow } from './gear-list';

const SHOW_DAY = '2027-01-14';
const at = (time: string) => new Date(`${time}+07:00`);

let made = 0;
const row = (
  name: string,
  more: Partial<GearItem> = {},
  people: Partial<GearBringer>[] = [],
): GearRow => {
  const itemId = `i${++made}`;
  const createdAt = new Date(made);
  const person = { itemId, createdAt, updatedAt: createdAt };
  return {
    id: itemId,
    spaceId: 's',
    name,
    key: gearKey(name),
    isAdded: false,
    note: '',
    atVenue: null,
    isOff: false,
    hereOn: null,
    version: 1,
    createdAt,
    updatedAt: createdAt,
    ...more,
    bringers: people.map((one) => ({
      memberId: 'an',
      answer: null,
      answerFor: one.answer ? SHOW_DAY : null,
      setByName: null,
      setById: null,
      ...person,
      ...one,
    })),
  };
};
const song = (title: string, parts: Record<string, string[]>) => ({
  title,
  parts: Object.entries(parts).map(([name, memberIds]) => ({
    id: `${title}-${name}`,
    name,
    memberIds,
  })),
});
const list = ({
  space,
  ...more
}: Partial<Omit<GearShow, 'space'>> & {
  space?: Partial<GearShow['space']>;
} = {}) =>
  listOf({
    space: {
      eventAt: at('2027-01-14T19:30'),
      venue: 'Hội trường A',
      gearBy: null,
      gearByFor: null,
      ...space,
    },
    songs: [
      song('Tình Cờ', { Trống: ['nam'], 'Hát chính': ['an'], cajon: ['an'] }),
      song('Quá Lâu', { Cajon: ['an', 'ha'], 'Đàn tranh': [] }),
      song('Có Em', { Cajon: ['lan', 'ha'] }),
    ],
    clubParts: ['Hát chính', 'Cajon', 'Trống'],
    rows: [],
    timeZone: 'Asia/Ho_Chi_Minh',
    now: at('2027-01-01T09:00').getTime(),
    ...more,
  });
const names = (of: ReturnType<typeof list>) => of.things.map((t) => t.name);

describe('the list of a show', () => {
  it("has the instruments of the setlist in the club's order, then what was added", () => {
    const rows = [
      row('Ampli guitar', { isAdded: true }),
      row('Trống', { note: 'x' }),
    ];
    const all = list({ rows });
    expect(names(all)).toEqual(['Cajon', 'Trống', 'Đàn tranh', 'Ampli guitar']);
    expect(all.things[0]).toMatchObject({
      row: null,
      isOpen: true,
      setlist: { songs: 3, together: { song: 'Quá Lâu', players: 2 } },
    });
    expect(all.things[1]).toMatchObject({
      note: 'x',
      setlist: { songs: 1, together: null },
    });
    expect(all.things[3].setlist).toBeNull();
  });

  it('gives an instrument the row with its key, else the oldest that only has other accents', () => {
    const [other, own] = [
      row('Trong', { note: 'other' }),
      row('Trống', { note: 'own' }),
    ];
    const trong = (rows: GearRow[]) =>
      list({ rows }).things.find((t) => t.name === 'Trống')?.note;
    expect(trong([other, own])).toBe('own');
    expect(trong([other])).toBe('other');
  });

  it('keeps what no song needs only while somebody brings it or an admin added it', () => {
    const songs = [song('Tình Cờ', { Trống: [] })];
    const rows = [
      row('Bass', {}, [{}]),
      row('Violin', { note: 'x' }),
      row('Sáo', { atVenue: 'Hội trường A' }),
      row('Micro', { isAdded: true }),
    ];
    expect(names(list({ songs, rows }))).toEqual(['Trống', 'Bass', 'Micro']);
    // Only a "no" is left of it.
    const refused = row('Bass', {}, [{ answer: 'no' }]);
    expect(names(list({ songs, rows: [refused] }))).toEqual(['Trống']);
  });

  it('leaves out what was taken off, and says so', () => {
    const all = list({ rows: [row('Trống', { isOff: true })] });
    expect(names(all)).toEqual(['Cajon', 'Đàn tranh']);
    expect(all.off).toEqual(['Trống']);
  });

  it('counts an answer, a tick and the bring-by time only for the day they were for', () => {
    const rows = [
      row('Cajon', { hereOn: SHOW_DAY }, [{ answer: 'yes' }]),
      row('Trống', {}, [{ memberId: 'nam', answer: 'no' }]),
    ];
    const gear = {
      gearBy: at('2027-01-12T18:00'),
      gearByFor: SHOW_DAY,
    };
    const then = list({ rows, space: gear });
    expect(then.bringBy).toEqual(gear.gearBy);
    expect(then.dayChanged).toBe(false);
    expect(then.things.map((t) => [t.isHere, t.isOpen])).toEqual([
      [true, false],
      [false, true],
      [false, true],
    ]);

    const moved = { ...gear, eventAt: at('2027-01-15T19:30') };
    const now = list({ rows, space: moved });
    expect(now.bringBy).toBeNull();
    expect(now.dayChanged).toBe(true);
    expect(now.things.slice(0, 2)).toMatchObject([
      { isHere: false, isOpen: false, bringers: [{ answer: null }] },
      { isHere: false, isOpen: false, bringers: [{ answer: null }] },
    ]);
    expect(silentPeople(now)).toEqual(['an', 'nam']);
    // Another hour changes nothing, unless the show begins before that time.
    const sooner = { ...gear, eventAt: at('2027-01-14T18:00') };
    expect(list({ rows, space: sooner }).things[0].isHere).toBe(true);
    const early = { gearBy: at('2027-01-14T18:00'), gearByFor: SHOW_DAY };
    expect(list({ space: { ...early, eventAt: sooner.eventAt } }).bringBy).toBe(
      null,
    );
  });

  it('counts "already there" only for the venue it was said for', () => {
    const rows = [row('Trống', { atVenue: 'Hội trường A' })];
    const drums = (venue: string) => list({ rows, space: { venue } }).things[1];
    expect(drums('hoi truong a')).toMatchObject({
      atVenue: true,
      wasAt: null,
      isOpen: false,
    });
    expect(drums('Sân trường')).toMatchObject({
      atVenue: false,
      wasAt: 'Hội trường A',
      isOpen: true,
    });
  });

  it('has only what somebody had decided once the show is over', () => {
    const rows = [
      row('Cajon', {}, [{}]),
      row('Trống', { atVenue: 'Hội trường A' }),
      row('Đàn tranh', { note: 'x' }),
      row('Micro', { isAdded: true }),
    ];
    const now = at('2027-01-15T00:00').getTime();
    expect(names(list({ rows, now }))).toEqual(['Cajon', 'Trống', 'Micro']);
    expect(names(list({ now }))).toEqual([]);
    // What was ticked is what has to be taken home again.
    const ticked = [
      row('Đàn tranh', { hereOn: SHOW_DAY }),
      row('Trống', { hereOn: '2027-01-13' }),
    ];
    expect(names(list({ rows: ticked, now }))).toEqual(['Đàn tranh']);
  });
});

describe('what only one person brings', () => {
  const without = (rows: GearRow[], more: Parameters<typeof list>[0] = {}) =>
    onlyFrom(list({ rows, ...more }), 'an');
  const yes = { answer: 'yes' };
  const no = { answer: 'no' };

  it('is what nobody else is down for, unless they have refused it', () => {
    const rows = [
      row('Cajon', {}, [yes, { memberId: 'ha', ...no }]),
      row('Trống', {}, [{}, { memberId: 'nam' }]),
      row('Đàn tranh', {}, [no]),
      row('Micro', { isAdded: true }, [{}]),
      row('Loa', { isAdded: true }, [{ memberId: 'ha' }]),
    ];
    expect(without(rows)).toEqual(['Cajon', 'Micro']);
  });

  it('is nothing that is here, that no song needs, or once the show is over', () => {
    const bass = row('Bass', {}, [yes]);
    expect(without([row('Cajon', { hereOn: SHOW_DAY }, [yes]), bass])).toEqual(
      [],
    );
    const now = at('2027-01-15T00:00').getTime();
    expect(without([row('Cajon', {}, [yes])], { now })).toEqual([]);
  });
});

describe('what a reader gets', () => {
  const rows = [
    row('Cajon', {}, [
      { memberId: 'an', answer: 'no' },
      { memberId: 'ha', answer: 'yes', setById: 'lan', setByName: 'Lan' },
      { memberId: 'nam' },
    ]),
    row('Trống', { isOff: true }),
  ];
  const read = (memberId: string, canManage: boolean) => {
    const { off, things } = toGearDto(list({ rows }), { memberId, canManage });
    return { off, cajon: things[0] };
  };

  it('is everything for whoever runs the show', () => {
    const { off, cajon } = read('lan', true);
    expect(off).toEqual(['Trống']);
    expect(cajon).not.toHaveProperty('row');
    expect(cajon.bringers).toEqual([
      { memberId: 'an', answer: 'no', setBy: null },
      {
        memberId: 'ha',
        answer: 'yes',
        setBy: { memberId: 'lan', name: 'Lan' },
      },
      { memberId: 'nam', answer: null, setBy: null },
    ]);
  });

  it('is for others only their own answer, and nobody who has said no', () => {
    const { off, cajon } = read('nam', false);
    expect(off).toEqual([]);
    expect(cajon.isOpen).toBe(true);
    expect(cajon.bringers).toEqual([
      { memberId: 'ha' },
      { memberId: 'nam', answer: null, setBy: null },
    ]);
    expect(read('an', false).cajon.bringers[0]).toEqual({
      memberId: 'an',
      answer: 'no',
      setBy: null,
    });
  });
});

describe('the thing a request is about', () => {
  const find = (rows: GearRow[], name: string) =>
    findThing(list({ rows }), name)?.name;

  it('has the name of the list, or the one it is stored with', () => {
    // Stored before the setlist wrote it with accents. Home shows the stored name.
    const rows = [row('Trong', {}, [{}]), row('Dây đàn', { isAdded: true })];
    for (const name of ['Trống', 'trống', 'Trong'])
      expect(find(rows, name)).toBe('Trống');
    // The setlist spells it otherwise since the page was opened.
    expect(find([], 'Đan Tranh')).toBe('Đàn tranh');
    // Two added things that differ only in accents stay two.
    expect(find(rows, 'Dây dẫn')).toBeUndefined();
    expect(find([row('Trống', { isOff: true })], 'Trống')).toBeUndefined();
  });

  it('is the row of its own name, also next to one that has other accents', () => {
    const rows = [
      row('Dây đàn', { isAdded: true }),
      row('Dây dẫn', { isAdded: true }),
    ];
    expect(find(rows, 'dây dẫn')).toBe('Dây dẫn');
  });
});

describe('two rows that are one thing now', () => {
  it('put people before "already there", and everybody once, with their answer', () => {
    const joined = joinGear([
      row('Trống', { atVenue: 'Hội trường A' }),
      row('Drums', {}, [{ memberId: 'an' }, { memberId: 'ha' }]),
      row('Drum', {}, [
        { memberId: 'an', answer: 'yes' },
        { memberId: 'ha' },
        { memberId: 'nam', answer: 'no' },
      ]),
    ]);
    expect(joined).toMatchObject({ name: 'Trống', atVenue: null });
    expect(joined.bringers.map((b) => [b.memberId, b.answer])).toEqual([
      ['an', 'yes'],
      ['ha', null],
      ['nam', 'no'],
    ]);
    const nobody = [row('Trống'), row('Drums', { atVenue: 'Hội trường A' })];
    expect(joinGear(nobody).atVenue).toBe('Hội trường A');
  });

  it('keep the first note, stay when one was added, and are off only when both were', () => {
    const [plain, full] = [
      row('Trống', { hereOn: SHOW_DAY, isOff: true }),
      row('Drums', { note: 'x', isAdded: true, hereOn: SHOW_DAY }),
    ];
    expect(joinGear([plain, full])).toMatchObject({
      note: 'x',
      isAdded: true,
      isOff: false,
      hereOn: null,
    });
    const off = joinGear([plain, row('Drums', { isOff: true })]);
    expect(off.isOff).toBe(true);
  });

  it('have no more people than one thing can', () => {
    const people = (...ids: string[]) => ids.map((memberId) => ({ memberId }));
    const joined = joinGear([
      row('Trống', {}, people('a', 'b', 'c')),
      row('Drums', {}, people('d', 'e', 'f')),
    ]);
    expect(joined.bringers.map((b) => b.memberId)).toEqual([...'abcde']);
  });
});

describe('the names of the other language', () => {
  const toVietnamese = partNames('vi', ['Drums', 'Bass']);
  const planned = (rows: GearRow[]) =>
    renameGear(rows, toVietnamese).map(({ row, next }) => [
      row.id,
      next && [next.name, next.key, next.hereOn],
    ]);

  it('leave alone what has none of them, and a renamed thing stays ticked', () => {
    const rows = [
      row('drums', { hereOn: SHOW_DAY }),
      row('Micro'),
      row('Bass'),
    ];
    expect(planned(rows)).toEqual([[rows[0].id, ['Trống', 'trống', SHOW_DAY]]]);
    expect(planned(rows.slice(1))).toEqual([]);
  });

  it('make one thing of two, after the place of the second is free', () => {
    const rows = [row('Drums', { hereOn: SHOW_DAY }), row('Trống')];
    expect(planned(rows)).toEqual([
      [rows[1].id, null],
      [rows[0].id, ['Trống', 'trống', null]],
    ]);
  });
});
