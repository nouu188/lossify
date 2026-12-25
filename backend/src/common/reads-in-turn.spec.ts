import type { Request, Response } from 'express';
import { EventEmitter } from 'node:events';
import { readsInTurn } from './reads-in-turn';

const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

describe('readsInTurn', () => {
  let started: string[];
  let handler: ReturnType<typeof readsInTurn>;
  beforeEach(() => {
    started = [];
    handler = readsInTurn();
  });

  const ask = (name: string, who = name, method = 'GET', path = '/me') => {
    const res = Object.assign(new EventEmitter(), { destroyed: false });
    const req = { method, path, headers: { cookie: who }, ip: '::1' };
    void handler(req as Request, res as unknown as Response, () => {
      started.push(name);
    });
    return {
      done: async () => {
        res.destroyed = true;
        res.emit('close');
        await nextTurn();
      },
    };
  };

  it('lets four reads run, the others in the order in which they came, and everything else at once', async () => {
    const reads = Array.from({ length: 6 }, (_, i) => ask(`read ${i}`));
    ask('save', 'tam', 'PATCH');
    ask('live', 'tam', 'GET', '/events');
    ask('last', 'tam', 'GET', '/events/last');
    ask('health', '', 'GET', '/health');
    ask('folder', 'tam', 'GET', '/spaces/1/pictures/2/files');
    ask('names', 'tam', 'GET', '/spaces/1/pictures/sort/names');
    const first = ['read 0', 'read 1', 'read 2', 'read 3'];
    const free = ['save', 'live', 'last', 'health', 'folder', 'names'];
    expect(started).toEqual([...first, ...free]);
    await reads[2].done();
    expect(started.slice(10)).toEqual(['read 4']);
    await reads[0].done();
    expect(started.slice(10)).toEqual(['read 4', 'read 5']);
    for (const read of reads) await read.done();
    Array.from({ length: 5 }, (_, i) => ask(`later ${i}`));
    expect(started.slice(12)).toHaveLength(4);
  });

  it('gives somebody who asks for a hundred things no more turns than the others', async () => {
    const many = Array.from({ length: 100 }, (_, i) => ask(`${i}`, 'script'));
    ask('tam');
    ask('minh');
    await many[0].done();
    await many[1].done();
    await many[2].done();
    expect(started.slice(4)).toEqual(['4', 'tam', 'minh']);
  });

  it('does not begin with what nobody waits for any more', async () => {
    const reads = Array.from({ length: 6 }, (_, i) => ask(`${i}`));
    await reads[4].done();
    await reads[0].done();
    await nextTurn();
    expect(started).toEqual(['0', '1', '2', '3', '5']);
  });

  it('gives the turn of one that waits for somebody outside to the next, once', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    try {
      const slow = Array.from({ length: 4 }, (_, i) => ask(`slow ${i}`));
      const reads = Array.from({ length: 6 }, (_, i) => ask(`${i}`));
      jest.advanceTimersByTime(1_000);
      await nextTurn();
      expect(started.slice(4)).toEqual(['0', '1', '2', '3']);
      for (const one of slow) await one.done();
      expect(started.slice(4)).toHaveLength(4);
      await reads[0].done();
      expect(started.slice(4)).toHaveLength(5);
    } finally {
      jest.useRealTimers();
    }
  });
});
