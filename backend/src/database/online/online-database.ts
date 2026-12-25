import { Logger } from '@nestjs/common';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  migrationsIn,
  pull,
  quoted,
  removeFile,
  schemaOf,
  takeOver,
  writerOf,
} from './copy';
import type { Writer } from './copy';
import { Hrana, NoAnswer, Refused, again, isPassing, messageOf } from './hrana';
import type { Result, Stmt } from './hrana';
import { MIGRATIONS, tryHere, waiting } from './migrations';
import { WHO, WRITER, makeOwnTables } from './own-tables';
import { Reader } from './reader';
import { noteSave } from './saved-so-far';
import { DatabaseUnavailable, away, full, waking } from './unavailable';
import { valueOf } from './values';

type Adapter = Awaited<ReturnType<PrismaBetterSqlite3['connect']>>;
type Turn = Awaited<ReturnType<Adapter['startTransaction']>>;
type Query = Parameters<Adapter['queryRaw']>[0];
type Run = Turn['executeRaw'];

const plain = (sql: string): Query => ({ sql, args: [], argTypes: [] });
const COMMIT = plain('COMMIT');
const ROLLBACK = plain('ROLLBACK');
const READS = /^\s*(SELECT|EXPLAIN|PRAGMA)\b/i;
/** Whoever changes no row here changes none there. Everything else, such as SAVEPOINT, counts always. */
const CHANGES_ROWS = /^\s*(INSERT|UPDATE|DELETE|REPLACE|WITH)\b/i;

const SECOND = 1_000;
/** A save: as often as this, each time with the patience of hrana.ts. Together less than the time of a transaction. */
const TRIES = 3;
/** Whoever wants to save waits this long for a database that was away or full a moment ago, and may be back. */
const SOON_MS = 1_500;

export interface OnlineOptions {
  /** libsql:// or https://, and http:// on this machine. */
  url: string;
  token: string | null;
  /**
   * When this process takes the database over. "use": at the first query, for a server, whose people want to see what is true
   * now. "change": a script that only reads leaves the server alone.
   */
  claims?: 'use' | 'change';
  migrations?: string;
  /** How long an overtaken process waits before it takes over by itself. */
  turnMs?: number;
  /** How often it looks who saves, while it is in use. */
  lookMs?: number;
  /** How long one request may take. */
  patienceMs?: number;
}

/** What a server does while its database is in use. */
interface Watcher {
  /** Somebody follows live. */
  isInUse: () => boolean;
  /** Another process saves from now on. */
  onTaken: () => void;
  /** Everything was fetched again and is not what people have seen: nobody has told them what is new. */
  onNews: () => void;
}

/** Saves of one process, all in one request each. */
interface Saved {
  stmt: Stmt;
  changed: number;
}

/**
 * A database online that answers like a file here. At the start everything is copied into a temporary file, and every read
 * uses that. A transaction runs in the copy first; before it ends there, all its changes go online in ONE request, whole or
 * not at all. The truth is online: the copy goes with the process.
 *
 * Only one process saves at a time. Each save carries a guard, the row in WRITER: whoever was overtaken cannot save any more,
 * a request that is sent again after the line broke is saved once, and one that nobody waits for any more is not saved when it
 * arrives after all.
 */
export class OnlineDatabase {
  readonly provider = 'sqlite' as const;
  readonly adapterName = '@prisma/adapter-better-sqlite3';

  private readonly log = new Logger('Database');
  private readonly remote: Hrana;
  private readonly dir = mkdtempSync(join(tmpdir(), 'lossify-'));
  private readonly file = join(this.dir, 'copy.db');
  private readonly clean = () =>
    rmSync(this.dir, { recursive: true, force: true });
  private opened?: Promise<void>;
  /** One transaction after the other. Its own BEGIN and COMMIT are only for the copy. */
  private writer!: Adapter;
  /** So that nobody who reads waits for a save that is on its way. */
  private reader!: Reader;

