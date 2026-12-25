import { Logger } from '@nestjs/common';
import Database from 'better-sqlite3';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { everything, migrated, onlineLab } from '../../../test/helpers/online';
import { MIGRATIONS, statementsOf } from './migrations';

describe('statementsOf', () => {
  it('takes a migration apart, and leaves out what is only a comment', () => {
    const sql = `-- RedefineTables; with two rows
PRAGMA foreign_keys=OFF;
/* a; b */ CREATE TABLE "a;b" (
  "note" TEXT NOT NULL DEFAULT 'it''s; fine', -- a comment; inside
  "n" INTEGER DEFAULT -1
);
INSERT INTO "a;b" ("note") VALUES ('--no comment'), ('/');
-- the end;
`;
    expect(statementsOf(sql)).toEqual([
      'PRAGMA foreign_keys=OFF',
      `CREATE TABLE "a;b" (
  "note" TEXT NOT NULL DEFAULT 'it''s; fine', -- a comment; inside
  "n" INTEGER DEFAULT -1
)`,
      `INSERT INTO "a;b" ("note") VALUES ('--no comment'), ('/')`,
    ]);
    expect(statementsOf('SELECT 1')).toEqual(['SELECT 1']);
    expect(statementsOf('-- nothing\n')).toEqual([]);
  });
});

describe('Migrations of a database online', () => {
  let lab: Awaited<ReturnType<typeof onlineLab>>;
  let folder: string;
  beforeAll(() => void migrated(), 60_000);
  beforeEach(() => {
    for (const how of ['log', 'warn', 'error'] as const)
      jest.spyOn(Logger.prototype, how).mockImplementation();
  });
  afterEach(async () => {
    await lab.close();
    jest.restoreAllMocks();
  });

  /** A stand-in with nothing in it, or with every table. */
  const start = async (options: Parameters<typeof onlineLab>[0] = {}) => {
    lab = await onlineLab(options);
    folder = join(lab.dir, 'migrations');
    cpSync(MIGRATIONS, folder, { recursive: true });
  };
  const write = (name: string, sql: string) => {
    mkdirSync(join(folder, name));
    writeFileSync(join(folder, name, 'migration.sql'), sql);
  };
  const open = () => lab.open({ migrations: folder });

  it('make the same tables as the usual command, and are remembered in the same way', async () => {
    await start({ file: `${migrated()}.empty` });
    const { prisma, online } = open();
    await online.open();
    const [there, usual] = [lab.turso.db, new Database(migrated())];
    const tables = (db: Database.Database) =>
      db
        .prepare(
          "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE '%\\_lossify%' ESCAPE '\\' ORDER BY type, name",
        )
        .all();
    const notes = (db: Database.Database) =>
      db
        .prepare(
          `SELECT migration_name, checksum, typeof(finished_at) f, typeof(started_at) s, applied_steps_count n, logs, rolled_back_at FROM _prisma_migrations ORDER BY migration_name`,
        )
        .all();
    expect(tables(there)).toEqual(tables(usual));
    expect(notes(there)).toEqual(notes(usual));
    usual.close();

    await prisma.user.create({ data: { email: 'a@x', name: 'a' } });
    await prisma.$disconnect();
    lab.turso.resetCounts();
    const again = open();
    expect(await again.prisma.user.count()).toBe(1);
    // Looking for tables, the copy in two parts, and taking over.
    expect(lab.turso.counts.requests).toBe(4);
    rmSync(`${migrated()}.empty`, { force: true });
  }, 20_000);

  it('leave nothing behind when one does not fit', async () => {
    await start();
    write(
      '20270101000000_broken',
      'CREATE TABLE "Half" ("id" TEXT PRIMARY KEY);\nALTER TABLE "Nobody" ADD COLUMN "x" TEXT;\n',
    );
    const before = everything(lab.turso.db);
    await expect(open().online.open()).rejects.toThrow(
      /20270101000000_broken does not fit/,
    );
    expect(everything(lab.turso.db)).toEqual(before);
  });

  /** How Prisma changes a table that others point to: a new one takes its place. */
  const rebuild = () => {
    lab.turso.db.exec(
      `INSERT INTO "User" (id, email, name) VALUES ('u', 'a@x', 'A');
       INSERT INTO "Session" (id, userId, expiresAt) VALUES ('s', 'u', '2030-01-01T00:00:00.000+00:00')`,
    );
    const user = lab.turso.db
      .prepare("SELECT sql FROM sqlite_master WHERE name = 'User'")
      .pluck()
      .get() as string;
    write(
      '20270102000000_rebuild',
      `PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
${user.replace('"User"', '"new_User"')};
INSERT INTO "new_User" SELECT * FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
`,
    );
  };
  const sessions = () =>
    lab.turso.db.prepare('SELECT count(*) FROM "Session"').pluck().get();

  it('keep the rows that point to a table that is built again', async () => {
    await start();
    rebuild();
    expect(await open().prisma.session.count()).toBe(1);
    expect(sessions()).toBe(1);
  });

  it('do nothing rather than lose rows, where foreign keys can not be switched off', async () => {
    await start({ keepsForeignKeys: true });
    rebuild();
    await expect(open().online.open()).rejects.toThrow(/did not get through/);
    expect(sessions()).toBe(1);
  });

  it('refuse a database that was filled only half', async () => {
    await start();
    lab.turso.db.exec('CREATE TABLE _lossify_unfinished (x)');
    await expect(open().online.open()).rejects.toThrow(/half filled/);
  });
});
