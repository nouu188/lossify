import type Database from 'better-sqlite3';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { quoted, tablesOf } from './copy';
import type { Stmt } from './hrana';
import { WRITER } from './own-tables';

interface Migration {
  name: string;
  sql: string;
}

/** backend/prisma/migrations, from src/database/online as well as from dist/database/online. */
export const MIGRATIONS = join(__dirname, '../../../prisma/migrations');

const TOKENS =
  /'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\/|;|[^;'"\-/]+|[-/]/g;

/** The statements of a migration, one by one. Prisma writes no triggers, the only thing with a ";" inside. */
export function statementsOf(sql: string): string[] {
  const found: string[] = [];
  let text = '';
  for (const [token] of sql.matchAll(TOKENS)) {
    if (token === ';') {
      if (text) found.push(text.trimEnd());
      text = '';
    } else if (text) text += token;
    else if (!/^(--|\/\*)/.test(token)) text = token.trimStart();
  }
  if (text.trim()) found.push(text.trimEnd());
  return found;
}

/** The ones that this database does not have yet, in their order. */
export function waiting(
  db: Database.Database,
  folder: string,
  warn: (message: string) => void,
): Migration[] {
  const done = new Set(
    db
      .prepare(
        'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
      )
      .pluck()
      .all() as string[],
  );
  const names = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const newer = [...done].filter((name) => !names.includes(name));
  if (newer.length > 0)
    warn(
      `The database is newer than this Lossify: it knows ${newer.join(', ')}`,
    );
  return names
    .filter((name) => !done.has(name))
    .map((name) => ({
      name,
      sql: readFileSync(join(folder, name, 'migration.sql'), 'utf8'),
    }));
}

/**
 * Does it here first, whole or not at all, and says what has to be sent. If a table has another number of rows there at the
 * end, nothing of it stays: a table that is rebuilt while foreign keys are on would take the rows with it that point to it.
 */
export function tryHere(
  db: Database.Database,
  { name, sql }: Migration,
): Stmt[] {
  const now = Date.now();
  const stmts: Stmt[] = [
    ...statementsOf(sql).map((text) => ({ sql: text })),
    {
      sql: 'INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES (?, ?, ?, ?, ?, 1)',
      args: [
        randomUUID(),
        createHash('sha256').update(sql).digest('hex'),
        BigInt(now),
        name,
        BigInt(now),
      ],
    },
  ];
  db.pragma('foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    for (const { sql: text, args } of stmts)
      if (args) db.prepare(text).run(...args);
      else db.exec(text);
    const broken = db.pragma('foreign_key_check') as unknown[];
    if (broken.length > 0)
      throw new Error(`${broken.length} rows point to nothing`);
    db.exec('COMMIT');
  } catch (error) {
    if (db.inTransaction) db.exec('ROLLBACK');
    throw new Error(
      `The migration ${name} does not fit this database: ${(error as Error).message}. Nothing was changed.`,
    );
  }
  const counts = tablesOf(db).map((table): Stmt => {
    const count = `SELECT count(*) FROM ${quoted(table)}`;
    // Without a number for "seq" the whole request fails.
    return {
      sql: `UPDATE "${WRITER}" SET seq = CASE WHEN (${count}) = ? THEN seq END`,
      args: [db.prepare(count).pluck().get() as bigint],
    };
  });
  return [...stmts, ...counts];
}