  /** "free": nobody asked for anything yet, or the copy may be wrong. "mine": the copy is right. "taken": by another one. */
  private hold: 'free' | 'mine' | 'taken' = 'free';
  /**
   * The name under which this process has the database: a new one each time that it takes it, also from itself. So whatever
   * was sent before can not get through any more, however late it arrives.
   */
  private me = '';
  private seq = -1n;
  /** The number can be right and the copy still wrong, for example after its own COMMIT has failed. */
  private isDoubted = false;
  /** Not only out of date: something is in it, or missing, that people here have seen. */
  private isWrong = false;
  /** How many migrations the copy knows. */
  private migrations = 0n;
  private claiming: Promise<void> | null = null;
  private takenAt = 0;
  private lookedAt = 0;
  /** A newer Lossify has changed the tables: nothing here fits any more. */
  private isOutdated = false;
  /** Since when, and why, the database could not be taken over. Reading goes on with what was true last. */
  private missed: { at: number; why: unknown } | null = null;
  /** The first try of a save got no answer. Whoever wants to save now does not have to wait for the others. */
  private isStuck = false;
  /** It gave no answer or no room: said once in the log, not with each request. */
  private isNoted = false;

  private usedAt = 0;
  private timer?: NodeJS.Timeout;
  private watcher?: Watcher;
  private readonly whenClaimed: (() => void)[] = [];

  constructor(private readonly options: OnlineOptions) {
    this.remote = new Hrana(options.url, options.token);
    process.once('exit', this.clean);
  }

  /* For Prisma: the same as the adapter for a file. */

  async connect(): Promise<Adapter> {
    await this.open();
    const alone =
      <K extends 'queryRaw' | 'executeRaw'>(how: K) =>
      async (query: Query) => {
        const tx = await this.begin();
        try {
          const result = await tx[how](query);
          await tx.executeRaw(COMMIT);
          return result;
        } catch (error) {
          await tx.executeRaw(ROLLBACK).catch(() => {});
          throw error;
        } finally {
          await tx.commit();
        }
      };
    const queryAlone = alone('queryRaw') as Adapter['queryRaw'];
    return {
      provider: this.provider,
      adapterName: this.adapterName,
      queryRaw: async (query) => {
        if (!READS.test(query.sql)) return queryAlone(query);
        if (this.options.claims !== 'change') await this.ready();
        return this.reader.queryRaw(query);
      },
      executeRaw: alone('executeRaw') as Adapter['executeRaw'],
      executeScript: () =>
        Promise.reject(new Error('Not with a database online')),
      startTransaction: () => this.begin(),
      dispose: () => this.close(),
    };
  }

  /* For the server */

  /** Fetches everything. Fails when there is no answer: whoever calls it can try again. */
  open(): Promise<void> {
    return (this.opened ??= this.start().catch((error: unknown) => {
      this.opened = undefined;
      throw error instanceof Refused && error.isToken
        ? new Error('The database refuses DATABASE_TOKEN. Make a new one.')
        : error;
    }));
  }

  /** While it is in use it looks now and then who saves: what others see here must not be older than that. */
  watch(watcher: Watcher): void {
    this.watcher = watcher;
    this.timer ??= setInterval(
      () => void this.look(),
      this.options.lookMs ?? 10 * SECOND,
    ).unref();
  }

  /** Each time this process has taken over. */
  onClaim(work: () => void): void {
    this.whenClaimed.push(work);
  }

  get isMine(): boolean {
    return this.hold === 'mine';
  }

  /** How many rows the copy has, without taking over. */
  async count(table: string): Promise<number> {
    const sql = `SELECT count(*) FROM ${quoted(table)}`;
    const { rows } = await this.reader.queryRaw(plain(sql));
    return Number((rows as number[][])[0][0]);
  }

