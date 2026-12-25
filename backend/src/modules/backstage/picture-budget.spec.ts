import { Logger } from '@nestjs/common';
import { envSchema } from '../../config/env';
import { PictureBudget } from './picture-budget';
import type { PictureStore } from './picture-store';

let mockSent = 0;
jest.mock('../../common/bytes-sent', () => ({ bytesSent: () => mockSent }));

const MB = 1_000_000;
const DECEMBER = Date.parse('2026-12-25T10:00:00Z');
const JANUARY = Date.parse('2027-01-01T00:00:00Z');

describe('PictureBudget', () => {
  const months: Record<string, number> = {};
  const store = {
    sentIn: jest.fn((month: string) => Promise.resolve(months[month] ?? 0)),
    addSent: jest.fn((month: string, bytes: number) => {
      months[month] = (months[month] ?? 0) + bytes;
      return Promise.resolve();
    }),
  };
  const send = (bytes: number) => void (mockSent += bytes);
  const made: PictureBudget[] = [];
  const budget = (SENT_MAX_MB = '100') => {
    const it = new PictureBudget(
      store as unknown as PictureStore,
      envSchema.parse({ SENT_MAX_MB }),
    );
    made.push(it);
    return it;
  };
  beforeEach(() => {
    jest.useFakeTimers({ now: DECEMBER });
    for (const month of Object.keys(months)) delete months[month];
    jest.clearAllMocks();
  });
  afterEach(async () => {
    for (const it of made.splice(0)) await it.onApplicationShutdown();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const refusal = (reason: string) =>
    expect.objectContaining({
      status: 503,
      because: { reason, values: { from: '2027-01-01' } },
      extras: { retryAfter: (JANUARY - DECEMBER) / 1_000 },
    }) as Error;

  it('stops the large ones first, then all, until the next month', async () => {
    // What was sent before counts for whoever sent it.
    send(500 * MB);
    const it = budget();
    send(69 * MB);
    expect(await it.paused()).toBeNull();
    await it.assertOpen('picture');

    send(1 * MB);
    const large = { what: 'large', until: '2027-01-01' };
    expect(await it.paused()).toEqual(large);
    await expect(it.assertOpen('picture')).rejects.toEqual(
      refusal('pictures/large-paused'),
    );
    await it.assertOpen('small');

    send(14 * MB);
    const all = { what: 'all', until: '2027-01-01' };
    expect(await it.paused()).toEqual(all);
    for (const size of ['picture', 'small'] as const)
      await expect(it.assertOpen(size)).rejects.toEqual(
        refusal('pictures/paused'),
      );

    jest.setSystemTime(JANUARY);
    expect(await it.paused()).toBeNull();
    await it.assertOpen('picture');
    await jest.advanceTimersByTimeAsync(0);
    expect(months).toEqual({ '2026-12': 84 * MB });
  });

  it('sends all in one file only when they fit', async () => {
    const it = budget();
    send(50 * MB);
    await it.assertRoomFor(19 * MB);
    await expect(it.assertRoomFor(20 * MB)).rejects.toEqual(
      refusal('pictures/large-paused'),
    );
  });

  it('remembers over a start, and writes at most once a minute', async () => {
    const first = budget();
    first.onApplicationBootstrap();
    for (let i = 0; i < 20; i++) {
      send(1 * MB);
      await jest.advanceTimersByTimeAsync(6_000);
    }
    expect(store.addSent.mock.calls).toEqual([
      ['2026-12', 10 * MB],
      ['2026-12', 10 * MB],
    ]);
    // Nobody is here, only somebody asks whether the server runs.
    send(1_000);
    await jest.advanceTimersByTimeAsync(3_600_000);
    expect(store.addSent).toHaveBeenCalledTimes(2);
    // Another one takes over while this one is still there.
    const second = budget('30');
    expect(await second.paused()).toBeNull();
    await first.onApplicationShutdown();
    await second.onApplicationShutdown();
    expect(months['2026-12']).toBe(20 * MB + 1_000);
    send(1 * MB);
    expect(await budget('28').paused()).toMatchObject({ what: 'large' });
  });

  it('counts again what could not be written', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const it = budget();
    it.onApplicationBootstrap();
    store.addSent.mockRejectedValueOnce(new Error('away'));
    store.sentIn.mockRejectedValueOnce(new Error('away'));
    send(11 * MB);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(months).toEqual({});
    send(1 * MB);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(months).toEqual({ '2026-12': 12 * MB });
    expect(await it.paused()).toBeNull();
  });

  it('holds up no list when nobody knows, but sends nothing then', async () => {
    store.sentIn.mockRejectedValue(new Error('away'));
    const it = budget();
    expect(await it.paused()).toBeNull();
    await expect(it.assertOpen('small')).rejects.toThrow('away');
    store.sentIn.mockReturnValue(new Promise<number>(() => {}));
    const asked = it.paused();
    await jest.advanceTimersByTimeAsync(1_000);
    expect(await asked).toBeNull();
    store.sentIn.mockImplementation((month) =>
      Promise.resolve(months[month] ?? 0),
    );
  });

  it('does nothing on a server of your own', async () => {
    const it = budget('0');
    it.onApplicationBootstrap();
    send(900_000 * MB);
    await jest.advanceTimersByTimeAsync(120_000);
    await it.assertOpen('picture');
    await it.assertRoomFor(900_000 * MB);
    expect(await it.paused()).toBeNull();
    await it.onApplicationShutdown();
    expect(store.sentIn).not.toHaveBeenCalled();
    expect(store.addSent).not.toHaveBeenCalled();
  });
});
