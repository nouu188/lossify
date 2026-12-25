import { execFileSync, fork } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

declare global {
  var standIn: ChildProcess | undefined;
}

// Runs once before the e2e suite (cwd = backend/). Same file as setup-env.ts.
export default async function globalSetup(): Promise<void> {
  const file = process.env.E2E_DB_FILE ?? './test/e2e.db';
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    rmSync(resolve(process.cwd(), file + suffix), { force: true });
  }
  // Backstage pictures of the last run.
  rmSync(resolve(process.cwd(), `${file}.pictures`), {
    force: true,
    recursive: true,
  });
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: 'file:' + file },
    stdio: 'inherit',
  });

  // `yarn test:online`: the same file, but only the stand-in for Turso opens it. A process of its own, as scripts use it too.
  if (process.env.E2E_ONLINE !== 'true') return;
  const standIn = fork(
    'scripts/fake-turso.ts',
    [file, '0', process.env.E2E_TRIP_MS ?? '1'],
    { execArgv: ['--import', 'tsx'], stdio: 'inherit' },
  );
  globalThis.standIn = standIn;
  const [{ url }] = (await once(standIn, 'message')) as [{ url: string }];
  process.env.E2E_ONLINE_URL = url;
}
