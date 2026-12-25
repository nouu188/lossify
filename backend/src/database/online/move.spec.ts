import Database from 'better-sqlite3';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  TOKEN,
  everything,
  migrated,
  onlineLab,
} from '../../../test/helpers/online';
import { copyDatabase } from './move';
import type { Place } from './move';
import { tryOut } from './try-out';

const file = (path: string): Place => ({ url: `file:${path}`, token: null });

describe('Moving a database', () => {
  let dir: string;
  let source: string;
  const labs: Awaited<ReturnType<typeof onlineLab>>[] = [];
  beforeAll(() => void migrated(), 60_000);

  /** A club with 1,000 songs that nobody can guess the types of, and two pictures, one of them only half there. */
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'move-'));
    source = join(dir, 'club.db');
    copyFileSync(migrated(), source);
    const db = new Database(source);
    db.pragma('synchronous = OFF');
    db.exec(`
      INSERT INTO "Workspace" (id, name, parts, updatedAt) VALUES ('w', 'CLB “Âm nhạc” 🎸', '["Hát"]', '2026-01-01T00:00:00.000+00:00');
      INSERT INTO "Space" (id, workspaceId, name, eventAt, updatedAt, cover, lineup) VALUES ('s', 'w', 'Đêm nhạc', '2026-01-01T00:00:00.000+00:00', '2026-01-01T00:00:00.000+00:00', '{}', '[]');
    `);
    const add = db.prepare(
      'INSERT INTO "User" (id, email, name) VALUES (?, ?, ?)',
    );
    for (let i = 0; i < 1_000; i++)
      add.run(`u${i}`, `${i}@x`, `'${i}"\n\0é`.repeat(9));
    db.exec(`DELETE FROM "User" WHERE id IN ('u3', 'u4')`);
    const picture = db.prepare(
      `INSERT INTO "BackstagePicture" (id, fileId, spaceId, width, height, bytes, takenAt) VALUES (?, ?, 's', 1, 1, ?, '2026-01-01T00:00:00.000+00:00')`,
    );
    picture.run('p1', 'whole', 10);
    picture.run('p2', 'half', 10);
    picture.run('p3', 'deleted', 0);
    db.close();
    mkdirSync(`${source}.pictures`);
    const put = (name: string, bytes: string) =>
      writeFileSync(join(`${source}.pictures`, name), bytes);
    put('whole.jpg', 'large\0\xff');
    put('whole.small.jpg', 'small');
    put('half.small.jpg', 'small');
    put('nobody.jpg', 'left over');
  });
  afterEach(async () => {
    for (const lab of labs.splice(0)) await lab.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const lab = async (options?: Parameters<typeof onlineLab>[0]) => {
    const made = await onlineLab(options);
    labs.push(made);
    return made;
  };
  const empty = () => lab({ file: join(dir, 'turso.db') });
  const place = ({ turso }: Awaited<ReturnType<typeof onlineLab>>): Place => ({
    url: turso.url,
    token: TOKEN,
  });
  const rowsOf = (path: string) => {
    const db = new Database(path, { readonly: true });
    try {
      return everything(db);
    } finally {
      db.close();
    }
  };

  it('goes online and back to a server of your own, with every row and picture', async () => {
    const online = await empty();
    const moved = { rows: 1_003 + 1, pictures: 1, missing: 1 };
    const { rows, ...pictures } = await copyDatabase(
      file(source),
      place(online),
    );
    expect(pictures).toEqual({ pictures: 1, missing: 1 });
    expect(rows).toBeGreaterThanOrEqual(moved.rows);
    expect(everything(online.turso.db)).toEqual(rowsOf(source));

    // A server works with it at once.
    const { prisma } = online.open();
    expect(await prisma.user.count()).toBe(998);
    await prisma.user.create({ data: { email: 'new@x', name: 'new' } });
    await prisma.$disconnect();

    const back = join(dir, 'back', 'prod.db');
    await copyDatabase(place(online), file(back));
    expect(rowsOf(back)).toEqual(everything(online.turso.db));
    expect(readdirSync(`${back}.pictures`).sort()).toEqual([
      'half.small.jpg',
      'whole.jpg',
      'whole.small.jpg',
    ]);
    for (const name of ['whole.jpg', 'whole.small.jpg'])
      expect(readFileSync(join(`${back}.pictures`, name))).toEqual(
        readFileSync(join(`${source}.pictures`, name)),
      );
    expect(statSync(`${back}.pictures`).mode & 0o777).toBe(0o700);
    // The same tables as `prisma migrate deploy` makes, and nothing that only an online one has.
    const db = new Database(back, { readonly: true });
    expect(
      db
        .prepare("SELECT 1 FROM sqlite_master WHERE name LIKE '%lossify%'")
        .all(),
    ).toEqual([]);
    db.close();
  }, 30_000);

  it('is one file as a backup, while a server uses it, and can be put anywhere', async () => {
    const online = await empty();
    await copyDatabase(file(source), place(online));
    const { prisma } = online.open();
    await prisma.user.count();
    const backup = join(dir, 'backup.db');
    await copyDatabase(place(online), file(backup), { inside: true });
    expect(existsSync(`${backup}.pictures`)).toBe(false);
    expect(rowsOf(backup)).toEqual(rowsOf(source));
    // The server has not noticed.
    await prisma.user.create({ data: { email: 'new@x', name: 'new' } });

    const own = join(dir, 'own.db');
    await copyDatabase(file(backup), file(own));
    expect(rowsOf(own)).toEqual(rowsOf(source));
    expect(readFileSync(join(`${own}.pictures`, 'whole.jpg'))).toEqual(
      readFileSync(join(`${source}.pictures`, 'whole.jpg')),
    );
  }, 30_000);

  it('has no half of what somebody saves while a backup is made', async () => {
    const online = await lab();
    await online.open().online.open();
    const { db } = online.turso;
    // Before the tables are read, and between two of them: a person with a session.
    for (let n = 0; n < 12; n++) {
      online.turso.between(n, () =>
        db.exec(`BEGIN;
          UPDATE _lossify_writer SET seq = seq + 1;
          INSERT INTO "User" (id, email, name) VALUES ('u${n}', '${n}@x', 'b');
          INSERT INTO "Session" (id, userId, expiresAt) VALUES ('s${n}', 'u${n}', '2030-01-01T00:00:00.000+00:00');
          COMMIT`),
      );
      const path = join(dir, `${n}.db`);
      await copyDatabase(place(online), file(path), { inside: true });
      const backup = new Database(path, { readonly: true });
      const count = `SELECT (SELECT count(*) FROM "User") - (SELECT count(*) FROM "Session")`;
      expect(backup.pragma('foreign_key_check')).toEqual([]);
      expect(backup.prepare(count).pluck().get()).toBe(0);
      backup.close();
    }
  }, 60_000);

  it('goes into tables that a first start has made, as long as nothing is in them', async () => {
    const online = await lab();
    await copyDatabase(file(source), place(online));
    expect(await online.open().prisma.user.count()).toBe(998);

    const before = everything(online.turso.db);
    await expect(copyDatabase(file(source), place(online))).rejects.toThrow(
      /something in that database already/,
    );
    expect(everything(online.turso.db)).toEqual(before);
    await expect(copyDatabase(file(source), file(source))).rejects.toThrow(
      /is there already/,
    );
  }, 30_000);

  it('puts up with a line that breaks, and writes nothing twice', async () => {
    const online = await empty();
    const all = [
      'cut-before',
      'cut-after',
      'busy',
      'bad-gateway',
      'too-many',
      'cut-after',
    ] as const;
    // In between it goes well for a while.
    for (const fault of all)
      online.turso.fail('none', 'none', 'none', 'none', 'none', fault);
    await copyDatabase(file(source), place(online));
    expect(online.turso.left()).toBeLessThan(12);
    online.turso.recover();
    expect(everything(online.turso.db)).toEqual(rowsOf(source));

    const backup = join(dir, 'backup.db');
    online.turso.fail('cut-before', 'none', 'bad-gateway', 'none', 'busy');
    await copyDatabase(place(online), file(backup), { inside: true });
    expect(online.turso.left()).toBe(0);
    expect(rowsOf(backup)).toEqual(rowsOf(source));
  }, 60_000);

  it('leaves no half backup behind', async () => {
    const online = await empty();
    await copyDatabase(file(source), place(online));
    const before = readdirSync(dir).sort();
    // The rows have come, the pictures have not.
    for (const to of ['backup.db', 'own.db']) {
      online.turso.fail('none', 'none', 'none', 'none', 'blocked');
      await expect(
        copyDatabase(place(online), file(join(dir, to)), {
          inside: to === 'backup.db',
        }),
      ).rejects.toThrow();
      expect(online.turso.left()).toBe(0);
      expect(readdirSync(dir).sort()).toEqual(before);
    }
  }, 30_000);

  it('leaves half a copy that no server starts with', async () => {
    const online = await empty();
    online.turso.setDelay(20);
    const work = copyDatabase(file(source), place(online)).catch(
      (error: Error) => error,
    );
    const isFilling = () =>
      online.turso.db
        .prepare(
          "SELECT count(*) FROM sqlite_master WHERE name = '_lossify_unfinished'",
        )
        .pluck()
        .get();
    while (!isFilling()) await new Promise((next) => setTimeout(next, 5));
    online.turso.fail('blocked');
    expect(((await work) as Error).message).toMatch(
      /only half filled.*as it was/,
    );
    await expect(online.open().online.open()).rejects.toThrow(/half filled/);
    await expect(copyDatabase(file(source), place(online))).rejects.toThrow(
      /half filled/,
    );
  }, 30_000);
});

