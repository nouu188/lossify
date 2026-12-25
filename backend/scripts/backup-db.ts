import { mkdirSync } from 'node:fs';
import { isOnline, loadEnv } from '../src/config/env';
import { clientFor } from '../src/database/client-for';
import { copyDatabase } from '../src/database/online/move';
import { PrismaClient } from '../src/generated/prisma/client';
import { picturesOf } from '../src/modules/backstage/pictures-folder';
import { say } from './say';

/**
 * Complete copy of the database, safe while the API runs. Copying the .db file by hand is not: the newest changes are still in
 * the -wal file next to it. Of a database online it makes one file, with the pictures in it.
 */
say(async () => {
  const env = loadEnv();
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '-')
    .slice(0, 13); // YYYYMMDD-HHmm
  mkdirSync('backups', { recursive: true });
  const target = `backups/lossify-${stamp}.db`;
  if (isOnline(env.DATABASE_URL)) {
    const { rows, pictures, missing } = await copyDatabase(
      { url: env.DATABASE_URL, token: env.DATABASE_TOKEN },
      { url: `file:${target}`, token: null },
      { inside: true },
    );
    return [
      `Backup written: ${target}`,
      `${rows} rows and ${pictures} backstage pictures are in it${missing > 0 ? `, ${missing} pictures were not there` : ''}.`,
      `To go on with it on a server of your own: yarn db:move --from file:${target} --to file:./prod.db`,
    ].join('\n');
  }
  const prisma = new PrismaClient(clientFor(env).options);
  try {
    await prisma.$executeRawUnsafe(`VACUUM INTO '${target}'`);
  } finally {
    await prisma.$disconnect();
  }
  return [
    `Backup written: ${target}`,
    `Backstage pictures are not in it. To move the server, copy ${picturesOf(env.DATABASE_URL)} as well.`,
  ].join('\n');
});
