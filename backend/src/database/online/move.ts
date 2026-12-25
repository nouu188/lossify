import Database from 'better-sqlite3';
import { createHash, randomUUID } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { picturesOf } from '../../modules/backstage/pictures-folder';
import { pull, quoted, removeFile, schemaOf, tablesOf, writerOf } from './copy';
import { Hrana, Refused, again, messageOf } from './hrana';
import type { SqlValue, Stmt } from './hrana';
import { PICTURES, UNFINISHED, WHO, WRITER, makeOwnTables } from './own-tables';

/** `file:…`, or the address and token of one online. */
export interface Place {
  url: string;
  token: string | null;
}
type Size = 'picture' | 'small';
const SIZES: Size[] = ['picture', 'small'];
const ENDING = { picture: '.jpg', small: '.small.jpg' };
type ReadPicture = (id: string, size: Size) => Promise<Buffer | null>;

const PATIENCE_MS = 30_000;
/** A line that breaks for a moment ends nothing: it is tried again after half a second, one, two and four. */
const patiently = <T>(work: () => Promise<T>) => again(work, 5, 500);
/** Of one request while a database is filled. */
const ROWS = 400;
const CHARS = 500_000;

const isFile = ({ url }: Place) => url.startsWith('file:');
const pathOf = ({ url }: Place) => resolve(url.replace(/^file:/, ''));
const hasTable = (db: Database.Database, name: string) =>
  db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name) !== undefined;

/** The database as it is now, in one file. Whoever uses it can go on. */
async function snapshot(
  from: Place,
  dir: string,
): Promise<{ file: string; read: ReadPicture; close: () => void }> {
  const file = join(dir, 'now.db');
  if (!isFile(from)) {
    const remote = new Hrana(from.url, from.token);
    await patiently(() => pull(remote, file));
    return { file, read: onlinePicture(remote), close: () => remote.close() };
  }
  const path = pathOf(from);
  if (!existsSync(path)) throw new Error(`There is no ${path}`);
  const db = new Database(path, { readonly: true });
  db.prepare('VACUUM INTO ?').run(file);
  if (!hasTable(db, PICTURES)) {
    db.close();
    return { file, read: pictureIn(picturesOf(from.url)), close: () => {} };
  }
  // A backup of one online.
  const one = db
    .prepare(`SELECT bytes FROM "${PICTURES}" WHERE id = ? AND size = ?`)
    .pluck();
  const read: ReadPicture = (id, size) =>
    Promise.resolve((one.get(id, size) as Buffer | undefined) ?? null);
  return { file, read, close: () => db.close() };
}

const onlinePicture =
  (remote: Hrana): ReadPicture =>
  async (id, size) => {
    const sql = `SELECT bytes FROM "${PICTURES}" WHERE id = ? AND size = ?`;
    const [{ rows }] = await patiently(() =>
      remote.read([{ sql, args: [id, size] }], PATIENCE_MS),
    );
    return rows.length > 0 ? Buffer.from(rows[0][0] as Uint8Array) : null;
  };
const pictureIn =
  (folder: string): ReadPicture =>
  (id, size) => {
    const path = join(folder, id + ENDING[size]);
    return Promise.resolve(existsSync(path) ? readFileSync(path) : null);
  };

/** How many rows each table has, and one line that changes with any of them. */
export function fingerprint(file: string): Record<string, string> {
  const db = new Database(file, { readonly: true });
  try {
    db.defaultSafeIntegers(true);
    return Object.fromEntries(
      tablesOf(db).map((table) => {
        const hash = createHash('sha256');
        let rows = 0;
        const all = db.prepare(
          `SELECT rowid AS "_rowid", * FROM ${quoted(table)} ORDER BY rowid`,
        );
        for (const row of all.raw().iterate() as Iterable<SqlValue[]>) {
          hash.update(JSON.stringify(row, asText));
          rows++;
        }
        return [table, `${rows} ${hash.digest('hex')}`];
      }),
    );
  } finally {
    db.close();
  }
}
const asText = (_key: string, value: unknown) =>
  typeof value === 'bigint' ? `${value}n` : value;

export interface Moved {
  rows: number;
  pictures: number;
  /** There is a row, and no bytes. */
  missing: number;
}

/**
 * Copies a whole database, with its pictures, to a place where there is none, and compares all of it at the end. Nothing is
 * deleted, at neither end. `inside`: the pictures go into the file as well, so that a backup is one file.
 */
