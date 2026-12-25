import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TOKEN } from '../../scripts/fake-turso';
import { PrismaClient } from '../../src/generated/prisma/client';
import { OnlineDatabase } from '../../src/database/online/online-database';
import type { OnlineOptions } from '../../src/database/online/online-database';
import { startFakeTurso } from './fake-turso';
import type { FakeTursoOptions } from './fake-turso';

export { TOKEN };
export type FakeTurso = Awaited<ReturnType<typeof startFakeTurso>>;

/** Every row of every table of Lossify, as text. */
export function everything(db: Database.Database): Record<string, string> {
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_lossify%' ESCAPE '\\' ORDER BY name",
    )
    .pluck()
    .all() as string[];
  return Object.fromEntries(
    tables.map((name) => [
      name,
      JSON.stringify(
        db.prepare(`SELECT rowid AS _rowid, * FROM "${name}" ORDER BY 1`).all(),
      ),
    ]),
  );
}

/** What the copy of a server holds now. Only for tests: nobody else looks into it. */
export function copyOf(online: OnlineDatabase): Record<string, string> {
  const { file } = online as unknown as { file: string };
  const db = new Database(file, { readonly: true });
  try {
    return everything(db);
  } finally {
    db.close();
  }
}

/** A stand-in for Turso with the tables of Lossify and one person in it, and servers on it. All gone with `close`. */
export async function onlineLab(options: Partial<FakeTursoOptions> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'online-lab-'));
  const file = join(dir, 'turso.db');
  if (!options.file) copyFileSync(migrated(), file);
  const turso = await startFakeTurso({ file, token: TOKEN, ...options });
  const servers: PrismaClient[] = [];
  return {
    dir,
    turso,
    /** A server, or a script, with its own copy. */
    open: (more: Partial<OnlineOptions> = {}) => {
      const online = new OnlineDatabase({
        url: turso.url,
        token: TOKEN,
        patienceMs: 300,
        ...more,
      });
      const prisma = new PrismaClient({
        adapter: online,
        transactionOptions: { maxWait: 20_000, timeout: 30_000 },
      });
      servers.push(prisma);
      return { online, prisma };
    },
    close: async () => {
      turso.recover();
      for (const prisma of servers) await prisma.$disconnect();
      await turso.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

let template: string | undefined;
/** A file with all tables, made once by the usual command. */
export function migrated(): string {
  if (template && existsSync(template)) return template;
  const dir = mkdtempSync(join(tmpdir(), 'online-lab-'));
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
  template = join(dir, 'migrated.db');
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: join(__dirname, '../..'),
    env: { ...process.env, DATABASE_URL: `file:${template}` },
    stdio: 'pipe',
  });
  return template;
}
