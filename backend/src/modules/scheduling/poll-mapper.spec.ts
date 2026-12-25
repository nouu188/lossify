import type { RehearsalReply } from '../../contracts/api';
import { HOUR } from '../../contracts/logic';
import type { PollRow, PollTimeRow } from './poll-loader';
import { otherTimes, toPollDto } from './poll-mapper';
import type { Cast, PollReader, SetRehearsal } from './poll-mapper';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const inHours = (hours: number) => new Date(NOW + hours * HOUR);

/** An, Bình and Chi are on the song, Dung is only in the show. */
const cast: Cast = {
  partsBySongId: {
    s1: [{ id: 'p', name: 'Vocals', memberIds: ['an', 'binh', 'chi'] }],
  },
  titleOf: new Map([['s1', 'Tình Cờ']]),
  memberIds: ['an', 'binh', 'chi', 'dung'],
};
const reader = (
  memberId: string,
  more: Partial<PollReader> = {},
): PollReader => ({
  memberId,
  canManage: false,
  own: [],
  names: new Map([
    ['an', 'An'],
    ['binh', 'Bình'],
    ['chi', 'Chi'],
  ]),
  now: NOW,
  ...more,
});
/** Runs the show from outside: nobody needs them. */
const admin = (more: Partial<PollReader> = {}) =>
  reader('admin', { canManage: true, ...more });

const time = (
  id: string,
  hours: number,
  said: Record<string, RehearsalReply> = {},
  suggestedById: string | null = null,
): PollTimeRow => ({
  ...{ id, pollId: 'poll', startsAt: inHours(hours), suggestedById },
  answers: Object.entries(said).map(([memberId, reply]) => ({
    ...{ timeId: id, memberId, reply, updatedAt: new Date(NOW) },
    // Somebody wrote down what Bình had said on the phone.
    setById: null,
    setByName: memberId === 'binh' ? 'Trưởng nhóm' : null,
  })),
});
const poll = (times: PollTimeRow[], more: Partial<PollRow> = {}): PollRow => ({
  ...{ id: 'poll', spaceId: 'show', rehearsalId: null, state: 'open' },
  ...{ minutes: 120, location: 'Phòng CLB', note: '', version: 3 },
  ...{ fullCast: false, songIds: ['s1'], answerBy: '2026-12-29' },
  ...{ updatedAt: new Date(NOW), minutesBefore: null },
  times,
  ...more,
});
const setAt = (hours: number, more: Partial<SetRehearsal> = {}) => ({
  ...{ id: 'poll', startsAt: inHours(hours), endsAt: inHours(hours + 1) },
  ...{ location: 'Hội trường A', note: 'Chạy thử', version: 8 },
  ...{ fullCast: false, songIds: ['s1'], replies: [] },
  ...more,
});
const ofRehearsal = (state: string, times: PollTimeRow[]) =>
  poll(times, {
    ...{ state, rehearsalId: 'poll', minutes: 0, location: '', songIds: [] },
    ...{ version: 1, answerBy: '' },
  });

const said = (dto: ReturnType<typeof toPollDto>, i = 0) =>
  dto?.times[i].answers.map((a) => [a.name, a.reply, a.setBy?.name ?? null]);