export async function copyDatabase(
  from: Place,
  to: Place,
  { inside = false } = {},
): Promise<Moved> {
  if (!isFile(from) && !isFile(to))
    throw new Error(
      'One of the two has to be a file. From one online database to another: first to a file, then from there.',
    );
  if (isFile(to)) assertNothing(to);
  const dir = mkdtempSync(join(tmpdir(), 'lossify-move-'));
  try {
    const source = await snapshot(from, dir);
    try {
      const db = new Database(source.file);
      const ids = db
        .prepare('SELECT fileId FROM "BackstagePicture" WHERE bytes > 0')
        .pluck()
        .all() as string[];
      // Of a backup: they go where pictures belong in the new place.
      if (hasTable(db, PICTURES)) {
        db.exec(`DROP TABLE "${PICTURES}"`);
        db.exec('VACUUM');
      }
      db.pragma('journal_mode = DELETE');
      db.close();
      const before = fingerprint(source.file);
      const fill = isFile(to) ? fillFile : fillOnline;
      const missing = await fill(source, ids, to, dir, before, inside);
      const rows = Object.values(before).map((line) => Number.parseInt(line));
      return {
        rows: rows.reduce((a, b) => a + b, 0),
        pictures: ids.length - missing,
        missing,
      };
    } finally {
      source.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function assertNothing(to: Place): void {
  const path = pathOf(to);
  for (const there of [path, `${path}-wal`, resolve(picturesOf(to.url))])
    if (existsSync(there))
      throw new Error(`${there} is there already. Use a new name.`);
}

const assertSame = (
  before: Record<string, string>,
  after: Record<string, string>,
): void => {
  for (const [table, line] of Object.entries(before))
    if (after[table] !== line)
      throw new Error(`${table} is not the same in the new place`);
};

type Fill = (
  source: { file: string; read: ReadPicture },
  ids: string[],
  to: Place,
  dir: string,
  before: Record<string, string>,
  inside: boolean,
) => Promise<number>;

/** Under another name until everything is in it: half a backup looks like a good one to whoever needs it. */
const fillFile: Fill = async (source, ids, to, _dir, before, inside) => {
  const path = pathOf(to);
  const part = `${path}.part`;
  const folder = resolve(picturesOf(to.url));
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  try {
    copyFileSync(source.file, part);
    const missing = await fillPart(source, ids, part, inside ? null : folder);
    assertSame(before, fingerprint(part));
    renameSync(part, path);
    return missing;
  } catch (error) {
    removeFile(part);
    // Made here: before that there was none.
    if (!inside) rmSync(folder, { recursive: true, force: true });
    throw error;
  }
};

/** `folder` null: the pictures go into the file. */
async function fillPart(
  source: { read: ReadPicture },
  ids: string[],
  path: string,
  folder: string | null,
): Promise<number> {
  const db = new Database(path);
  let missing = 0;
  try {
    let put: (id: string, size: Size, bytes: Buffer) => void;
    if (!folder) {
      db.exec(
        `CREATE TABLE "${PICTURES}" (id TEXT NOT NULL, size TEXT NOT NULL, bytes BLOB NOT NULL, addedAt INTEGER NOT NULL, PRIMARY KEY (id, size))`,
      );
      const insert = db.prepare(
        `INSERT INTO "${PICTURES}" VALUES (?, ?, ?, ?)`,
      );
      put = (id, size, bytes) => insert.run(id, size, bytes, Date.now());
    } else {
      mkdirSync(folder, { mode: 0o700 });
      put = (id, size, bytes) =>
        writeFileSync(join(folder, id + ENDING[size]), bytes, { mode: 0o600 });
    }
    for (const id of ids) {
      let isWhole = true;
      for (const size of SIZES) {
        const bytes = await source.read(id, size);
        if (bytes) put(id, size, bytes);
        else isWhole = false;
      }
      if (!isWhole) missing++;
    }
  } finally {
    db.close();
  }
  return missing;
}

const fillOnline: Fill = async (source, ids, to, dir, before) => {
  const remote = new Hrana(to.url, to.token);
  const me = randomUUID();
  let seq = 0n;
  let isBegun = false;
  /**
   * Once, however often the line breaks. A server that takes this database over meanwhile, and one that starts now, must not
   * work with half of it.
   */
  const write = async (stmts: Stmt[]) => {
    // The first one takes it from whoever had it.
    const guard: Stmt = {
      sql: `UPDATE "${WRITER}" SET holder = ?, seq = CASE WHEN holder ${isBegun ? '=' : '<>'} ? AND seq = ? THEN seq + 1 END`,
      args: [me, me, seq],
    };
    await patiently(async () => {
      try {
        await remote.write([guard, ...stmts], {
          foreignKeys: false,
          patienceMs: PATIENCE_MS,
        });
      } catch (error) {
        if (!(error instanceof Refused && error.isConstraint)) throw error;
        // An earlier try may have arrived after all.
        const [who] = await remote.read([WHO], PATIENCE_MS);
        const now = writerOf(who);
        if (now.holder !== me || now.seq !== seq + 1n) throw error;
      }
    });
    isBegun = true;
    seq++;
  };
  const db = new Database(source.file, { readonly: true });
  db.defaultSafeIntegers(true);
  try {
    const there = await assertEmpty(remote, source.file, dir);
    const { hasTables } = there;
    seq = there.seq;
    await write([
      { sql: `CREATE TABLE "${UNFINISHED}" (since TEXT NOT NULL)` },
    ]);
    const make = (type: string) =>
      (
        db
          .prepare(
            "SELECT name, sql FROM sqlite_master WHERE type = ? AND sql IS NOT NULL AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name <> '_prisma_migrations' ORDER BY rowid",
          )
          .all(type) as { name: string; sql: string }[]
      ).map(({ sql }): Stmt => ({ sql }));
    if (!hasTables) await write(make('table'));
    for (const table of tablesOf(db))
      if (!hasTables || table !== '_prisma_migrations')
        for (const stmts of insertsOf(db, table)) await write(stmts);
    if (!hasTables) await write(make('index'));

    let missing = 0;
    for (const id of ids) {
      const stmts: Stmt[] = [];
      for (const size of SIZES) {
        const bytes = await source.read(id, size);
        if (!bytes) continue;
        stmts.push({
          sql: `INSERT INTO "${PICTURES}" (id, size, bytes, addedAt) VALUES (?, ?, ?, ?)`,
          args: [id, size, bytes, Date.now()],
        });
      }
      if (stmts.length < SIZES.length) missing++;
      if (stmts.length === 0) continue;
      await write(stmts);
      for (const { args = [] } of stmts) {
        const [, size, bytes] = args as [string, Size, Buffer];
        const there = await onlinePicture(remote)(id, size);
        if (!there?.equals(bytes))
          throw new Error('A picture did not arrive as it was.');
      }
    }

    const copy = join(dir, 'there.db');
    await patiently(() => pull(remote, copy));
    const same = { ...before };
    if (hasTables) delete same._prisma_migrations;
    assertSame(same, fingerprint(copy));
    await write([
      { sql: `DROP TABLE "${UNFINISHED}"` },
      { sql: `UPDATE "${WRITER}" SET holder = ''` },
    ]);
    return missing;
  } catch (error) {
    if (!isBegun) throw error;
    throw new Error(
      `${messageOf(error)}. The new database is only half filled, and no server starts with it: delete it, make an empty one, and begin again. The old place is as it was.`,
    );
  } finally {
    db.close();
    remote.close();
  }
};

/** `hasTables`: they are there already, because a server was started with it. They have no rows. */
async function assertEmpty(
  remote: Hrana,
  source: string,
  dir: string,
): Promise<{ hasTables: boolean; seq: bigint }> {
  await patiently(() => makeOwnTables(remote));
  const file = join(dir, 'before.db');
  const { seq } = await patiently(() => pull(remote, file));
  const [{ rows }] = await patiently(() =>
    remote.read([{ sql: `SELECT count(*) FROM "${PICTURES}"` }]),
  );
  const db = new Database(file, { readonly: true });
  try {
    const tables = tablesOf(db).filter((name) => name !== '_prisma_migrations');
    const isFilled = tables.some((name) =>
      db.prepare(`SELECT 1 FROM ${quoted(name)} LIMIT 1`).get(),
    );
    if (isFilled || Number(rows[0][0]) > 0)
      throw new Error(
        'There is something in that database already. Nothing was changed. Use an empty one.',
      );
    if (tables.length > 0 && schemaOf(file) !== schemaOf(source))
      throw new Error(
        'The tables in that database are of another version of Lossify. Nothing was changed. Use an empty one.',
      );
    return { hasTables: tables.length > 0, seq };
  } finally {
    db.close();
  }
}

/** All rows of a table with their rowids, in pieces that fit into a request. */
function* insertsOf(db: Database.Database, table: string): Generator<Stmt[]> {
  const cols = (
    db.pragma(`table_info(${quoted(table)})`) as { name: string }[]
  ).map((col) => quoted(col.name));
  const sql = `INSERT INTO ${quoted(table)} (rowid, ${cols.join()}) VALUES (?${',?'.repeat(cols.length)})`;
  let stmts: Stmt[] = [];
  let chars = 0;
  const all = db.prepare(
    `SELECT rowid AS "_rowid", * FROM ${quoted(table)} ORDER BY rowid`,
  );
  for (const row of all.raw().iterate() as Iterable<SqlValue[]>) {
    stmts.push({ sql, args: row });
    chars += sql.length + row.reduce((n: number, v) => n + String(v).length, 0);
    if (stmts.length < ROWS && chars < CHARS) continue;
    yield stmts;
    stmts = [];
    chars = 0;
  }
  if (stmts.length > 0) yield stmts;
}
