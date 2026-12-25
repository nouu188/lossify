import { Logger } from '@nestjs/common';
import { existsSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Fault } from '../../../test/helpers/fake-turso';
import {
  TOKEN,
  copyOf,
  everything,
  migrated,
  onlineLab,
} from '../../../test/helpers/online';
import type { PrismaClient } from '../../generated/prisma/client';
import { NoAnswer } from './hrana';
import type { OnlineDatabase } from './online-database';
import { countSaves } from './saved-so-far';

type Lab = Awaited<ReturnType<typeof onlineLab>>;

describe('A database online', () => {
  let lab: Lab;
  const logged: string[] = [];
  const onNews = jest.fn();
  beforeAll(() => void migrated(), 60_000);
  beforeEach(async () => {
    logged.length = 0;
    onNews.mockClear();
    for (const how of ['log', 'warn', 'error'] as const)
      jest
        .spyOn(Logger.prototype, how)
        .mockImplementation((...said: unknown[]) => {
          logged.push(String(said[0]));
        });
    lab = await onlineLab();
  });
  afterEach(async () => {
    await lab.close();
    // It opens everything in the database.
    expect(logged.join('\n')).not.toContain(TOKEN);
    jest.restoreAllMocks();
  });

  /** Two changes that belong together. */
  const add = (prisma: PrismaClient, email: string) =>
    prisma.$transaction(async (tx) => {
      await tx.user.create({ data: { email, name: 'first' } });
      await tx.user.updateMany({ where: { email }, data: { name: 'second' } });
    });
  const here = (prisma: PrismaClient, email: string) =>
    prisma.user.count({ where: { email } });
  const there = (email: string) =>
    lab.turso.db
      .prepare('SELECT count(*) FROM "User" WHERE email = ?')
      .pluck()
      .get(email);
  const same = (online: OnlineDatabase) =>
    expect(copyOf(online)).toEqual(everything(lab.turso.db));
  /** What somebody hears who could not save. */
  const refusal = (reason: string, saved: 'no' | 'unknown') =>
    expect.objectContaining({
      problem: expect.objectContaining({
        status: 503,
        because: expect.objectContaining({ reason }) as unknown,
        extras: { saved },
      }) as unknown,
    }) as Error;

  it('is read here, without asking it, and saved with one request', async () => {
    const { prisma, online } = lab.open();
    await prisma.user.count();
    lab.turso.resetCounts();
    await prisma.member.findMany({ include: { user: true, workspace: true } });
    await prisma.$transaction([prisma.user.count(), prisma.member.count()]);
    expect(lab.turso.counts.requests).toBe(0);

    await prisma.workspace.create({
      data: {
        name: 'Câu lạc bộ',
        parts: ['Hát chính'],
        members: { create: { email: 'a@x', role: 'admin', capabilities: [] } },
      },
    });
    await add(prisma, 'a@x');
    expect(lab.turso.counts.requests).toBe(2);
    // Nothing is sent for what changes nothing.
    await prisma.user.updateMany({ where: { id: 'no' }, data: { name: 'x' } });
    await prisma.$transaction((tx) =>
      tx.session.deleteMany({ where: { id: 'no' } }),
    );
    expect(lab.turso.counts.requests).toBe(2);
    same(online);
  });

  it('refuses with the same codes as a file, and undoes a transaction', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    const code = (work: Promise<unknown>) =>
      work.then(
        () => 'saved',
        (error: { code: string }) => error.code,
      );
    const user = { email: 'a@x', name: 'again' };
    expect(await code(prisma.user.create({ data: user }))).toBe('P2002');
    const session = { id: 's', userId: 'nobody', expiresAt: new Date() };
    expect(await code(prisma.session.create({ data: session }))).toBe('P2003');
    const nobody = { where: { id: 'nobody' }, data: { name: 'x' } };
    expect(await code(prisma.user.update(nobody))).toBe('P2025');

    lab.turso.resetCounts();
    const work = prisma.$transaction(async (tx) => {
      await tx.user.create({ data: { email: 'b@x', name: 'b' } });
      throw new Error('changed my mind');
    });
    await expect(work).rejects.toThrow('changed my mind');
    expect(lab.turso.counts.requests).toBe(0);
    same(online);
  });

  it('takes along what points to a deleted row, on both sides', async () => {
    const { prisma, online } = lab.open();
    const user = await prisma.user.create({
      data: {
        email: 'a@x',
        name: 'a',
        sessions: { create: { id: 's', expiresAt: new Date() } },
      },
    });
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.session.count()).toBe(0);
    same(online);
  });

  it.each<[Fault[]]>([
    [['cut-before']],
    [['cut-after']],
    [['busy']],
    [['expired']],
    [['bad-gateway']],
    [['silent']],
    [['cut-after', 'cut-before']],
    [['cut-after', 'silent']],
    [['silent', 'busy']],
    [['twice']],
    [['cut-before', 'twice']],
    [['done-timeout']],
    [['done-empty']],
    [['done-timeout', 'cut-before', 'twice']],
  ])('saves once when the line has trouble: %j', async (faults) => {
    const { prisma, online } = lab.open();
    await prisma.user.count();
    lab.turso.fail(...faults);
    await add(prisma, 'a@x');
    expect([there('a@x'), await here(prisma, 'a@x')]).toEqual([1, 1]);
    await add(prisma, 'b@x');
    same(online);
  });

  it('does not take another save under its name for the one that it sends', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    // Whatever that was: the number is one higher, and this process does not know of it.
    lab.turso.db.exec('UPDATE _lossify_writer SET seq = seq + 1');
    lab.turso.fail('cut-before');
    await expect(add(prisma, 'b@x')).rejects.toEqual(
      refusal('database-away', 'unknown'),
    );
    expect([there('b@x'), await here(prisma, 'b@x')]).toEqual([0, 0]);
    await add(prisma, 'b@x');
    same(online);
  });

  it('does not say "no" when it can not ask whether it was sent twice', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    lab.turso.fail('twice', 'cut-before');
    await expect(add(prisma, 'b@x')).rejects.toEqual(
      refusal('database-away', 'unknown'),
    );
    expect([there('b@x'), await here(prisma, 'b@x')]).toEqual([1, 1]);
    same(online);
  });

  it('is not taken from itself by a request that arrives late', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    lab.turso.fail('cut-before', 'cut-before', 'cut-before', 'late', 'late');
    await add(prisma, 'b@x').catch(() => {});
    expect(await here(prisma, 'a@x')).toBe(1);
    await sleep(3_100);
    await here(prisma, 'a@x');
    await sleep(200);
    expect(online.isMine).toBe(true);
    await lab.turso.arrive();
    await add(prisma, 'c@x');
    await online.look();
    expect(await here(prisma, 'c@x')).toBe(1);
    same(online);
  }, 10_000);

  describe('that gets a save long after nobody waits for it any more', () => {
    const late = async () => {
      const server = lab.open();
      await server.prisma.user.count();
      lab.turso.fail('late', 'cut-before', 'cut-before');
      await expect(add(server.prisma, 'late@x')).rejects.toEqual(
        refusal('database-away', 'unknown'),
      );
      return server;
    };

    it('does not save it: people have seen that it was not there', async () => {
      const { prisma, online } = await late();
      expect(await here(prisma, 'late@x')).toBe(0);
      await lab.turso.arrive();
      expect(there('late@x')).toBe(0);
      await add(prisma, 'late@x');
      same(online);
    });

    it('does not take it for the one that is on its way now', async () => {
      const { prisma, online } = await late();
      await prisma.user.count();
      lab.turso.fail('cut-before');
      const next = add(prisma, 'b@x');
      // Before its second try.
      while (lab.turso.left() > 0) await sleep(1);
      await lab.turso.arrive();
      await next;
      expect([there('late@x'), there('b@x')]).toEqual([0, 1]);
      same(online);
    });

    it('shows it when it came before anybody asked again', async () => {
      const { prisma, online } = await late();
      await lab.turso.arrive();
      expect([there('late@x'), await here(prisma, 'late@x')]).toEqual([1, 1]);
      same(online);
    });
  });

  it('tells everybody when something was saved that nobody has told them', async () => {
    const { prisma, online } = lab.open();
    online.watch({ isInUse: () => true, onTaken: jest.fn(), onNews });
    await add(prisma, 'a@x');
    lab.turso.fail('cut-before', 'cut-before', 'cut-before');
    await add(prisma, 'b@x').catch(() => {});
    expect(await here(prisma, 'b@x')).toBe(0);
    // Nothing was saved, so there is no news.
    expect(onNews).not.toHaveBeenCalled();
    lab.turso.fail('cut-after', 'cut-before', 'cut-before');
    await add(prisma, 'b@x').catch(() => {});
    expect(await here(prisma, 'b@x')).toBe(1);
    expect(onNews).toHaveBeenCalledTimes(1);
    // Changed by hand: the number of saves does not say so.
    lab.turso.db.exec(
      `UPDATE "User" SET email = 'moved@x' WHERE email = 'a@x'`,
    );
    const rename = { where: { email: 'a@x' }, data: { name: 'x' } };
    await prisma.user.updateMany(rename);
    expect(onNews).toHaveBeenCalledTimes(2);
  });

  it('does not say that it is starting when it is refused for a reason that nobody knows', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    lab.turso.resetCounts();
    lab.turso.fail('odd');
    await expect(add(prisma, 'b@x')).rejects.toEqual(
      refusal('database-away', 'no'),
    );
    expect(lab.turso.counts.requests).toBe(1);
    expect(logged.join()).toContain('Not today (ODD)');
    await add(prisma, 'b@x');
    same(online);
  });

  it('saves again with the first try once a limit is lifted', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    lab.turso.fail('cut-before', 'cut-before', 'cut-before');
    await add(prisma, 'b@x').catch(() => {});
    lab.turso.fail('blocked-writes');
    await expect(add(prisma, 'b@x')).rejects.toEqual(
      refusal('database-full', 'no'),
    );
    await sleep(3_100);
    await add(prisma, 'b@x');
    same(online);
  }, 10_000);

  it('says that nothing is saved when it cannot be reached, and reading goes on', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    // Nobody listens there.
    const { url } = (online as unknown as { remote: { url: URL } }).remote;
    const { port } = url;
    url.port = '1';
    await expect(add(prisma, 'b@x')).rejects.toEqual(
      refusal('database-away', 'no'),
    );
    expect([there('b@x'), await here(prisma, 'b@x')]).toEqual([0, 0]);
    expect(await here(prisma, 'a@x')).toBe(1);
    // It is known that nothing arrived, so nothing has to be fetched again.
    expect(online.isMine).toBe(true);
    url.port = port;
    await add(prisma, 'b@x');
    same(online);
    expect(logged.filter((line) => /No answer/.test(line))).toHaveLength(1);
  });

  it('says that nobody knows when it was saved without an answer, and finds out', async () => {
    const { prisma, online } = lab.open();
    await prisma.user.count();
    lab.turso.fail('cut-after', 'cut-before', 'cut-before');
    await expect(add(prisma, 'a@x')).rejects.toEqual(
      refusal('database-away', 'unknown'),
    );
    expect([there('a@x'), await here(prisma, 'a@x')]).toEqual([1, 1]);
    await add(prisma, 'b@x');
    same(online);
  });

  it('gives up after three silent tries, and keeps nobody waiting for its own silence', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    lab.turso.fail(...Array<Fault>(8).fill('silent'));
    const started = Date.now();
    const first = add(prisma, 'b@x').catch((error: Error) => error);
    await sleep(400);
    // The first try is over. Whoever comes now does not wait for the other two.
    const second = await add(prisma, 'c@x').catch((error: Error) => error);
    expect(second).toEqual(refusal('database-away', 'no'));
    expect(Date.now() - started).toBeLessThan(800);
    expect(await first).toEqual(refusal('database-away', 'unknown'));

    // The fourth silent one: whether it was saved can not be asked. People read what was true last.
    expect(await here(prisma, 'a@x')).toBe(1);
    const asked = Date.now();
    expect(await here(prisma, 'b@x')).toBe(0);
    await expect(add(prisma, 'd@x')).rejects.toEqual(
      refusal('database-away', 'no'),
    );
    expect(Date.now() - asked).toBeLessThan(100);

    lab.turso.recover();
    await sleep(3_100);
    await here(prisma, 'a@x');
    await sleep(200);
    await add(prisma, 'e@x');
    expect(online.isMine).toBe(true);
    same(online);
  }, 15_000);

  it.each<[Fault]>([['blocked'], ['blocked-writes']])(
    'goes on reading when a limit of the plan is reached: %s',
    async (fault) => {
      const { prisma, online } = lab.open();
      await add(prisma, 'a@x');
      lab.turso.fail(fault);
      await expect(add(prisma, 'b@x')).rejects.toEqual(
        refusal('database-full', 'no'),
      );
      expect(await here(prisma, 'a@x')).toBe(1);
      expect(online.isMine).toBe(true);
      await add(prisma, 'b@x');
      same(online);
    },
  );

  it('is read as it was at the start when a limit was reached before', async () => {
    const { prisma } = lab.open();
    await prisma.$connect();
    lab.turso.fail('blocked-writes', 'blocked-writes');
    expect(await prisma.user.count()).toBe(0);
    await expect(add(prisma, 'a@x')).rejects.toEqual(
      refusal('database-full', 'no'),
    );
  });

  it('shows what it was while a save is on its way', async () => {
    const { prisma } = lab.open({ patienceMs: 5_000 });
    await prisma.user.count();
    lab.turso.setDelay(400);
    const save = add(prisma, 'a@x');
    await sleep(100);
    const asked = Date.now();
    expect(await here(prisma, 'a@x')).toBe(0);
    expect(Date.now() - asked).toBeLessThan(200);
    await save;
    expect(await here(prisma, 'a@x')).toBe(1);
  });

  /** The disk of the copy is full: its own COMMIT fails once. */
  const failOnce = (online: OnlineDatabase) => {
    type Run = (query: { sql: string }) => Promise<unknown>;
    const { writer } = online as unknown as {
      writer: { startTransaction: () => Promise<{ executeRaw: Run }> };
    };
    const start = writer.startTransaction.bind(writer);
    writer.startTransaction = async () => {
      const tx = await start();
      const run = tx.executeRaw.bind(tx);
      tx.executeRaw = (query) => {
        if (query.sql !== 'COMMIT') return run(query);
        writer.startTransaction = start;
        return Promise.reject(new Error('disk full'));
      };
      return tx;
    };
  };
  it('has saved what is online, even when the copy fails: everything is fetched again', async () => {
    const { prisma, online } = lab.open();
    await prisma.user.count();
    failOnce(online);
    await add(prisma, 'a@x');
    expect([there('a@x'), await here(prisma, 'a@x')]).toEqual([1, 1]);
    failOnce(online);
    await prisma.user.create({ data: { email: 'b@x', name: 'alone' } });
    expect([there('b@x'), await here(prisma, 'b@x')]).toEqual([1, 1]);

    // Without an answer now, it is fetched before the next use.
    failOnce(online);
    const save = add(prisma, 'c@x');
    lab.turso.fail('cut-after', 'cut-before', 'silent');
    await save.catch(() => {});
    expect([there('c@x'), await here(prisma, 'c@x')]).toEqual([1, 1]);
    same(online);
  });

  it('fetches everything again when somebody changed it by hand', async () => {
    const { prisma, online } = lab.open();
    await add(prisma, 'a@x');
    lab.turso.db.exec(`UPDATE "User" SET email = 'moved@x'`);
    // The copy finds a row, the database finds none.
    await prisma.user.updateMany({
      where: { email: 'a@x' },
      data: { name: 'x' },
    });
    expect(await here(prisma, 'moved@x')).toBe(1);
    same(online);

    lab.turso.db.exec(`UPDATE "User" SET email = 'taken@x'`);
    const user = { data: { email: 'taken@x', name: 'x' } };
    await expect(prisma.user.create(user)).rejects.toEqual(
      refusal('server-waking', 'no'),
    );
    await expect(prisma.user.create(user)).rejects.toMatchObject({
      code: 'P2002',
    });
    same(online);
  });

  describe('that two processes use', () => {
    const holder = () =>
      lab.turso.db.prepare('SELECT holder FROM _lossify_writer').pluck().get();

    it('is let go also by the one that never heard whether it has it', async () => {
      const [old, next] = [lab.open({ turnMs: 0 }), lab.open()];
      await add(old.prisma, 'a@x');
      await add(next.prisma, 'b@x');
      await old.online.look();
      // Somebody still asks the old one. It takes the database, and the answer does not get back.
      lab.turso.fail('cut-after', 'cut-after');
      await here(old.prisma, 'a@x').catch(() => {});
      expect(holder()).not.toBe('');
      lab.turso.fail('cut-before');
      await old.prisma.$disconnect();
      expect(holder()).toBe('');
      await next.online.look();
      expect(await here(next.prisma, 'b@x')).toBe(1);
      await add(next.prisma, 'c@x');
      same(next.online);
    });

    it('shows nothing older than what the one before has confirmed, also while there is no answer', async () => {
      const [old, next] = [lab.open(), lab.open()];
      await add(old.prisma, 'a@x');
      await next.prisma.$connect();
      await add(old.prisma, 'b@x');
      await old.prisma.$disconnect();
      lab.turso.fail('cut-before', 'cut-before');
      for (const work of [here(next.prisma, 'b@x'), add(next.prisma, 'c@x')])
        await expect(work).rejects.toEqual(refusal('server-waking', 'no'));
      await sleep(3_100);
      await here(next.prisma, 'b@x').catch(() => {});
      await sleep(200);
      expect(await here(next.prisma, 'b@x')).toBe(1);
      // From now on it knows what is true, and goes on with that.
      lab.turso.fail(...Array<Fault>(5).fill('cut-before'));
      await add(next.prisma, 'c@x').catch(() => {});
      expect(await here(next.prisma, 'b@x')).toBe(1);
    }, 10_000);

    it('comes back to the first one only when a deploy is long over', async () => {
      const [old, next] = [lab.open(), lab.open()];
      await add(old.prisma, 'a@x');
      await add(next.prisma, 'b@x');
      await old.online.look();
      const now = jest.spyOn(Date, 'now');
      const later = (seconds: number) =>
        now.mockReturnValue(
          performance.timeOrigin + performance.now() + seconds * 1_000,
        );
      // The host ends the old one 60 seconds after the new one is there, and gives it 30 for that.
      later(95);
      await expect(here(old.prisma, 'b@x')).rejects.toEqual(
        refusal('server-waking', 'no'),
      );
      await add(next.prisma, 'c@x');
      later(125);
      expect(await here(old.prisma, 'c@x')).toBe(1);
      now.mockRestore();
    });

    it('refuses the one that was overtaken, also to read, until its turn comes', async () => {
      const [a, b] = [lab.open({ turnMs: 1_500 }), lab.open()];
      const onTaken = jest.fn();
      a.online.watch({ isInUse: () => true, onTaken, onNews });
      await add(a.prisma, 'a@x');
      const lost = a.prisma.$transaction(async (tx) => {
        await tx.user.create({ data: { email: 'lost@x', name: 'x' } });
        await add(b.prisma, 'b@x');
      });
      await expect(lost).rejects.toEqual(refusal('server-waking', 'no'));
      expect(onTaken).toHaveBeenCalledTimes(1);
      expect(there('lost@x')).toBe(0);
      await expect(here(a.prisma, 'b@x')).rejects.toEqual(
        refusal('server-waking', 'no'),
      );
      expect(await here(b.prisma, 'b@x')).toBe(1);

      // People still ask it, so the other one is gone or has nobody.
      await sleep(1_600);
      expect(await here(a.prisma, 'b@x')).toBe(1);
      await expect(add(b.prisma, 'c@x')).rejects.toEqual(
        refusal('server-waking', 'no'),
      );
      same(a.online);
    });

    it('is free again at once when the other one lets go', async () => {
      const [server, script] = [lab.open(), lab.open({ claims: 'change' })];
      await add(server.prisma, 'a@x');
      // Whoever only reads leaves the server alone.
      expect(await script.prisma.user.count()).toBe(1);
      await add(server.prisma, 'b@x');
      await add(script.prisma, 'c@x');
      await expect(add(server.prisma, 'd@x')).rejects.toEqual(
        refusal('server-waking', 'no'),
      );
      await script.prisma.$disconnect();
      await sleep(1_000);
      expect(await here(server.prisma, 'c@x')).toBe(1);
      same(server.online);
    });

    it('shows nothing old for longer than between two looks', async () => {
      const [a, b] = [lab.open({ lookMs: 50 }), lab.open()];
      const onTaken = jest.fn();
      a.online.watch({ isInUse: () => true, onTaken, onNews });
      await add(a.prisma, 'a@x');
      await b.prisma.user.count();
      await sleep(200);
      expect(onTaken).toHaveBeenCalledTimes(1);
      await b.online.release();
      await sleep(1_000);
      expect(await here(a.prisma, 'a@x')).toBe(1);

      // A short visit between two looks.
      a.online.watch({ isInUse: () => true, onTaken, onNews });
      await add(b.prisma, 'b@x').catch(() => {});
      await b.online.release();
      await sleep(200);
      expect(await here(a.prisma, 'b@x')).toBe(there('b@x'));
    });

    it('is right after each of forty changes of turn', async () => {
      const both = [lab.open(), lab.open()];
      for (let i = 0; i < 40; i++) {
        const [from, to] = i % 2 ? both : [both[1], both[0]];
        const email = `${i}@x`;
        if (i % 3) await add(from.prisma, email);
        else await from.prisma.user.create({ data: { email, name: 'x' } });
        await from.online.release();
        const seen = await Promise.all(
          Array.from({ length: 4 }, () => here(to.prisma, email)),
        );
        expect(seen).toEqual([1, 1, 1, 1]);
        await to.online.release();
      }
      same(both[0].online);
    }, 20_000);

    it('is not read by an older Lossify once a newer one has changed its tables', async () => {
      const { prisma } = lab.open({ turnMs: 0 });
      await add(prisma, 'a@x');
      const { prisma: newer } = lab.open();
      await add(newer, 'b@x');
      lab.turso.db.exec('ALTER TABLE "User" ADD COLUMN "nickname" TEXT');
      for (const work of [add(prisma, 'c@x'), here(prisma, 'a@x')])
        await expect(work).rejects.toEqual(refusal('server-waking', 'no'));
      await expect(here(prisma, 'a@x')).rejects.toEqual(
        refusal('server-waking', 'no'),
      );
      expect(logged.join()).toContain('newer than this Lossify');
    });

    it('needs a new start of an older Lossify that is still asked when the newer one did not start', async () => {
      const { prisma, online } = lab.open({ newerStartsMs: 400 });
      const onOutdated = jest.fn();
      online.onOutdated(onOutdated);
      await add(prisma, 'a@x');
      const newer = lab.open();
      await add(newer.prisma, 'b@x');
      lab.turso.db.exec(
        `ALTER TABLE "User" ADD COLUMN "nickname" TEXT;
         INSERT INTO _prisma_migrations (id, checksum, migration_name) VALUES ('x', 'x', '29990101000000_newer')`,
      );
      // It ended before it could let go: its name stays there.
      const asked = () => here(prisma, 'a@x').catch(() => 'waking');
      await online.look();
      expect(await asked()).toBe('waking');
      // It may still be starting.
      expect(await asked()).toBe('waking');
      expect(onOutdated).not.toHaveBeenCalled();
      await sleep(500);
      expect(await asked()).toBe('waking');
      expect(await asked()).toBe('waking');
      expect(onOutdated).toHaveBeenCalledTimes(1);
      const again = lab.open();
      expect(await here(again.prisma, 'b@x')).toBe(1);
      await add(again.prisma, 'c@x');
    });

    it('stays with a newer Lossify while an older one is still asked', async () => {
      const [older, newer] = [lab.open({ turnMs: 0 }), lab.open()];
      await add(older.prisma, 'a@x');
      await add(newer.prisma, 'b@x');
      lab.turso.db.exec(
        `INSERT INTO _prisma_migrations (id, checksum, migration_name) VALUES ('x', 'x', '29990101000000_newer')`,
      );
      // The first one finds out that it was overtaken. The others would like to have it back.
      const asks = [add, here, here, add];
      for (const [i, ask] of asks.entries()) {
        await expect(ask(older.prisma, 'c@x')).rejects.toEqual(
          refusal('server-waking', 'no'),
        );
        await add(newer.prisma, `${i}@x`);
      }
    });
  });

  it('is nothing to take over for whoever only counts, such as a check at the start', async () => {
    const [a, b] = [lab.open(), lab.open()];
    await add(a.prisma, 'a@x');
    await b.prisma.$connect();
    expect(await b.online.count('User')).toBe(1);
    await add(a.prisma, 'b@x');
  });

  it('leaves nothing behind: the copy is for this account only, and goes', async () => {
    const { prisma, online } = lab.open();
    await prisma.user.count();
    const { file } = online as unknown as { file: string };
    expect(statSync(dirname(file)).mode & 0o777).toBe(0o700);
    await prisma.$disconnect();
    expect(existsSync(dirname(file))).toBe(false);
    expect(
      lab.turso.db.prepare('SELECT holder FROM _lossify_writer').pluck().get(),
    ).toBe('');
  });

  it('can be opened again when there was no answer at the start', async () => {
    const { prisma, online } = lab.open();
    lab.turso.fail('cut-before');
    await expect(online.open()).rejects.toBeInstanceOf(NoAnswer);
    expect(await prisma.user.count()).toBe(0);
  });

  it('never says the token, which it refused', async () => {
    const { online } = lab.open({ token: 'wrong-token-in-here' });
    const error = await online.open().catch((thrown: Error) => thrown);
    expect(String(error)).toMatch(/refuses DATABASE_TOKEN/);
    expect(String(error)).not.toMatch(/wrong-token/);
  });

  it('is read whole while somebody saves all the time', async () => {
    // Makes the tables beside the schema.
    await lab.open().online.open();
    lab.turso.setDelay(30);
    let n = 0;
    // Faster than one request comes back.
    const timer = setInterval(() => {
      n++;
      lab.turso.db.exec(
        `BEGIN;
         UPDATE _lossify_writer SET seq = seq + 1;
         INSERT INTO "User" (id, email, name) VALUES ('u${n}', '${n}@x', 'x');
         INSERT INTO "Session" (id, userId, expiresAt) VALUES ('s${n}', 'u${n}', '2030-01-01T00:00:00.000+00:00');
         COMMIT`,
      );
    }, 5);
    try {
      const { online } = lab.open({ patienceMs: 5_000 });
      await online.open();
      const users = await online.count('User');
      expect(users).toBeGreaterThan(0);
      expect(await online.count('Session')).toBe(users);
    } finally {
      clearInterval(timer);
    }
  });

  it('is read in smaller pieces when an answer is too large', async () => {
    const small = await onlineLab({ maxAnswer: 60_000 });
    try {
      const add = small.turso.db.prepare(
        `INSERT INTO "User" (id, email, name) VALUES (?, ?, ?)`,
      );
      for (let i = 0; i < 1_000; i++) add.run(`${i}`, `${i}@x`, 'x'.repeat(99));
      const { prisma, online } = small.open();
      expect(await prisma.user.count()).toBe(1_000);
      expect(copyOf(online)).toEqual(everything(small.turso.db));
    } finally {
      await small.close();
    }
  });

  it('does not call it unsaved when the same request has saved something before', async () => {
    const { prisma } = lab.open();
    await prisma.user.count();
    const during = (work: () => Promise<unknown>) =>
      new Promise((resolve, reject) =>
        countSaves(
          {} as never,
          {} as never,
          () => void work().then(resolve, reject),
        ),
      );
    const secondFails = async () => {
      await add(prisma, 'a@x');
      lab.turso.fail('blocked');
      await add(prisma, 'b@x');
    };
    await expect(during(secondFails)).rejects.toEqual(
      refusal('database-full', 'unknown'),
    );
    lab.turso.fail('blocked');
    await expect(during(() => add(prisma, 'c@x'))).rejects.toEqual(
      refusal('database-full', 'no'),
    );
  });
});
