import { mkdirSync } from 'node:fs';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { loadEnv } from '../src/config/env';
import { PrismaClient } from '../src/generated/prisma/client';
import { picturesOf } from '../src/modules/backstage/pictures-folder';

// Complete copy of the SQLite database, safe while the API runs. Copying the .db file by hand is not: the newest
// changes are still in the -wal file next to it.
async function main(): Promise<void> {
  // Only this account may read the copy.
  process.umask(0o077);
  const env = loadEnv();
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '-')
    .slice(0, 13); // YYYYMMDD-HHmm
  mkdirSync('backups', { recursive: true });
  const target = `backups/lossify-${stamp}.db`;
  const prisma = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: env.DATABASE_URL }),
  });
  try {
    await prisma.$executeRawUnsafe(`VACUUM INTO '${target}'`);
  } finally {
    await prisma.$disconnect();
  }
  console.log(`Backup written: ${target}`);
  console.log(
    `Backstage pictures are not in it. To move the server, copy ${picturesOf(env.DATABASE_URL)} as well.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