describe('toPollDto', () => {
  const all = { an: 'late', binh: 'yes', chi: 'no', dung: 'yes' } as const;

  it('gives whoever runs it everybody who is needed, and who wrote it down', () => {
    const dto = toPollDto(poll([time('t', 20, all)]), null, cast, admin());
    expect(said(dto)).toEqual([
      ['An', 'late', null],
      ['Bình', 'yes', 'Trưởng nhóm'],
      ['Chi', 'no', null],
    ]);
    // Dung has no part any more, so that answer does not count.
    expect(dto?.times[0].counts).toEqual({ yes: 1, late: 1, no: 1, none: 0 });
    expect(dto).toMatchObject({
      ...{ canManage: true, canAddTime: true, firstSong: 'Tình Cờ' },
      calledMemberIds: ['an', 'binh', 'chi'],
    });
  });

  it('gives somebody who is needed their own answer, who can come, and numbers', () => {
    const dto = toPollDto(poll([time('t', 20, all)]), null, cast, reader('an'));
    expect(said(dto)).toEqual([
      ['An', 'late', null],
      ['Bình', 'yes', null],
    ]);
    expect(dto?.times[0].counts).toEqual({ yes: 1, late: 1, no: 1, none: 0 });
  });

  it('gives the others in the show the times and nothing about anybody', () => {
    const dto = toPollDto(
      poll([time('t', 20, all)]),
      null,
      cast,
      reader('dung', {
        own: [{ id: 'r', show: 'X', start: 0, end: Infinity }],
      }),
    );
    expect(dto?.times).toEqual([
      {
        ...{ id: 't', suggestedBy: null, answers: [], counts: null },
        startsAt: '2026-12-29T08:00:00.000Z',
        endsAt: '2026-12-29T10:00:00.000Z',
        ...{ canSet: false, canRemove: false, clash: null },
      },
    ]);
    expect(dto?.canAddTime).toBe(false);
  });

  it('lets somebody needed set a time of the show that everybody can come to', () => {
    const everybody = { an: 'yes', binh: 'late', chi: 'yes' } as const;
    const canSet = (
      row: PollRow,
      who = reader('an'),
      rehearsal: SetRehearsal | null = null,
    ) => toPollDto(row, rehearsal, cast, who)?.times[0].canSet;
    const settled = [time('t', 20, everybody)];
    expect(canSet(poll(settled))).toBe(true);
    expect(canSet(poll([time('t', 20, all)]))).toBe(false);
    expect(canSet(poll(settled, { location: '' }))).toBe(false);
    expect(canSet(poll([time('t', 20, everybody, 'an')]))).toBe(false);
    expect(canSet(poll(settled), reader('dung'))).toBe(false);
    // Whoever runs it can always, while there is something to rehearse.
    expect(canSet(poll([time('t', 20)], { location: '' }), admin())).toBe(true);
    expect(canSet(poll(settled, { songIds: [] }), admin())).toBe(false);
    // The place is that of the rehearsal.
    expect(canSet(ofRehearsal('open', settled), reader('an'), setAt(5))).toBe(
      true,
    );
  });

  it('counts the times of the show and of the members apart', () => {
    const times = (count: number, by: string | null) =>
      Array.from({ length: count }, (_, i) =>
        time(`${by}${i}`, 20 + i, { chi: 'yes' }, by),
      );
    const canAdd = (rows: PollTimeRow[], who: PollReader) =>
      toPollDto(poll(rows), null, cast, who)?.canAddTime;
    expect(canAdd(times(6, null), admin())).toBe(false);
    expect(canAdd(times(6, null), reader('an'))).toBe(true);
    expect(canAdd(times(4, 'chi'), admin())).toBe(true);
    expect(canAdd(times(2, 'an'), reader('an'))).toBe(false);
    expect(canAdd(times(2, 'an'), reader('binh'))).toBe(true);
    const four = [...times(2, 'chi'), ...times(2, 'an')];
    expect(canAdd(four, reader('binh'))).toBe(false);
    // Those of somebody who has left the club are the show's: together there are never more than one answer can hold.
    expect(canAdd(times(9, null), reader('an'))).toBe(true);
    expect(canAdd(times(10, null), reader('an'))).toBe(false);
  });

  it('lets people take off their own time until somebody else has answered it', () => {
    const canRemove = (rows: PollTimeRow[], who: PollReader) =>
      toPollDto(poll(rows), null, cast, who)?.times[0].canRemove;
    const second = time('b', 30);
    const mine = time('a', 20, { an: 'yes' }, 'an');
    expect(canRemove([mine, second], reader('an'))).toBe(true);
    expect(canRemove([mine, second], reader('binh'))).toBe(false);
    expect(canRemove([mine, second], admin())).toBe(true);
    const answered = time('a', 20, { an: 'yes', chi: 'no' }, 'an');
    expect(canRemove([answered, second], reader('an'))).toBe(false);
    // The only one that is left stays.
    expect(canRemove([mine], admin())).toBe(false);
  });

  it('leaves out times that have begun, and goes to whoever runs it when none is left', () => {
    const rows = [time('past', 0), time('ahead', 1)];
    const ids = (dto: ReturnType<typeof toPollDto>) =>
      dto?.times.map((t) => t.id);
    expect(ids(toPollDto(poll(rows), null, cast, reader('an')))).toEqual([
      'ahead',
    ]);
    const over = poll([time('past', 0)]);
    expect(toPollDto(over, null, cast, reader('an'))).toBeNull();
    expect(ids(toPollDto(over, null, cast, admin()))).toEqual([]);
  });

  it('names the show of an own rehearsal then, but not of the one that is moved', () => {
    const own = [
      ...[{ id: 'poll', show: 'Tình Ca Tình Ta', start: 20, end: 22 }],
      ...[{ id: 'other', show: 'Acoustic Night', start: 40, end: 41 }],
    ].map((r) => ({
      ...r,
      start: inHours(r.start).getTime(),
      end: inHours(r.end).getTime(),
    }));
    const dto = toPollDto(
      ofRehearsal('open', [time('a', 20), time('b', 40), time('c', 41)]),
      setAt(20),
      cast,
      reader('an', { own }),
    );
    expect(dto?.times.map((t) => t.clash)).toEqual([
      null,
      'Acoustic Night',
      null,
    ]);
  });
});

