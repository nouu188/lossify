import { Agent as HttpAgent, request as httpRequest } from 'node:http';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import type { ClientRequest, RequestOptions } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { countSent } from '../../common/bytes-sent';

/*
 * The way to a Turso database: its documented protocol (Hrana), JSON over HTTP, everything in ONE request. Nothing stays open
 * between two requests, so nothing there can run out of time.
 * docs.turso.tech/sdk/http/reference, github.com/tursodatabase/libsql/blob/main/docs/HRANA_3_SPEC.md
 */

export type SqlValue = null | bigint | number | string | Uint8Array;
export interface Stmt {
  sql: string;
  args?: SqlValue[];
}
export interface Result {
  cols: string[];
  rows: SqlValue[][];
  /** Rows that it added, changed or deleted, without those of a cascade. */
  changed: number;
}

/** No answer, or one that the database did not write. */
export class NoAnswer extends Error {
  constructor(
    message: string,
    /** The request may have arrived: nobody knows whether it was done. */
    readonly wasSent: boolean,
  ) {
    super(message);
  }
}

/** The database said no, and did nothing. */
export class Refused extends Error {
  constructor(
    message: string,
    readonly code: string,
    /** Which of the statements it was. -1: none of them. */
    readonly at: number,
  ) {
    super(message);
  }

  /** A limit of the plan is reached. */
  get isLimit(): boolean {
    return /BLOCKED/i.test(this.code) || /\bblocked\b/i.test(this.message);
  }
  /** The token is wrong, taken back or too old. */
  get isToken(): boolean {
    return /^(401|403|AUTH)/.test(this.code);
  }
  /** A rule of the tables, such as two of the same or a row that points to nothing. */
  get isConstraint(): boolean {
    return /CONSTRAINT/.test(this.code) || /constraint/i.test(this.message);
  }
  /** Somebody else held it up, so the same thing can work in a moment. */
  get isPassing(): boolean {
    return /BUSY|_LOCKED|EXPIRED|TIMEOUT|^429/.test(this.code);
  }
}

/** The same thing can work in a moment. */
export const isPassing = (error: unknown): boolean =>
  error instanceof NoAnswer || (error instanceof Refused && error.isPassing);

/** For what may happen twice. `pauseMs`: before the second try, and twice as long before each one after it. */
export async function again<T>(
  work: () => Promise<T>,
  tries: number,
  pauseMs = 0,
): Promise<T> {
  for (let left = tries; ; left--)
    try {
      return await work();
    } catch (error) {
      if (left <= 1 || !isPassing(error)) throw error;
      if (pauseMs > 0) await sleep(pauseMs * 2 ** (tries - left));
    }
}

/** For a log or a terminal. Never the address or the token. */
export const messageOf = (error: unknown): string =>
  error instanceof Refused
    ? `The database refused: ${error.message} (${error.code})`
    : (error as Error).message;

type Wire =
  | { type: 'null' }
  | { type: 'integer'; value: string }
  | { type: 'float'; value: number }
  | { type: 'text'; value: string }
  | { type: 'blob'; base64: string };
interface WireResult {
  cols: { name: string }[];
  rows: Wire[][];
  affected_row_count: number;
}
interface WireError {
  message: string;
  code?: string;
}
interface Answer {
  error?: WireError;
  response?: { result?: unknown };
}

