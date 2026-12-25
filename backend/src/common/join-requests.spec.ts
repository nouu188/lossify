import { DAY, HOUR } from '../contracts/logic';
import {
  askAgainAt,
  isGone,
  markRequests,
  partsOfClub,
  toMyJoinRequest,
} from './join-requests';

const ZONE = 'Asia/Ho_Chi_Minh';
/** Midnight in the zone of the club. The rest of the day counts from it. */
const NOW = Date.parse('2026-12-25T00:00:00+07:00');
const day = (days: number, hours = 0) =>
  new Date(NOW + days * DAY + hours * HOUR);

describe('when somebody can ask again', () => {
  it('is 14 days after the "no", or 30 after they asked when that is sooner', () => {
    const from = (createdAt: Date, declinedAt: Date) =>
      askAgainAt({ createdAt, declinedAt }, ZONE);
    expect(from(day(-3), day(-1))).toEqual(day(13));
    expect(from(day(-28), day(-1))).toEqual(day(2));
    // Removed by an admin: both at once.
    expect(from(day(0), day(0))).toEqual(day(14));
  });

  it('is all of that day, because the page names no hour', () => {
    const evening = { createdAt: day(-3), declinedAt: day(0, 20) };
    expect(askAgainAt(evening, ZONE)).toEqual(day(14));
    expect(isGone(evening, ZONE, day(14, -1).getTime())).toBe(false);
    expect(isGone(evening, ZONE, day(14, 7).getTime())).toBe(true);
    // Another club is somewhere else, and its day began earlier or later.
    expect(askAgainAt(evening, 'Europe/Berlin')).toEqual(day(14, 6));
  });

  it('is never the question while the request waits', () => {
    const old = { createdAt: day(-31), declinedAt: null };
    expect(askAgainAt(old, ZONE)).toBeNull();
    expect(isGone(old, ZONE, NOW)).toBe(false);
  });

  it('counts from that moment on, not from the clean-up', () => {
    const declined = { createdAt: day(-14), declinedAt: day(-14) };
    expect(isGone(declined, ZONE, NOW - 1)).toBe(false);
    expect(isGone(declined, ZONE, NOW)).toBe(true);
  });
});

it('shows somebody only a request that still means something', () => {
  jest.useFakeTimers({ now: NOW });
  const mine = (request: Parameters<typeof toMyJoinRequest>[0]) =>
    toMyJoinRequest(request, ZONE);
  const row = {
    id: 'r1',
    workspaceId: 'w1',
    userId: 'u1',
    capabilities: [],
    note: null,
    createdAt: day(-2),
    declinedAt: null,
  };
  const createdAt = day(-2).toISOString();
  expect(mine(null)).toBeNull();
  expect(mine(row)).toEqual({
    id: 'r1',
    createdAt,
    askAgainAt: null,
  });
  expect(mine({ ...row, declinedAt: day(-1) })).toEqual({
    id: 'r1',
    createdAt,
    askAgainAt: day(13).toISOString(),
  });
  expect(mine({ ...row, declinedAt: day(-15) })).toBeNull();
  jest.useRealTimers();
});

it('keeps only parts that the club has, in its spelling', () => {
  const parts = ['Hát chính', 'Bass', 'Trống'];
  expect(partsOfClub(['trống', ' BASS ', 'Đàn bầu'], parts)).toEqual([
    'Bass',
    'Trống',
  ]);
  expect(partsOfClub([], parts)).toEqual([]);
});

describe('whom to look at twice', () => {
  const marks = (
    names: string[],
    members: string[] = [],
    removed: string[] = [],
  ) => [
    ...markRequests(
      names.map((name) => ({ userId: name, name })),
      members,
      new Set(removed),
    ).values(),
  ];

  it('is a name that somebody in the club has, however it is written', () => {
    expect(
      marks(['Quang Huy', 'Hải Đăng', 'QUÂN'], ['quảng  huy', 'Minh']),
    ).toEqual(['same-name', null, null]);
  });

  it('is everybody who waits under one name', () => {
    expect(marks(['Mai Anh', 'mai-anh', 'Mai'])).toEqual([
      'same-name',
      'same-name',
      null,
    ]);
  });

  it('is before all somebody whom an admin removed', () => {
    expect(marks(['Mai', 'Lan'], ['Mai'], ['Mai'])).toEqual(['removed', null]);
  });
});