describe('otherTimes', () => {
  const wishes = [
    time('a', 20, { an: 'yes' }, 'an'),
    time('b', 30, { an: 'yes', binh: 'yes' }, 'binh'),
    time('nobody wants it any more', 40, {}, 'chi'),
  ];
  const replies = [
    ...[{ memberId: 'an', reply: 'no' }],
    ...[{ memberId: 'chi', reply: 'late' }],
  ];
  const rehearsal = { ...setAt(5), replies };

  it('shows another time only to whoever wants it and whoever runs it', () => {
    const row = ofRehearsal('asked', wishes);
    const shown = (who: PollReader) =>
      otherTimes(row, rehearsal, cast, who).again;
    expect(said(shown(reader('an')), 1)).toEqual([['An', 'yes', null]]);
    expect(shown(reader('chi'))).toBeNull();
    expect(shown(reader('dung'))).toBeNull();
    expect(said(shown(admin()), 1)).toHaveLength(2);
    expect(shown(admin())).toMatchObject({
      times: [{ canSet: true, counts: null }, { canSet: true }],
      // All of it is that of the rehearsal.
      ...{ version: 8, minutes: 60, location: 'Hội trường A' },
      ...{ note: 'Chạy thử', songIds: ['s1'], canAddTime: false },
    });
    const mine = shown(reader('an'))?.times[0];
    expect(mine).toMatchObject({ canRemove: true, canSet: false });
  });

  it('tells nobody but whoever runs it that somebody else wants the same time, or does not', () => {
    // A "no" gets here when the setting of a time is undone after somebody has answered the rehearsal.
    const both = { an: 'yes', binh: 'yes', chi: 'no' } as const;
    const row = ofRehearsal('asked', [time('b', 30, both, 'binh')]);
    const [mine] =
      otherTimes(row, rehearsal, cast, reader('an')).again?.times ?? [];
    expect(mine.suggestedBy).toEqual({ memberId: 'an', name: 'An' });
    expect(JSON.stringify(mine)).not.toMatch(/binh|chi/i);
    const all = otherTimes(row, rehearsal, cast, admin()).again;
    expect(all?.times[0].suggestedBy?.name).toBe('Bình');
    expect(said(all)?.map(([name]) => name)).toEqual(['An', 'Bình']);
    expect(otherTimes(row, rehearsal, cast, reader('chi')).again).toBeNull();
  });

  it('names nobody who is not needed any more as the one who suggested a time, except to themselves', () => {
    const row = poll([
      time('hers', 20, {}, 'dung'),
      time('his', 30, {}, 'binh'),
    ]);
    const named = (who: PollReader) =>
      toPollDto(row, null, cast, who)?.times.map((t) => t.suggestedBy?.name);
    const names = new Map([
      ['an', 'An'],
      ['binh', 'Bình'],
      ['dung', 'Dung'],
    ]);
    expect(named(admin({ names }))).toEqual([undefined, 'Bình']);
    expect(named(reader('an', { names }))).toEqual([undefined, 'Bình']);
    expect(named(reader('dung', { names }))).toEqual(['Dung', undefined]);
    // The same for another time that they wish for a rehearsal that is set, as long as somebody needed wants it.
    const wished = ofRehearsal('asked', [
      time('hers', 30, { an: 'yes', dung: 'yes' }, 'dung'),
    ]);
    const [again] =
      otherTimes(wished, rehearsal, cast, admin({ names })).again?.times ?? [];
    expect(again.suggestedBy).toBeNull();
  });

  it('lets somebody suggest a time after "late" or "no", once, until it is decided', () => {
    const can = (row: PollRow | undefined, who: string) =>
      otherTimes(row, rehearsal, cast, reader(who)).canSuggestTime;
    expect(can(undefined, 'an')).toBe(true);
    expect(can(undefined, 'binh')).toBe(false);
    expect(can(ofRehearsal('asked', wishes), 'an')).toBe(false);
    expect(can(ofRehearsal('asked', wishes), 'chi')).toBe(true);
    expect(can(ofRehearsal('open', wishes), 'chi')).toBe(false);
    // All that everybody was asked about has passed.
    expect(can(ofRehearsal('open', [time('t', 0)]), 'chi')).toBe(true);
    expect(can(ofRehearsal('kept', wishes), 'chi')).toBe(false);
    const full = ['t1', 't2', 't3', 't4'].map((id, i) =>
      time(id, 20 + i, { binh: 'yes' }, 'binh'),
    );
    expect(can(ofRehearsal('asked', full), 'chi')).toBe(false);
    expect(can(ofRehearsal('asked', full.slice(1)), 'chi')).toBe(true);
  });

  it('is over once the rehearsal has begun or no wish is left', () => {
    const begun = { ...rehearsal, ...setAt(0), replies };
    const row = ofRehearsal('open', wishes);
    expect(otherTimes(row, begun, cast, admin())).toEqual({
      again: null,
      canSuggestTime: false,
    });
    expect(otherTimes(row, begun, cast, reader('an')).canSuggestTime).toBe(
      false,
    );
    const unwanted = ofRehearsal('asked', wishes.slice(2));
    expect(otherTimes(unwanted, rehearsal, cast, admin()).again).toBeNull();
  });
});
