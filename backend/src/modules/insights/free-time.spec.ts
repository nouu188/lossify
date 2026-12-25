import { freeTime as count } from './free-time';
import type { FreeBlock } from './free-time';

const freeTime = (blocks: FreeBlock[], now: number, tz: string) =>
  count(blocks, [], now, tz);
const HCM = 'Asia/Ho_Chi_Minh';
/** A Wednesday. */
const NOW = Date.parse('2026-12-23T15:30:00+07:00');

const block = (memberId: string, start: string, end: string): FreeBlock => ({
  memberId,
  startsAt: new Date(start),
  endsAt: new Date(end),
});
const local = (memberId: string, day: string, from: string, to: string) =>
  block(memberId, `${day}T${from}:00+07:00`, `${day}T${to}:00+07:00`);
const cell = (
  { cells }: ReturnType<typeof freeTime>,
  weekday: number,
  hour: number,
) => cells.find((c) => c.weekday === weekday && c.hour === hour)?.people;

describe('freeTime', () => {
  it('has a cell for every hour of the week, also without any free time', () => {
    const nothing = freeTime([], NOW, HCM);
    expect(nothing.cells).toHaveLength(7 * 24);
    expect(nothing.cells[0]).toEqual({ weekday: 1, hour: 0, people: 0 });
    expect(nothing.cells.at(-1)).toEqual({ weekday: 7, hour: 23, people: 0 });
    expect(nothing).toMatchObject({ marked: 0, best: null });
  });

  it('counts whole hours only, on average over the next two such weekdays', () => {
    const free = freeTime(
      [
        local('an', '2026-12-25', '19:00', '21:00'),
        local('an', '2027-01-01', '19:00', '21:00'),
        local('lan', '2026-12-25', '19:30', '21:00'),
      ],
      NOW,
      HCM,
    );
    expect([18, 19, 20, 21].map((hour) => cell(free, 5, hour))).toEqual([
      0, 1, 1.5, 0,
    ]);
    expect(free.marked).toBe(2);
  });

  it('looks at hours that have not begun: today counts from the next one on', () => {
    const today = freeTime(
      [local('an', '2026-12-23', '15:00', '17:00')],
      NOW,
      HCM,
    );
    expect([15, 16].map((hour) => cell(today, 3, hour))).toEqual([0, 0.5]);
    // The second Wednesday at 15:00 is two weeks from today, the second one at 16:00 next week.
    const later = freeTime(
      [local('an', '2027-01-06', '15:00', '17:00')],
      NOW,
      HCM,
    );
    expect([15, 16].map((hour) => cell(later, 3, hour))).toEqual([0.5, 0]);
  });

  it('counts somebody as marked only for time in the next two weeks', () => {
    const { marked } = freeTime(
      [
        local('over', '2026-12-23', '12:00', '15:00'),
        local('now', '2026-12-23', '12:00', '16:00'),
        local('at night', '2026-12-24', '01:00', '02:00'),
        local('later', '2027-01-06', '16:00', '18:00'),
      ],
      NOW,
      HCM,
    );
    expect(marked).toBe(2);
  });

  it('finds the two hours when most people are free from start to end', () => {
    const free = freeTime(
      [
        // Three people at 19:00, but nobody of them stays.
        ...['a', 'b', 'c'].map((id) =>
          local(id, '2026-12-25', '19:00', '20:00'),
        ),
        ...['d', 'e'].map((id) => local(id, '2026-12-26', '14:00', '17:00')),
        local('f', '2026-12-26', '15:00', '17:00'),
      ],
      NOW,
      HCM,
    );
    expect(free.best).toMatchObject({
      weekday: 6,
      fromHour: 15,
      toHour: 17,
      people: 1.5,
    });
  });

  it('says how many are free each time, and what is booked then', () => {
    const rehearsal = (day: string, from: string, to: string) =>
      local('', day, from, to);
    const { best } = count(
      [
        local('an', '2026-12-25', '19:00', '21:00'),
        local('an', '2027-01-01', '19:00', '21:00'),
        local('lan', '2027-01-01', '18:00', '21:00'),
      ],
      [
        rehearsal('2026-12-25', '17:00', '19:00'), // over when it begins
        rehearsal('2026-12-25', '20:00', '22:00'),
        rehearsal('2026-12-25', '19:30', '20:00'),
        rehearsal('2026-12-26', '19:00', '21:00'),
      ],
      NOW,
      HCM,
    );
    expect(best?.next).toEqual([
      { startsAt: '2026-12-25T12:00:00.000Z', people: 1, booked: 2 },
      { startsAt: '2027-01-01T12:00:00.000Z', people: 2, booked: 0 },
    ]);
  });

  it('names no best time when nobody has two hours', () => {
    const { best, marked } = freeTime(
      [
        local('an', '2026-12-25', '19:00', '20:30'),
        // Two hours, but not from a full hour on.
        local('lan', '2026-12-25', '21:30', '23:30'),
      ],
      NOW,
      HCM,
    );
    expect({ best, marked }).toEqual({ best: null, marked: 2 });
  });

  it('knows the hours at night and before seven as well', () => {
    const late = block(
      'an',
      '2026-12-25T22:00:00+07:00',
      '2026-12-26T01:00:00+07:00',
    );
    const free = freeTime(
      [late, local('lan', '2026-12-25', '05:00', '06:00')],
      NOW,
      HCM,
    );
    expect([5, 21, 22, 23].map((hour) => cell(free, 5, hour))).toEqual([
      0.5, 0, 0.5, 0.5,
    ]);
    // The part after midnight stands in the row of the next day.
    expect(cell(free, 6, 0)).toBe(0.5);
    expect(free.best).toMatchObject({ weekday: 5, fromHour: 22, toHour: 24 });
  });

  it('goes by the clock on the wall when it changes in between', () => {
    const tz = 'Europe/Berlin';
    const now = Date.parse('2026-10-21T12:00:00Z');
    const free = freeTime(
      [
        // 19:00 in Berlin on both Thursdays, before and after the change on 25 October.
        block('an', '2026-10-22T17:00:00Z', '2026-10-22T19:00:00Z'),
        block('an', '2026-10-29T18:00:00Z', '2026-10-29T20:00:00Z'),
      ],
      now,
      tz,
    );
    expect([18, 19, 20, 21].map((hour) => cell(free, 4, hour))).toEqual([
      0, 1, 1, 0,
    ]);
    expect(free.best).toMatchObject({
      weekday: 4,
      fromHour: 19,
      toHour: 21,
      people: 1,
    });
  });
});