  /** Looks who saves now. Whoever has let go leaves the database to the next one who asks. */
  async look(): Promise<void> {
    const isInUse =
      (this.watcher?.isInUse() ?? false) ||
      Date.now() - this.usedAt < 30 * SECOND;
    if (this.hold !== 'mine' || !isInUse) return;
    const { me } = this;
    try {
      const { holder } = await this.who();
      this.answers();
      // Or the answer is older than the last time that this process took it.
      if (this.hold !== 'mine' || holder === me || me !== this.me) return;
      if (holder === '') this.hold = 'free';
      else this.overtaken();
    } catch (error) {
      // Nothing is lost: the next save finds out for itself.
      this.note(error);
    }
  }

  /** Leaves the database to others, once the save that runs has ended. */
  async release(): Promise<void> {
    if (this.hold !== 'mine') return;
    const turn = await this.writer.startTransaction();
    try {
      await turn.executeRaw(ROLLBACK);
      this.hold = 'free';
      await this.letGo();
    } catch (error) {
      // The next one takes over in any case.
      this.log.warn(`Could not let go of the database: ${messageOf(error)}`);
    } finally {
      await turn.rollback();
    }
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    await this.opened?.catch(() => {});
    if (this.opened) {
      await this.release();
      await this.writer.dispose();
      await this.reader.dispose();
    }
    this.remote.close();
    this.clean();
    process.off('exit', this.clean);
  }

  /* For tables that only exist online: the pictures. They are not in the copy, and need no guard. */

  /** Reads online, in one request. */
  async ask(stmts: Stmt[], patienceMs?: number): Promise<Result[]> {
    return this.outside(() => this.remote.read(stmts, patienceMs));
  }

  /** Writes online, whole or not at all. Only what may happen twice: it is sent again when the line broke. */
  async put(stmts: Stmt[], patienceMs?: number): Promise<Result[]> {
    return this.outside(() => this.remote.write(stmts, { patienceMs }));
  }

  private async outside(work: () => Promise<Result[]>): Promise<Result[]> {
    try {
      const results = await again(work, 2);
      this.answers();
      return results;
    } catch (error) {
      throw this.sorry(error);
    }
  }

  /* The start */

  private async start(): Promise<void> {
    await makeOwnTables(this.remote);
    await this.fetch();
    await this.migrate();
    const config = { url: `file:${this.file}`, timeout: 2 * SECOND };
    this.writer = await new PrismaBetterSqlite3(config).connect();
    await this.writer.executeScript('PRAGMA synchronous = OFF');
    this.reader = new Reader(
      await new PrismaBetterSqlite3({ ...config, readonly: true }).connect(),
    );
  }

  private async fetch(): Promise<void> {
    this.seq = (await pull(this.remote, this.file)).seq;
    this.migrations = migrationsIn(this.file);
    this.isDoubted = false;
  }

  /** Each one in a request of its own, with its row in the table of Prisma. */
  private async migrate(): Promise<void> {
    const folder = this.options.migrations ?? MIGRATIONS;
    const warn = (message: string) => this.log.warn(message);
    let db = new Database(this.file);
    try {
      db.defaultSafeIntegers(true);
      if (waiting(db, folder, warn).length === 0) return;
      const now = await this.take();
      // Another one has migrated it since: from the beginning.
      if (!now) throw waking();
      if (now.seq !== this.seq) {
        db.close();
        await this.fetch();
        db = new Database(this.file);
        db.defaultSafeIntegers(true);
      }
      for (const migration of waiting(db, folder, () => {})) {
        const stmts = tryHere(db, migration);
        await this.save(stmts, { foreignKeys: false }).catch(
          (error: unknown) => {
            throw isForGood(error)
              ? new Error(
                  `The migration ${migration.name} did not get through. ${messageOf(error.cause)}. Nothing of it is online.`,
                )
              : error;
          },
        );
        this.migrations++;
        this.log.log(`Migrated: ${migration.name}`);
      }
      this.hold = 'mine';
    } finally {
      db.close();
    }
  }

  /* Whose turn it is */

  private async who(): Promise<Writer> {
    const [now] = await this.remote.read([WHO], this.options.patienceMs);
    return writerOf(now);
  }

