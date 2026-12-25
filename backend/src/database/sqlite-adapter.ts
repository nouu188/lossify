import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

/** SQLite waits for a lock inside this process, so everybody waits with it. */
const BUSY_MS = 2_000;
const ROLLBACK = { sql: 'ROLLBACK', args: [], argTypes: [] };

/**
 * WAL mode: another program that reads the file (a backup, a database browser) neither holds up a save nor
 * breaks it. The mode is stored in the file.
 */
export class SqliteAdapter extends PrismaBetterSqlite3 {
  constructor(url: string) {
    super({ url, timeout: BUSY_MS });
  }

  async connect() {
    const db = await super.connect();
    await db.executeScript('PRAGMA journal_mode = WAL');

    const start = db.startTransaction.bind(db);
    db.startTransaction = async (isolationLevel) => {
      const tx = await start(isolationLevel);
      const run = tx.executeRaw.bind(tx);
      tx.executeRaw = async (query) => {
        try {
          return await run(query);
        } catch (error) {
          // Prisma leaves the transaction open when COMMIT itself fails (a full disk, a lock). From then on nobody
          // could sign in or save, and what looked saved would be gone after a restart.
          if (query.sql === 'COMMIT') await run(ROLLBACK).catch(() => {});
          throw error;
        }
      };
      return tx;
    };
    return db;
  }
}
