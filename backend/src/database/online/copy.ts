import Database from 'better-sqlite3';
import { rmSync } from 'node:fs';
import { NoAnswer, Refused } from './hrana';
import type { Hrana, Result, Stmt } from './hrana';
import { WHO } from './own-tables';

/** Who saves, and the number of the last save. The same number later: nothing has changed since. */
export interface Writer {
  holder: string;
  seq: bigint;
}
export const writerOf = ({ rows: [[holder, seq]] }: Result): Writer => ({
  holder: holder as string,
  seq: seq as bigint,
});

/** Rows of each table in one request. A club has far fewer, so everything comes at once. */
const PAGE = 10_000;
const FIRST = -(2n ** 63n);
/** All tables together are a megabyte in one answer, for a processor that may be a tenth of one. */
const PATIENCE_MS = 20_000;
const TRIES = 5;

/** What belongs to Lossify: neither SQLite's own tables nor those of the database server, nor ours beside the schema. */
const LOSSIFYS = ['sqlite', 'libsql', '\\_lossify']
  .map((start) => `name NOT LIKE '${start}\\_%' ESCAPE '\\'`)
  .join(' AND ');
const SCHEMA = `SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND ${LOSSIFYS} ORDER BY type DESC, rowid`;

export const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

export function removeFile(file: string): void {
  for (const end of ['', '-journal', '-wal', '-shm'])
    rmSync(file + end, { force: true });
}

export const tablesOf = (db: Database.Database): string[] =>
  db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND ${LOSSIFYS} ORDER BY rowid`,
    )
    .pluck()
    .all() as string[];

/** Everything in the online database, except the bytes of the pictures, into a new file. */
export async function pull(remote: Hrana, file: string): Promise<Writer> {
  for (let left = TRIES; left > 0; left--) {
    removeFile(file);
    const db = new Database(file);
    try {
      const writer = await fill(db, remote);
      if (writer) return writer;
    } finally {
      db.close();
    }
  }
  // Later there may be a pause.
  throw new NoAnswer(
    'Somebody saves all the time, so the database could not be read',
    false,
  );
}

/**
 * Each request is one transaction that only reads, so it sees one moment and nobody who saves gets in between. null: it took
 * more than one, and somebody saved meanwhile, so the tables may not fit together.
 */
async function fill(
  db: Database.Database,
  remote: Hrana,
): Promise<Writer | null> {
  db.pragma('journal_mode = WAL');
  // It is thrown away with the process, and nobody waits for the disk.
  db.pragma('synchronous = OFF');
  db.pragma('foreign_keys = OFF');
  db.defaultSafeIntegers(true);
  const [schema] = await remote.read([{ sql: SCHEMA }], PATIENCE_MS);
  const make = (isTable: boolean) => {
    for (const [type, , sql] of schema.rows)
      if ((type === 'table') === isTable) db.exec(sql as string);
  };
  make(true);

  let writer: Writer | null = null;
  let size = PAGE;
  let left = tablesOf(db).map((name) => ({ name, after: FIRST }));
  while (left.length > 0) {
    const pages: Stmt[] = left.map(({ name, after }) => ({
      sql: `SELECT rowid AS "_rowid", * FROM ${quoted(name)} WHERE rowid > ? ORDER BY rowid LIMIT ${size}`,
      args: [after],
    }));
    let answers: Result[];
    try {
      answers = await remote.read(
        [
          { sql: 'BEGIN' },
          WHO,
          { sql: SCHEMA },
          ...pages,
          // Once more, in case that the database does not keep to one moment after all.
          WHO,
          { sql: 'COMMIT' },
        ],
        PATIENCE_MS,
      );
    } catch (error) {
      if (!isTooLarge(error) || size === 1) throw error;
      size = Math.ceil(size / 8);
      continue;
    }
    const [, who, schemaNow, ...others] = answers;
    const results = others.slice(0, pages.length);
    writer ??= writerOf(who);
    const isSame = [who, others[pages.length]].every(
      (row) => writerOf(row).seq === writer?.seq,
    );
    if (!isSame || textOf(schemaNow) !== textOf(schema)) return null;
    db.exec('BEGIN');
    results.forEach(({ cols, rows }, i) => {
      const names = ['rowid', ...cols.slice(1).map(quoted)];
      const insert = db.prepare(
        `INSERT INTO ${quoted(left[i].name)} (${names.join()}) VALUES (${names.map(() => '?').join()})`,
      );
      for (const row of rows) insert.run(...row);
      left[i].after = (rows.at(-1)?.[0] as bigint) ?? FIRST;
    });
    db.exec('COMMIT');
    left = left.filter((_, i) => results[i].rows.length === size);
  }
  // At the end: one by one with each row they would take longer.
  make(false);
  return writer;
}

const textOf = (schema: Result): string => JSON.stringify(schema.rows);

/** How many migrations a file has. */
export function migrationsIn(file: string): bigint {
  const db = new Database(file, { readonly: true });
  try {
    db.defaultSafeIntegers(true);
    return db
      .prepare('SELECT count(*) FROM _prisma_migrations')
      .pluck()
      .get() as bigint;
  } finally {
    db.close();
  }
}

const isTooLarge = (error: unknown): boolean =>
  error instanceof Refused && /TOO_LARGE/.test(error.code);

/** What the tables and indexes look like. Two files with the same text can take over each other's rows. */
export function schemaOf(file: string): string {
  const db = new Database(file, { readonly: true });
  try {
    return JSON.stringify(
      db.prepare(`${SCHEMA.split(' ORDER BY')[0]} ORDER BY type, name`).all(),
    );
  } finally {
    db.close();
  }
}

/** Puts all rows of another file in the place of the ones here. Readers see the old ones, then the new ones. */
export function takeOver(file: string): string {
  const db = new Database(file, { readonly: true });
  try {
    const rows = tablesOf(db).map((table) => {
      const name = quoted(table);
      const cols = (db.pragma(`table_info(${name})`) as { name: string }[])
        .map((col) => quoted(col.name))
        .join();
      return `DELETE FROM main.${name};
        INSERT INTO main.${name} (rowid, ${cols}) SELECT rowid, ${cols} FROM fresh.${name};`;
    });
    return `BEGIN; ${rows.join('\n')} COMMIT;`;
  } finally {
    db.close();
  }
}
