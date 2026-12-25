import { Logger } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import { BackgroundJobs } from './background-jobs';

describe('BackgroundJobs', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  const claims: (() => void)[] = [];
  const setup = (online: { isMine: boolean } | null) => {
    claims.length = 0;
    const onClaim = (work: () => void) => claims.push(work);
    const prisma = { online: online && Object.assign(online, { onClaim }) };
    return new BackgroundJobs(prisma as unknown as PrismaService, 60_000);
  };
  const ran: string[] = [];
  const job = (name: string) => () => {
    ran.push(name);
    return Promise.resolve();
  };
  beforeEach(() => (ran.length = 0));

  it('run at the start and then as often as they say, with a database that is a file', async () => {
    const jobs = setup(null);
    jobs.every(1_000, 'a', job('a'), job('first a'));
    expect(ran).toEqual(['first a']);
    await jest.advanceTimersByTimeAsync(2_000);
    expect(ran).toEqual(['first a', 'a', 'a']);
    jobs.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(5_000);
    expect(ran).toHaveLength(3);
  });

  it('wait online until somebody has used the server for a minute, and never take it over', async () => {
    const online = { isMine: false };
    const jobs = setup(online);
    jobs.every(600_000, 'a', job('a'), job('first a'));
    jobs.every(600_000, 'b', job('b'));
    await jest.advanceTimersByTimeAsync(3_000_000);
    expect(ran).toEqual([]);

    for (const claim of claims) claim();
    await jest.advanceTimersByTimeAsync(60_000);
    // Somebody else has taken over meanwhile.
    expect(ran).toEqual([]);
    online.isMine = true;
    for (const claim of claims) claim();
    await jest.advanceTimersByTimeAsync(59_000);
    expect(ran).toEqual([]);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(ran).toEqual(['first a', 'b']);
    // It was away for a moment and has it again: no second first time.
    for (const claim of claims) claim();
    await jest.advanceTimersByTimeAsync(61_000);
    expect(ran).toHaveLength(2);
    online.isMine = false;
    await jest.advanceTimersByTimeAsync(3_000_000);
    expect(ran).toHaveLength(2);
    jobs.onModuleDestroy();
  });

  it('run one after the other online, and one that fails stops no other', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const online = { isMine: true };
    const jobs = setup(online);
    let end = () => {};
    jobs.every(
      600_000,
      'slow',
      () => new Promise((done) => (end = () => done(1))),
    );
    jobs.every(600_000, 'broken', () => Promise.reject(new Error('no')));
    jobs.every(600_000, 'last', job('last'));
    for (const claim of claims) claim();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(ran).toEqual([]);
    end();
    await jest.advanceTimersByTimeAsync(1);
    expect(ran).toEqual(['last']);
    expect(error).toHaveBeenCalledWith('broken failed', expect.anything());
    jobs.onModuleDestroy();
  });
});