  /** From now on only this process can save. null: a newer Lossify was here, and it stays with whoever has it. */
  private async take(): Promise<Writer | null> {
    this.me = randomUUID();
    const mine: Stmt = {
      sql: `UPDATE "${WRITER}" SET holder = ? WHERE (SELECT count(*) FROM _prisma_migrations) = ?`,
      args: [this.me, this.migrations],
    };
    const [{ changed }, now] = await again(
      () =>
        this.remote.write([mine, WHO], {
          patienceMs: this.options.patienceMs,
        }),
      2,
    );
    return changed > 0 ? writerOf(now) : null;
  }

  private letGo(): Promise<Result[]> {
    const sql = `UPDATE "${WRITER}" SET holder = '' WHERE holder = ?`;
    return this.remote.write([{ sql, args: [this.me] }], {
      patienceMs: 3 * SECOND,
    });
  }

  /**
   * Before every use. True: this process has the database, and its copy is right. False: the database gives no answer, or a
   * limit is reached. Then people read what was true last, and nobody can save. `waitMs`: how long the next try is worth it.
   */
  private async ready(waitMs = 0): Promise<boolean> {
    this.usedAt = Date.now();
    if (this.hold === 'mine') return true;
    if (this.hold === 'taken') await this.askForTurn();
    const { missed } = this;
    if (missed && !this.claiming && Date.now() - missed.at < 3 * SECOND)
      return false;
    this.claiming ??= this.claim().finally(() => (this.claiming = null));
    if (missed) {
      // Nobody waits a second time for a database that is away. It answers at once when it is there, or still full.
      const back = this.claiming.then(
        () => true,
        () => false,
      );
      return waitMs > 0 ? Promise.race([back, sleep(waitMs, false)]) : false;
    }
    try {
      await this.claiming;
      return true;
    } catch (error) {
      if (this.missed) return false;
      throw error;
    }
  }

  private async claim(): Promise<void> {
    let isNews = false;
    try {
      const now = await this.take();
      if (!now) throw this.outdated();
      const isOld = () => now.seq !== this.seq || this.isDoubted;
      if (isOld()) {
        const turn = await this.writer.startTransaction();
        try {
          await turn.executeRaw(ROLLBACK);
          // Whoever saved until now may have fetched it already.
          if (isOld()) isNews = await this.reload();
        } finally {
          await turn.rollback();
        }
      }
    } catch (error) {
      if (error instanceof NoAnswer || error instanceof Refused)
        this.missed = { at: Date.now(), why: error };
      throw this.sorry(error);
    }
    this.answers();
    this.missed = null;
    this.hold = 'mine';
    if (isNews) this.watcher?.onNews();
    for (const work of this.whenClaimed) work();
  }

  /** Another process saves. It is asked for once a second at most, until it lets go or its time is over. */
  private async askForTurn(): Promise<void> {
    const now = Date.now();
    const isOver = now - this.takenAt >= (this.options.turnMs ?? 60 * SECOND);
    if (this.isOutdated) throw waking();
    if (!isOver) {
      if (now - this.lookedAt < SECOND) throw waking();
      this.lookedAt = now;
      const { holder } = await this.who().catch(() => ({ holder: null }));
      if (holder !== '') throw waking();
    }
    if (this.hold === 'taken') this.hold = 'free';
  }

  /** The copy is out of date from here on, so nothing is read from it either. */
  private overtaken(): void {
    this.hold = 'taken';
    this.takenAt = Date.now();
    this.lookedAt = 0;
    this.log.warn('Another process saves now');
    this.watcher?.onTaken();
  }

  /** Nothing here fits the tables any more. */
  private outdated(): Error {
    this.isOutdated = true;
    this.log.error('The database is newer than this Lossify: start again');
    this.overtaken();
    return waking();
  }

