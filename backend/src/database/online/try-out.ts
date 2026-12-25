import { randomBytes } from 'node:crypto';
import { Hrana, NoAnswer, Refused } from './hrana';
import type { Result, Stmt } from './hrana';

const TABLE = '_lossify_try';
const PICTURE_BYTES = 500_000;
const BIG_ANSWER = 2_000_000;

export interface Finding {
  what: string;
  isFine: boolean;
  /** A number, or what was wrong. */
  detail: string;
}

/**
 * Asks a real database for everything that src/database/online relies on. The tests know it only from a stand-in. It uses a table
 * of its own and removes it at the end; it reads and changes nothing else.
 */
export async function tryOut(
  url: string,
  token: string | null,
): Promise<Finding[]> {
  const remote = new Hrana(url, token);
  const patience = { patienceMs: 30_000 };
  const found: Finding[] = [];
  const check = async (what: string, work: () => Promise<string>) => {
    try {
      found.push({ what, isFine: true, detail: await work() });
    } catch (error) {
      found.push({ what, isFine: false, detail: messageOf(error) });
    }
  };
  const count = async (where = '1') =>
    Number(
      (
        await remote.read([
          { sql: `SELECT count(*) FROM "${TABLE}" WHERE ${where}` },
        ])
      )[0].rows[0][0],
    );
  /** What it says when it must not work. */
  const refused = async (work: Promise<unknown>): Promise<Refused> => {
    try {
      await work;
    } catch (error) {
      if (error instanceof Refused) return error;
      throw error;
    }
    throw new Error('it was allowed');
  };
  const is = (wanted: unknown, got: unknown) => {
    if (wanted !== got)
      throw new Error(`expected ${String(wanted)}, got ${String(got)}`);
  };
  const row = (id: string, parent: string | null = null): Stmt => ({
    sql: `INSERT INTO "${TABLE}" (id, parent) VALUES (?, ?)`,
    args: [id, parent],
  });

  try {
    await remote.write([
      { sql: `DROP TABLE IF EXISTS "${TABLE}"` },
      {
        sql: `CREATE TABLE "${TABLE}" (id TEXT PRIMARY KEY, parent TEXT REFERENCES "${TABLE}" (id) ON DELETE CASCADE, seq INTEGER NOT NULL DEFAULT 0, bytes BLOB)`,
      },
    ]);
  } catch (error) {
    // Everything after this would only say the same.
    remote.close();
    return [
      { what: 'Lets Lossify in', isFine: false, detail: messageOf(error) },
    ];
  }
  try {
    await check('Time of one request', async () => {
      const times: number[] = [];
      for (let i = 0; i < 7; i++) {
        const start = performance.now();
        await remote.read([{ sql: 'SELECT 1' }]);
        times.push(performance.now() - start);
      }
      const [first] = times;
      const usual = times.sort((a, b) => a - b)[3];
      return `${Math.round(usual)} ms (the first one ${Math.round(first)} ms)`;
    });
    await check('Refuses a row that points to nothing', async () => {
      const error = await refused(remote.write([row('a', 'nobody')]));
      is(true, error.isConstraint);
      return error.code;
    });
    await check('Refuses two of the same', async () => {
      await remote.write([row('one')]);
      const error = await refused(remote.write([row('one')]));
      is(true, error.isConstraint);
      return error.code;
    });
    await check('Saves whole or not at all', async () => {
      const error = await refused(remote.write([row('half'), row('one')]));
      is(1, error.at);
      is(0, await count("id = 'half'"));
      return 'nothing was left';
    });
    await check('Deletes what points to a deleted row', async () => {
      await remote.write([row('child', 'one')]);
      await remote.write([{ sql: `DELETE FROM "${TABLE}" WHERE id = 'one'` }]);
      is(0, await count());
      return 'yes';
    });
    await check('Can switch foreign keys off for a migration', async () => {
      await remote.write([row('a', 'nobody')], { foreignKeys: false });
      is(1, await count());
      await remote.write([{ sql: `DELETE FROM "${TABLE}"` }]);
      return 'yes';
    });
    await check('Refuses whoever was overtaken', async () => {
      const guard: Stmt = {
        sql: `UPDATE "${TABLE}" SET seq = CASE WHEN seq = 7 THEN 8 END`,
      };
      await remote.write([row('writer')]);
      const error = await refused(remote.write([guard, row('late')]));
      is(0, error.at);
      is(true, error.isConstraint);
      is(1, await count());
      return error.code;
    });
    await check('Keeps a picture as it is', async () => {
      const bytes = randomBytes(PICTURE_BYTES);
      const start = performance.now();
      await remote.write(
        [
          {
            sql: `INSERT INTO "${TABLE}" (id, bytes) VALUES ('picture', ?)`,
            args: [bytes],
          },
        ],
        patience,
      );
      const written = performance.now();
      const [{ rows }] = await remote.read(
        [{ sql: `SELECT bytes FROM "${TABLE}" WHERE id = 'picture'` }],
        patience.patienceMs,
      );
      is(true, bytes.equals(rows[0][0] as Buffer));
      return `500 KB saved in ${Math.round(written - start)} ms, read in ${Math.round(performance.now() - written)} ms`;
    });
    await check('Answers with 2 MB at once', async () => {
      const [{ rows }]: Result[] = await remote.read(
        [
          {
            sql: `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400) SELECT i, hex(zeroblob(${BIG_ANSWER / 800})) FROM n`,
          },
        ],
        patience.patienceMs,
      );
      is(400, rows.length);
      return 'yes';
    });
  } finally {
    await check('Is as it was before', async () => {
      await remote.write([{ sql: `DROP TABLE IF EXISTS "${TABLE}"` }]);
      return 'its table is gone again';
    });
    remote.close();
  }
  return found;
}

const messageOf = (error: unknown): string => {
  if (error instanceof Refused && error.isToken)
    return 'the token is refused. Make a new one';
  if (error instanceof Refused) return `${error.message} (${error.code})`;
  if (error instanceof NoAnswer) return error.message;
  return (error as Error).message;
};
