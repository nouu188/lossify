import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

/*
 * A STAND-IN for a Turso database, for tests and measurements. It is not Turso and nobody at Turso has seen it: it speaks
 * the documented protocol (Hrana, JSON over HTTP, POST /v2/pipeline and /v3/pipeline) on top of a SQLite file here.
 *
 * Documented and kept: one stream is one connection, a baton for each answer, no baton once it is closed; a transaction has
 * 5 seconds, a silent connection 10; the steps and conditions of a batch; a sequence stops at its first error; blobs in
 * base64, integers as text.
 * Not documented, so guessed here: the wording and codes of errors, how long a locked database makes somebody wait, the most
 * one answer may hold. Not here at all: replicas, cursors, protobuf, the limits of a plan (ask for `blocked` instead).
 * What works here still has to be tried once with a real database (yarn db:try).
 */

type HranaValue =
  | { type: 'null' }
  | { type: 'integer'; value: string }
  | { type: 'float'; value: number }
  | { type: 'text'; value: string }
  | { type: 'blob'; base64: string };
interface HranaStmt {
  sql?: string;
  sql_id?: number;
  args?: HranaValue[];
  named_args?: { name: string; value: HranaValue }[];
  want_rows?: boolean;
}
type HranaCond =
  | { type: 'ok' | 'error'; step: number }
  | { type: 'not'; cond: HranaCond }
  | { type: 'and' | 'or'; conds: HranaCond[] }
  | { type: 'is_autocommit' };
interface HranaRequest {
  type: string;
  stmt?: HranaStmt;
  batch?: { steps: { stmt: HranaStmt; condition?: HranaCond | null }[] };
  sql?: string;
  sql_id?: number;
}
interface HranaError {
  message: string;
  code: string;
}
interface Pipeline {
  baton?: string | null;
  requests: HranaRequest[];
}

/** What goes wrong with the next request. Each one is used once, in this order. */
export type Fault =
  /** Nothing: for the ones before the one that is meant. */
  | 'none'
  /** The line breaks before the request arrives: nothing was done. */
  | 'cut-before'
  /** The line breaks before the answer arrives: everything was done, and nobody knows. */
  | 'cut-after'
  /** Something on the way sends it twice, and gives back the answer to the second one. */
  | 'twice'
  /** Everything was done, and something in front of the database says that its time is over. */
  | 'done-timeout'
  /** The same, and it says that all is well, with nothing in it. */
  | 'done-empty'
  /** Somebody else keeps the database locked. */
  | 'busy'
  /** The stream is gone, and with it an open transaction. */
  | 'expired'
  /** A limit of the plan is reached. */
  | 'blocked'
  /** The same, but it says so only to the first statement that writes. */
  | 'blocked-writes'
  /** No answer at all. */
  | 'silent'
  /** An error page of something in front of the database. */
  | 'bad-gateway'
  /** The line breaks, and what was sent arrives all the same: later, when `arrive` says so. */
  | 'late'
  /** It has to do with too much at the moment. */
  | 'too-many'
  /** A refusal that nobody has written down. */
  | 'odd';

export interface FakeTursoOptions {
  /** A SQLite file. Its foreign keys are as in every new connection: `foreignKeys`. */
  file: string;
  token?: string;
  port?: number;
  /** Way there and back together, for each request. */
  delayMs?: number;
  transactionMs?: number;
  idleMs?: number;
  /** How long a write waits for the lock of another one. */
  busyMs?: number;
  /** Bytes of one answer. */
  maxAnswer?: number;
  foreignKeys?: boolean;
  /** Nobody can switch them: PRAGMA foreign_keys is read and ignored. */
  keepsForeignKeys?: boolean;
}

interface Stream {
  db: Database.Database;
  baton: string;
  texts: Map<number, string>;
  /** Ends the transaction that is open, or the stream that says nothing. */
  transaction?: NodeJS.Timeout;
  idle?: NodeJS.Timeout;
  /** One request at a time. */
  busy: boolean;
  isBlocked?: boolean;
}

const readBody = async (req: IncomingMessage): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

