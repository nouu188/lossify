import type { Hrana, Stmt } from './hrana';

/*
 * What stands in an online database besides the tables of schema.prisma. None of it is in the copy that this server reads,
 * and Prisma does not know it.
 */

/** Who may save, and the number of the last save, which is higher each time. One row. */
export const WRITER = '_lossify_writer';
/** The bytes of the backstage pictures. On an own server they are files. */
export const PICTURES = '_lossify_pictures';
/** Bytes that were sent in a month. */
export const SENT = '_lossify_sent';
/** There only while `yarn db:move` fills the database. */
export const UNFINISHED = '_lossify_unfinished';

const SQL: Record<string, string[]> = {
  [WRITER]: [
    `CREATE TABLE IF NOT EXISTS "${WRITER}" (id INTEGER PRIMARY KEY CHECK (id = 1), holder TEXT NOT NULL, seq INTEGER NOT NULL)`,
    `INSERT OR IGNORE INTO "${WRITER}" VALUES (1, '', 0)`,
  ],
  [PICTURES]: [
    // Without a rowid, the long bytes would lie in the index of the key.
    `CREATE TABLE IF NOT EXISTS "${PICTURES}" (id TEXT NOT NULL, size TEXT NOT NULL, bytes BLOB NOT NULL, addedAt INTEGER NOT NULL, PRIMARY KEY (id, size))`,
  ],
  [SENT]: [
    `CREATE TABLE IF NOT EXISTS "${SENT}" (month TEXT PRIMARY KEY, bytes INTEGER NOT NULL)`,
  ],
  // The table of Prisma, word for word as `prisma migrate deploy` makes it.
  _prisma_migrations: [
    `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
)`,
  ],
};

/** Makes the ones that are missing. Asks first: a database that has them all is only read. */
export async function makeOwnTables(remote: Hrana): Promise<void> {
  const [there] = await remote.read([
    { sql: "SELECT name FROM sqlite_master WHERE type = 'table'" },
  ]);
  const names = new Set(there.rows.map(([name]) => name));
  if (names.has(UNFINISHED))
    throw new Error(
      'This database is only half filled: `yarn db:move` into it did not end. Use an empty one.',
    );
  const missing: Stmt[] = Object.entries(SQL)
    .filter(([name]) => !names.has(name))
    .flatMap(([, texts]) => texts.map((sql) => ({ sql })));
  if (missing.length > 0) await remote.write(missing);
}

export const WHO: Stmt = { sql: `SELECT holder, seq FROM "${WRITER}"` };
