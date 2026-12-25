import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

// Runs once before the e2e suite (cwd = backend/). Same file as setup-env.ts.
export default function globalSetup(): void {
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
}