  /**
   * Everything new, in the place of the old, while no transaction runs. Readers see the old state or the new one. True: it is
   * not what they saw before.
   */
  private async reload(): Promise<boolean> {
    const next = `${this.file}.next`;
    try {
      const { seq } = await pull(this.remote, next);
      if (schemaOf(next) !== schemaOf(this.file)) {
        // Whoever has started with these tables should not have to wait for this one.
        await this.letGo().catch(() => {});
        throw this.outdated();
      }
      await this.writer.executeScript(
        `PRAGMA foreign_keys = OFF; ATTACH '${next.replaceAll("'", "''")}' AS fresh;`,
      );
      try {
        const isIn = this.writer.executeScript(takeOver(next));
        this.reader.forget();
        await isIn;
      } catch (error) {
        await this.writer.executeScript('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        await this.writer.executeScript(
          'DETACH fresh; PRAGMA foreign_keys = ON;',
        );
      }
      const isNews = seq !== this.seq || this.isWrong;
      this.seq = seq;
      this.migrations = migrationsIn(next);
      this.isDoubted = false;
      this.isWrong = false;
      return isNews;
    } finally {
      removeFile(next);
    }
  }

  /* Saving */

  /** A transaction in the copy that goes online before it ends. */
  private async begin(): Promise<Turn> {
    for (;;) {
      const canSave = await this.ready(SOON_MS);
      if (this.isStuck) throw away();
      const tx = await this.writer.startTransaction();
      // Whoever had the turn before may have found out that the copy is wrong.
      if (canSave === (this.hold === 'mine')) return this.watched(tx, canSave);
      await tx.executeRaw(ROLLBACK);
      await tx.rollback();
    }
  }

  private watched(tx: Turn, canSave: boolean): Turn {
    const run = tx.executeRaw.bind(tx);
    const ask = tx.queryRaw.bind(tx);
    const saved: Saved[] = [];
    const allow = ({ sql }: Query) => {
      if (!canSave && !READS.test(sql))
        throw this.missed ? this.sorry(this.missed.why) : waking();
    };
    const keep = ({ sql, args, argTypes }: Query, changed: number) => {
      if (READS.test(sql) || (changed === 0 && CHANGES_ROWS.test(sql))) return;
      saved.push({
        stmt: { sql, args: args.map((arg, i) => valueOf(arg, argTypes[i])) },
        changed,
      });
    };
    tx.queryRaw = async (query) => {
      allow(query);
      const result = await ask(query);
      keep(query, result.rows.length);
      return result;
    };
    tx.executeRaw = async (query) => {
      if (query.sql === ROLLBACK.sql) return run(query);
      if (query.sql === COMMIT.sql) return this.commit(run, saved);
      allow(query);
      const changed = await run(query);
      keep(query, Number(changed));
      return changed;
    };
    return tx;
  }

  private async commit(run: Run, saved: Saved[]): Promise<number> {
    try {
      if (saved.length === 0) return await run(COMMIT);
      const there = await this.save(saved.map(({ stmt }) => stmt));
      noteSave();
      // From here on it is saved, whatever happens to the copy.
      const isSame =
        there?.every(
          ({ changed, rows }, i) =>
            Math.max(changed, rows.length) === saved[i].changed,
        ) ?? true;
      if (isSame) {
        const isIn = run(COMMIT);
        this.reader.forget();
        if ((await isIn.catch(() => null)) !== null) return 0;
      }
      this.log.error(
        isSame
          ? 'The copy could not be saved: everything is fetched again'
          : 'The copy was not the same as the database: everything is fetched again',
      );
    } catch (error) {
      await run(ROLLBACK).catch(() => {});
      throw error;
    }
    await run(ROLLBACK).catch(() => {});
    this.doubt(true);
    // Without an answer it is fetched before the next use.
    await this.reload().then(
      () => {
        this.hold = 'mine';
        this.watcher?.onNews();
      },
      () => {},
    );
    return 0;
  }