const toSql = (value: HranaValue): unknown => {
  switch (value.type) {
    case 'null':
      return null;
    case 'integer':
      return BigInt(value.value);
    case 'blob':
      return Buffer.from(value.base64, 'base64');
    default:
      return value.value;
  }
};
const toHrana = (value: unknown): HranaValue => {
  if (value === null || value === undefined) return { type: 'null' };
  if (typeof value === 'bigint')
    return { type: 'integer', value: String(value) };
  if (typeof value === 'number') return { type: 'float', value };
  if (typeof value === 'string') return { type: 'text', value };
  return { type: 'blob', base64: (value as Buffer).toString('base64') };
};
const toError = (error: unknown): HranaError => {
  const { message, code } = error as { message: string; code?: string };
  return code?.startsWith('SQLITE_')
    ? { message: `SQLite error: ${message}`, code }
    : { message, code: code ?? 'SQL_PARSE_ERROR' };
};
const blocked = () =>
  Object.assign(
    new Error('Operation was blocked: a limit of the plan is reached'),
    { code: 'BLOCKED' },
  );
const isBusy = (error: unknown): boolean =>
  (error as { code?: string }).code?.startsWith('SQLITE_BUSY') ?? false;

export async function startFakeTurso(options: FakeTursoOptions) {
  const {
    file,
    token,
    transactionMs = 5_000,
    idleMs = 10_000,
    busyMs = 1_000,
    maxAnswer = 10_000_000,
    foreignKeys = true,
  } = options;
  const state = {
    delayMs: options.delayMs ?? 0,
    late: [] as (() => Promise<void>)[],
    faults: [] as Fault[],
    between: null as { statement: number; work: () => unknown } | null,
  };
  const counts = {
    requests: 0,
    statements: 0,
    rowsWritten: 0,
    bytesIn: 0,
    bytesOut: 0,
  };
  const streams = new Map<string, Stream>();
  /** For a file with its write-ahead log: a reader does not hold up a writer, as in the real one. */
  const keeper = new Database(file);
  keeper.pragma('journal_mode = WAL');

  const newBaton = () => randomBytes(12).toString('base64url');
  const openStream = (): Stream => {
    const db = new Database(file, { timeout: 0 });
    db.defaultSafeIntegers(true);
    db.pragma(`foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}`);
    // Nothing here has to survive a power cut, and the disk of a busy computer would count as the way to Turso.
    db.pragma('synchronous = OFF');
    return { db, baton: newBaton(), texts: new Map(), busy: false };
  };
  const end = (stream: Stream) => {
    streams.delete(stream.baton);
    clearTimeout(stream.transaction);
    clearTimeout(stream.idle);
    if (stream.db.open) stream.db.close();
  };

  /** Waits for a lock without holding up everybody else here. A transaction that has read already gets no second chance. */
  const patiently = async <T>(
    stream: Stream,
    work: () => T,
    until = Date.now() + busyMs,
  ): Promise<T> => {
    for (;;) {
      try {
        return work();
      } catch (error) {
        if (!isBusy(error) || stream.db.inTransaction || Date.now() > until)
          throw error;
        await sleep(5);
      }
    }
  };

  const textOf = (stream: Stream, { sql, sql_id }: HranaStmt): string => {
    const text = sql ?? stream.texts.get(sql_id ?? -1);
    if (text === undefined)
      throw Object.assign(new Error('SQL text not found'), {
        code: 'SQL_NOT_FOUND',
      });
    return text;
  };

  const execute = async (stream: Stream, stmt: HranaStmt) => {
    counts.statements++;
    const { db } = stream;
    const isIgnored =
      options.keepsForeignKeys &&
      /^\s*PRAGMA foreign_keys\s*=/i.test(textOf(stream, stmt));
    const result = await patiently(stream, () => {
      const statement = db.prepare(
        isIgnored ? 'SELECT 0' : textOf(stream, stmt),
      );
      if (stream.isBlocked && db.inTransaction && !statement.readonly)
        throw blocked();
      const named = (stmt.named_args ?? []).map(
        ({ name, value }) =>
          [name.replace(/^[:@$]/, ''), toSql(value)] as const,
      );
      const args = [
        ...(stmt.args ?? []).map(toSql),
        ...(named.length > 0 ? [Object.fromEntries(named)] : []),
      ];
      const changed = () =>
        statement.readonly
          ? 0
          : Number(db.prepare('SELECT changes()').pluck().get());
      if (!statement.reader) {
        const { changes, lastInsertRowid } = statement.run(...args);
        return {
          cols: [],
          rows: [],
          changes: Number(changes),
          lastInsertRowid,
        };
      }
      const cols = statement.columns().map(({ name, type }) => ({
        name,
        decltype: type,
      }));
      const rows = statement.raw().all(...args) as unknown[][];
      return { cols, rows, changes: changed(), lastInsertRowid: 0 };
    });
    // Its 5 seconds begin with BEGIN. Nothing that comes in between makes them longer.
    if (db.inTransaction)
      stream.transaction ??= setTimeout(() => end(stream), transactionMs);
    else {
      clearTimeout(stream.transaction);
      stream.transaction = undefined;
    }
    counts.rowsWritten += result.changes;
    return {
      cols: result.cols,
      rows:
        stmt.want_rows === false
          ? []
          : result.rows.map((row) => row.map(toHrana)),
      affected_row_count: result.changes,
      last_insert_rowid: String(result.lastInsertRowid),
    };
  };

  const batch = async (
    stream: Stream,
    { steps }: NonNullable<HranaRequest['batch']>,
  ) => {
    const results: (Awaited<ReturnType<typeof execute>> | null)[] = [];
    const errors: (HranaError | null)[] = [];
    const holds = (cond: HranaCond): boolean => {
      switch (cond.type) {
        case 'ok':
          return results[cond.step] !== null;
        case 'error':
          return errors[cond.step] !== null;
        case 'not':
          return !holds(cond.cond);
        case 'and':
          return cond.conds.every(holds);
        case 'or':
          return cond.conds.some(holds);
        case 'is_autocommit':
          return !stream.db.inTransaction;
      }
    };
    for (const { stmt, condition } of steps) {
      let result: (typeof results)[number] = null;
      let error: HranaError | null = null;
      if (!condition || holds(condition))
        try {
          result = await execute(stream, stmt);
        } catch (thrown) {
          error = toError(thrown);
        }
      results.push(result);
      errors.push(error);
    }
    return { step_results: results, step_errors: errors };
  };

  const answer = async (stream: Stream, request: HranaRequest) => {
    const { type } = request;
    switch (type) {
      case 'close':
        end(stream);
        return { type };
      case 'execute':
        return {
          type,
          result: await execute(stream, request.stmt as HranaStmt),
        };
      case 'batch':
        return {
          type,
          result: await batch(
            stream,
            request.batch as NonNullable<HranaRequest['batch']>,
          ),
        };
      case 'sequence':
        counts.statements++;
        await patiently(stream, () => stream.db.exec(textOf(stream, request)));
        return { type };
      case 'store_sql':
        stream.texts.set(request.sql_id as number, request.sql as string);
        return { type };
      case 'close_sql':
        stream.texts.delete(request.sql_id as number);
        return { type };
      case 'get_autocommit':
        return { type, is_autocommit: !stream.db.inTransaction };
      default:
        throw Object.assign(new Error(`Not in the stand-in: ${type}`), {
          code: 'STAND_IN',
        });
    }
  };

  const say = (res: ServerResponse, status: number, body: unknown) => {
    const text = JSON.stringify(body);
    counts.bytesOut += text.length;
    res.writeHead(status, { 'content-type': 'application/json' }).end(text);
  };

  const pipeline = async (
    req: IncomingMessage,
    res: ServerResponse,
    late?: Buffer,
  ) => {
    counts.requests++;
    const raw = late ?? (await readBody(req));
    counts.bytesIn += raw.length;
    await sleep(state.delayMs / 2);
    if (token && req.headers.authorization !== `Bearer ${token}`)
      return say(res, 401, { message: 'Unauthorized', code: 'AUTH' });

    const fault = late ? undefined : state.faults.shift();
    if (fault === 'cut-before') return void req.socket.destroy();
    if (fault === 'late') {
      state.late.push(() => pipeline(req, res, raw));
      return void req.socket.destroy();
    }
    if (fault === 'silent') return;
    if (fault === 'twice') {
      const nobody = { writeHead: () => nobody, end: () => nobody };
      await pipeline(req, nobody as unknown as ServerResponse, raw);
    }
    if (fault === 'bad-gateway')
      return void res
        .writeHead(502, { 'content-type': 'text/html' })
        .end('<h1>Bad gateway</h1>');
    if (fault === 'too-many')
      return say(res, 429, { message: 'Too many requests' });
    if (fault === 'odd')
      return say(res, 400, { message: 'Not today', code: 'ODD' });

    const { baton, requests } = JSON.parse(raw.toString()) as Pipeline;
    const known = baton ? streams.get(baton) : undefined;
    if (fault === 'expired' && known) end(known);
    if ((baton && !known) || known?.busy || fault === 'expired')
      return say(res, 400, {
        message: 'The stream has expired due to inactivity',
        code: 'STREAM_EXPIRED',
      });
    const stream = known ?? openStream();
    streams.delete(stream.baton);
    clearTimeout(stream.idle);
    stream.busy = true;
    stream.isBlocked = fault === 'blocked-writes';

    const results: object[] = [];
    for (const request of requests)
      try {
        if (state.between && request.type === 'execute')
          if (state.between.statement-- === 0) {
            const { work } = state.between;
            state.between = null;
            await work();
          }
        if (!stream.db.open)
          throw Object.assign(new Error('Transaction timed-out'), {
            code: 'TRANSACTION_TIMEOUT',
          });
        if (fault === 'busy' && request.type !== 'close')
          throw Object.assign(new Error('database is locked'), {
            code: 'SQLITE_BUSY',
          });
        if (fault === 'blocked' && request.type !== 'close') throw blocked();
        results.push({ type: 'ok', response: await answer(stream, request) });
      } catch (error) {
        results.push({ type: 'error', error: toError(error) });
      }
    const isOver = !stream.db.open;
    stream.busy = false;
    if (!isOver) {
      stream.baton = newBaton();
      streams.set(stream.baton, stream);
      stream.idle = setTimeout(() => end(stream), idleMs);
    }
    if (fault === 'cut-after') return void req.socket.destroy();
    if (fault === 'done-timeout') return say(res, 408, { message: 'timeout' });
    if (fault === 'done-empty') return say(res, 200, { results: [] });
    await sleep(state.delayMs / 2);
    const body = {
      baton: isOver ? null : stream.baton,
      base_url: null,
      results,
    };
    if (JSON.stringify(body).length > maxAnswer)
      return say(res, 400, {
        message: 'Response is too large',
        code: 'RESPONSE_TOO_LARGE',
      });
    say(res, 200, body);
  };

  const server = createServer((req, res) => {
    const path = req.url ?? '';
    if (req.method === 'POST' && /^\/v[23]\/pipeline$/.test(path))
      return void pipeline(req, res).catch((error: unknown) =>
        say(res, 400, toError(error)),
      );
    res
      .writeHead(req.method === 'GET' && /^\/v[23]$/.test(path) ? 200 : 404)
      .end();
  });
  await new Promise<void>((done) =>
    server.listen(options.port ?? 0, '127.0.0.1', done),
  );

  return {
    /** Plain http, because it is on this machine. A real one is libsql:// or https://. */
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    counts,
    resetCounts: () => {
      for (const key of Object.keys(counts) as (keyof typeof counts)[])
        counts[key] = 0;
    },
    setDelay: (ms: number) => (state.delayMs = ms),
    fail: (...faults: Fault[]) => state.faults.push(...faults),
    /** What is still on its way gets here now. */
    arrive: async () => {
      for (const go of state.late.splice(0)) await go();
    },
    /**
     * Somebody saves while a request is answered that is no transaction: before its next statement but so many. Whether the
     * real one lets anybody in there is not documented.
     */
    between: (statement: number, work: () => unknown) =>
      (state.between = { statement, work }),
    /** How many of them are still to come. */
    left: () => state.faults.length,
    /** Nothing goes wrong any more. */
    recover: () => (state.faults.length = 0),
    openStreams: () => streams.size,
    /** What is in the database, past the protocol. */
    db: keeper,
    close: async () => {
      for (const stream of [...streams.values()]) end(stream);
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      keeper.close();
    },
  };
}