describe('Trying a database out', () => {
  it('works beside the settings for working on Lossify, as every script does', () => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      // Not with npx: inside `yarn test` it adds warnings of its own.
      ['--import', 'tsx', 'scripts/try-db.ts'],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DEV_LOGIN_ENABLED: 'true',
          DEV_LOGIN_CODE: 'lossify-dev',
          // Not an address of this machine for the settings, and nobody is there.
          DATABASE_URL: 'https://0.0.0.0:9',
          DATABASE_TOKEN: 'a-token',
        },
      },
    );
    expect(stderr).toBe('');
    expect(stdout).toMatch(/^WRONG {2}Lets Lossify in: No answer/);
    expect(status).toBe(1);
  }, 60_000);

  it('finds nothing wrong with the stand-in, and leaves nothing', async () => {
    const lab = await onlineLab();
    const before = everything(lab.turso.db);
    const found = await tryOut(lab.turso.url, TOKEN);
    expect(found.filter(({ isFine }) => !isFine)).toEqual([]);
    expect(found.length).toBeGreaterThan(9);
    expect(everything(lab.turso.db)).toEqual(before);
    expect(
      lab.turso.db
        .prepare("SELECT name FROM sqlite_master WHERE name = '_lossify_try'")
        .all(),
    ).toEqual([]);
    await lab.close();
  }, 30_000);

  it('says so when foreign keys can not be switched, and when the token is wrong', async () => {
    const lab = await onlineLab({ keepsForeignKeys: true });
    const wrong = (await tryOut(lab.turso.url, TOKEN)).filter(
      ({ isFine }) => !isFine,
    );
    expect(wrong.map(({ what }) => what)).toEqual([
      'Can switch foreign keys off for a migration',
    ]);
    expect(await tryOut(lab.turso.url, 'another-token')).toEqual([
      {
        what: 'Lets Lossify in',
        isFine: false,
        detail: 'the token is refused. Make a new one',
      },
    ]);
    await lab.close();
  }, 30_000);
});
