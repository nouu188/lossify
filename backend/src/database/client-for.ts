import { isOnline } from '../config/env';
import type { Env } from '../config/env';
import type { Prisma } from '../generated/prisma/client';
import { OnlineDatabase } from './online/online-database';
import type { OnlineOptions } from './online/online-database';
import { SqliteAdapter } from './sqlite-adapter';

/** A save online can be sent three times before it is given up, and others wait for it. */
const TRANSACTIONS = { maxWait: 20_000, timeout: 30_000 };

/** What a PrismaClient needs for the database of this server, wherever it is. The scripts use the same. */
export function clientFor(
  env: Pick<Env, 'DATABASE_URL' | 'DATABASE_TOKEN'>,
  options: Pick<OnlineOptions, 'claims'> = {},
): {
  online: OnlineDatabase | null;
  options: Prisma.PrismaClientOptions;
} {
  if (!isOnline(env.DATABASE_URL))
    return {
      online: null,
      options: { adapter: new SqliteAdapter(env.DATABASE_URL) },
    };
  const online = new OnlineDatabase({
    url: env.DATABASE_URL,
    token: env.DATABASE_TOKEN,
    ...options,
  });
  return {
    online,
    options: { adapter: online, transactionOptions: TRANSACTIONS },
  };
}