const toWire = (value: SqlValue): Wire => {
  if (value === null) return { type: 'null' };
  if (typeof value === 'bigint')
    return { type: 'integer', value: String(value) };
  if (typeof value === 'number')
    return Number.isInteger(value)
      ? { type: 'integer', value: String(value) }
      : { type: 'float', value };
  if (typeof value === 'string') return { type: 'text', value };
  return { type: 'blob', base64: Buffer.from(value).toString('base64') };
};
const fromWire = (value: Wire): SqlValue => {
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
const toStmt = ({ sql, args = [] }: Stmt) => ({
  sql,
  args: args.map(toWire),
  want_rows: true,
});
const toResult = ({ cols, rows, affected_row_count }: WireResult): Result => ({
  cols: cols.map(({ name }) => name),
  rows: rows.map((row) => row.map(fromWire)),
  changed: affected_row_count,
});
const refusedBy = ({ message, code = '' }: WireError, at: number) =>
  new Refused(message, code, at);

/** A usual request. Whoever sends or fetches a lot gives more. */
const PATIENCE_MS = 6_000;

export class Hrana {
  private readonly url: URL;
  /** Kept open between requests: a new one costs two or three trips more. The database closes it when it likes. */
  private readonly agent: HttpAgent;
  private readonly send: typeof httpRequest;

  constructor(
    address: string,
    private readonly token: string | null,
  ) {
    this.url = new URL(
      `${address.replace(/^(libsql|turso):/, 'https:').replace(/\/+$/, '')}/v2/pipeline`,
    );
    const isHttps = this.url.protocol === 'https:';
    this.send = isHttps ? httpsRequest : httpRequest;
    this.agent = new (isHttps ? HttpsAgent : HttpAgent)({ keepAlive: true });
  }

  close(): void {
    this.agent.destroy();
  }

  /** Reads, all of them in one request. */
  async read(stmts: Stmt[], patienceMs?: number): Promise<Result[]> {
    const answers = await this.post(
      stmts.map((s) => ({ type: 'execute', stmt: toStmt(s) })),
      patienceMs,
    );
    return stmts.map((_, i) => {
      const { error, response } = answers[i];
      if (error) throw refusedBy(error, i);
      return toResult(response?.result as WireResult);
    });
  }

  /**
   * All of them or none, in one request. Foreign keys are switched on (or off) before the transaction, inside of one that does
   * nothing. Turso's own client does it in the same way.
   */
  async write(
    stmts: Stmt[],
    {
      foreignKeys = true,
      patienceMs,
    }: { foreignKeys?: boolean; patienceMs?: number } = {},
  ): Promise<Result[]> {
    const steps: object[] = [
      {
        stmt: toStmt({
          sql: `PRAGMA foreign_keys=${foreignKeys ? 'on' : 'off'}`,
        }),
      },
    ];
    /** Each one only if the one before it worked. */
    const then = (stmt: Stmt) =>
      steps.push({
        stmt: toStmt(stmt),
        condition: { type: 'ok', step: steps.length - 1 },
      }) - 1;
    const begin = then({ sql: 'BEGIN IMMEDIATE' });
    stmts.forEach(then);
    const commit = then({ sql: 'COMMIT' });
    steps.push({
      stmt: toStmt({ sql: 'ROLLBACK' }),
      condition: { type: 'not', cond: { type: 'ok', step: commit } },
    });

    const [{ error, response }] = await this.post(
      [{ type: 'batch', batch: { steps } }],
      patienceMs,
    );
    if (error) throw refusedBy(error, -1);
    const { step_results: results, step_errors: errors } = response?.result as {
      step_results?: (WireResult | null)[];
      step_errors?: (WireError | null)[];
    };
    if (!results || !errors)
      throw new NoAnswer('Not an answer of the database', true);
    if (!results[commit]) {
      const step = errors.findIndex((e) => e !== null);
      throw refusedBy(
        errors[step] ?? { message: 'Not committed' },
        Math.max(-1, step - begin - 1),
      );
    }
    return stmts.map((_, i) => toResult(results[begin + 1 + i] as WireResult));
  }

  private async post(
    requests: object[],
    patienceMs = PATIENCE_MS,
  ): Promise<Answer[]> {
    const { status, text } = await this.exchange(
      JSON.stringify({
        baton: null,
        requests: [...requests, { type: 'close' }],
      }),
      patienceMs,
    );
    let said: { message?: unknown; code?: unknown; results?: unknown } | null;
    try {
      said = JSON.parse(text) as typeof said;
    } catch {
      said = null;
    }
    // One for each request, each with a result or an error.
    if (status === 200 && Array.isArray(said?.results)) {
      const answers = said.results as (Answer | null)[];
      const isWhole = (one?: Answer | null) =>
        Boolean(one?.error ?? one?.response?.result);
      if (requests.every((_, i) => isWhole(answers[i])))
        return answers as Answer[];
    }
    const message = typeof said?.message === 'string' ? said.message : null;
    const unknown = `HTTP ${status} from the database`;
    // Whoever says one of these has not looked at what was sent.
    if ([401, 403, 429].includes(status))
      throw new Refused(message ?? unknown, String(status), -1);
    // The database gives its refusals a code. Without one something in front of it has written this, and that does not know what
    // was done: also a "no" in it is only "nobody knows".
    if (
      status >= 400 &&
      status < 500 &&
      status !== 408 &&
      message !== null &&
      typeof said?.code === 'string'
    )
      throw new Refused(message, said.code, -1);
    throw new NoAnswer(unknown, true);
  }

  private exchange(
    body: string,
    patienceMs: number,
  ): Promise<{ status: number; text: string }> {
    return new Promise((resolve, reject) => {
      let isConnected = false;
      const fail = (error: Error) => {
        clearTimeout(timer);
        // Never the error itself: it could name the address, and a log is no place for it.
        const { code } = error as NodeJS.ErrnoException;
        const why = `No answer from the database (${code ?? error.message})`;
        reject(new NoAnswer(why, isConnected));
      };
      const options: RequestOptions = {
        method: 'POST',
        agent: this.agent,
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
          ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        },
      };
      const req: ClientRequest = this.send(this.url, options, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('error', fail);
        res.on('close', () => {
          if (!res.complete) return fail(new Error('cut off'));
          clearTimeout(timer);
          resolve({
            status: res.statusCode ?? 0,
            text: Buffer.concat(chunks).toString(),
          });
        });
      });
      const timer = setTimeout(
        () => req.destroy(new Error('too slow')),
        patienceMs,
      );
      req.on('socket', (socket) => {
        countSent(socket);
        if (!socket.connecting) isConnected = true;
        else
          socket.once(
            this.url.protocol === 'https:' ? 'secureConnect' : 'connect',
            () => (isConnected = true),
          );
      });
      req.on('error', fail);
      req.end(body);
    });
  }
}
