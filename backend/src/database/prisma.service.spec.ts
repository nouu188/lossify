import { Logger } from '@nestjs/common';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOKEN, migrated, onlineLab } from '../../test/helpers/online';
import type { Fault } from '../../test/helpers/fake-turso';
import type { Env } from '../config/env';
import { MIGRATIONS } from './online/migrations';
import { OnlineDatabase } from './online/online-database';
import { PrismaService } from './prisma.service';

describe('A server that starts with a database online', () => {
  let lab: Awaited<ReturnType<typeof onlineLab>>;
  let logged: string[];
  const services: PrismaService[] = [];
  beforeAll(() => void migrated(), 60_000);
  beforeEach(() => {
    logged = [];
    for (const how of ['log', 'warn', 'error'] as const) {
      const note = (...said: unknown[]) => void logged.push(String(said[0]));
      jest.spyOn(Logger.prototype, how).mockImplementation(note);
      jest.spyOn(Logger, how).mockImplementation(note);
    }
  });
  afterEach(async () => {
    for (const service of services.splice(0)) await service.$disconnect();
    await lab.close();
    jest.restoreAllMocks();
  });
  const service = (token = TOKEN, migrations = MIGRATIONS) => {
    const made = new PrismaService({
      DATABASE_URL: lab.turso.url,
      DATABASE_TOKEN: token,
    } as Env);
    made.secondMs = 1;
    Object.assign(
      (made.online as OnlineDatabase as unknown as { options: object }).options,
      { patienceMs: 300, migrations },
    );
    services.push(made);
    return made;
  };
  const withOneMore = (sql: string) => {
    const folder = join(lab.dir, 'migrations');
    cpSync(MIGRATIONS, folder, { recursive: true });
    mkdirSync(join(folder, '29990101000000_more'));
    writeFileSync(join(folder, '29990101000000_more/migration.sql'), sql);
    return folder;
  };

  it.each<[string, Fault[]]>([
    ['gives no answer', ['cut-before', 'bad-gateway', 'none', 'cut-before']],
    ['has reached a limit', ['blocked', 'none', 'blocked']],
    ['has too much to do', ['too-many', 'none', 'none', 'busy', 'expired']],
    ['says something that nobody knows', ['odd', 'none', 'odd']],
  ])('goes on trying while it %s', async (_what, faults) => {
    lab = await onlineLab();
    lab.turso.fail(...faults);
    const started = service();
    await started.onModuleInit();
    expect(lab.turso.left()).toBe(0);
    expect(await started.user.count()).toBe(0);
    expect(logged.join()).toMatch(/Trying again in 1 s/);
  });

  it('migrates once, however often the line breaks', async () => {
    lab = await onlineLab();
    const folder = withOneMore('CREATE TABLE "More" ("id" TEXT PRIMARY KEY);');
    // Tables, the copy in two parts, taking over, and then the migration itself.
    const none = ['none', 'none', 'none', 'none'] as const;
    const cut = ['cut-before', 'cut-before', 'cut-before'] as const;
    lab.turso.fail(...none, ...cut, ...none, 'blocked-writes');
    const started = service(TOKEN, folder);
    await started.onModuleInit();
    expect(lab.turso.left()).toBe(0);
    const made = `SELECT (SELECT count(*) FROM sqlite_master WHERE name = 'More') || (SELECT count(*) FROM _prisma_migrations WHERE migration_name = '29990101000000_more')`;
    expect(lab.turso.db.prepare(made).pluck().get()).toBe('11');
  });

  it('ends when a token is wrong or a migration does not fit: only a person can help', async () => {
    lab = await onlineLab();
    await expect(service('another-token').onModuleInit()).rejects.toThrow();
    const folder = withOneMore('ALTER TABLE "Nobody" ADD COLUMN "x" TEXT;');
    await expect(service(TOKEN, folder).onModuleInit()).rejects.toThrow(
      /29990101000000_more does not fit/,
    );
  });
});
