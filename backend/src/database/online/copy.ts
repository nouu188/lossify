import Database from 'better-sqlite3';
import { rmSync } from 'node:fs';
import { Refused } from './hrana';
import type { Hrana, Result, Stmt } from './hrana';
import { WHO } from './own-tables';

/** Who saves, and how often was saved. The same number later: nothing has changed since. */
export interface Writer {
  holder: string;
  seq: bigint;
}
export const writerOf = ({ rows: [[holder, seq]] }: Result): Writer => ({
  holder: holder as string,
  seq: seq as bigint,
});

/** Rows of each table in one request. */
const PAGE = 400;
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
  throw new Error('Somebody saves all the time: the database can not be read');
}

/** null: somebody saved meanwhile, so the tables may not fit together. */
async function fill(
  db: Database.Database,
  remote: Hrana,
): Promise<Writer | null> {
  db.pragma('journal_mode = WAL');
  // It is thrown away with the process, and nobody waits for the disk.
  db.pragma('synchronous = OFF');
  db.pragma('foreign_keys = OFF');
  db.defaultSafeIntegers(true);
  const [who, schema] = await remote.read([WHO, { sql: SCHEMA }], PATIENCE_MS);
  const writer = writerOf(who);
  const make = (isTable: boolean) => {
    for (const [type, , sql] of schema.rows)
      if ((type === 'table') === isTable) db.exec(sql as string);
  };
  make(true);

  let size = PAGE;
  let left = tablesOf(db).map((name) => ({ name, after: FIRST }));
  while (left.length > 0) {
    const pages: Stmt[] = left.map(({ name, after }) => ({
      sql: `SELECT rowid AS "_rowid", * FROM ${quoted(name)} WHERE rowid > ? ORDER BY rowid LIMIT ${size}`,
      args: [after],
    }));
    let answers: Result[];
    try {
      // At the end: somebody may get in between two of them.
      answers = await remote.read([...pages, WHO], PATIENCE_MS);
    } catch (error) {
      if (!isTooLarge(error) || size === 1) throw error;
      size = Math.ceil(size / 8);
      continue;
    }
    const results = answers.slice(0, -1);
    if (writerOf(answers[pages.length]).seq !== writer.seq) return null;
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