  /** null: an earlier try had arrived, only its answer had not. */
  private async save(
    stmts: Stmt[],
    options: { foreignKeys?: boolean } = {},
  ): Promise<Result[] | null> {
    try {
      return await this.saveOnline(stmts, options);
    } finally {
      this.isStuck = false;
    }
  }

  private async saveOnline(
    stmts: Stmt[],
    options: { foreignKeys?: boolean },
  ): Promise<Result[] | null> {
    const before: Writer = { holder: this.me, seq: this.seq };
    // Without a number for "seq" the whole request fails.
    const guard: Stmt = {
      sql: `UPDATE "${WRITER}" SET seq = CASE WHEN holder = ? AND seq = ? THEN seq + 1 END`,
      args: [before.holder, before.seq],
    };
    /** An earlier try may have arrived. */
    let isUnclear = false;
    for (let left = TRIES; ; left--) {
      try {
        const [, ...results] = await this.remote.write([guard, ...stmts], {
          ...options,
          patienceMs: this.options.patienceMs,
        });
        this.seq = before.seq + 1n;
        this.answers();
        return results;
      } catch (error) {
        if (error instanceof Refused && error.at === 0 && error.isConstraint) {
          if (await this.isSavedAlready(before, isUnclear)) return null;
          throw isUnclear ? away(true) : waking();
        }
        if (error instanceof NoAnswer && error.wasSent) isUnclear = true;
        if (left > 1 && isPassing(error)) {
          this.isStuck = true;
          await sleep((TRIES + 1 - left) * 200);
          continue;
        }
        if (isUnclear) this.doubt();
        // What the copy allows and the database refuses: they are not the same.
        else if (error instanceof Refused && error.isConstraint)
          this.doubt(true);
        throw this.sorry(error, isUnclear);
      }
    }
  }

  /** The guard did not let it through. */
  private async isSavedAlready(
    before: Writer,
    isUnclear: boolean,
  ): Promise<boolean> {
    const now = await this.who().catch(() => null);
    // One higher under this name: that was this save, because nobody else saves under it.
    if (
      isUnclear &&
      now?.holder === before.holder &&
      now.seq === before.seq + 1n
    ) {
      this.seq = now.seq;
      return true;
    }
    this.doubt();
    if (now && !['', before.holder, this.me].includes(now.holder))
      this.overtaken();
    return false;
  }

  /** What was saved last is not known, or the copy is wrong. It is fetched again before the next use. */
  private doubt(isWrong = false): void {
    this.hold = 'free';
    this.isDoubted = true;
    this.isWrong ||= isWrong;
  }

  /* What people hear */

  private answers(): void {
    if (this.isNoted) this.log.log('The database answers again');
    this.isNoted = false;
  }

  private note(error: unknown): void {
    const isRefusal = error instanceof Refused;
    if (isRefusal && error.isConstraint)
      return this.log.error(
        `The database refused what the copy allows: ${error.message} (${error.code})`,
      );
    if (this.isNoted) return;
    this.isNoted = true;
    this.log.error(
      `${isRefusal && error.isToken ? 'The database refuses DATABASE_TOKEN' : messageOf(error)}. People can go on reading.`,
    );
  }

  /** What people hear of it. Anything that is not from the database stays as it is. */
  private sorry(error: unknown, isUnclear = false): unknown {
    if (!(error instanceof NoAnswer || error instanceof Refused)) return error;
    this.note(error);
    if (error instanceof Refused && error.isLimit)
      return full(isUnclear, error);
    // The copy is fetched again, and then the same change gets the answer that it should have.
    if (error instanceof Refused && error.isConstraint)
      return waking(isUnclear, error);
    // Also a refusal that nobody knows: trying again for minutes would not help.
    return away(isUnclear, error);
  }
}

/** The database has looked at it and said no, so it would say the same next time. */
const isForGood = (
  error: unknown,
): error is DatabaseUnavailable & { cause: Refused } =>
  error instanceof DatabaseUnavailable &&
  error.cause instanceof Refused &&
  !error.cause.isPassing &&
  !error.cause.isLimit;
