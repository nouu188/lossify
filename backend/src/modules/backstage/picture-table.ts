import { PICTURES, SENT } from '../../database/online/own-tables';
import type { OnlineDatabase } from '../../database/online/online-database';
import { PictureStore, SIZES, YOUNG } from './picture-store';
import type { PictureSize } from './picture-store';

/** A picture is half a megabyte: on a slow line longer than any other save. */
const PATIENCE_MS = 15_000;
/** Names in one request. */
const AT_ONCE = 200;

/**
 * The pictures in a table of the online database. This server has no copy of them: it could not keep one, and each picture is
 * one request. What is written here can be written twice, so it needs no guard. Nor does what was sent: twice is a little too
 * much, and stops the pictures a little too early.
 */
export class PictureTable extends PictureStore {
  /** One after the other: on its way, each one is in the memory of this server three times. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly online: OnlineDatabase) {
    super();
  }

  hasRoom(): Promise<boolean> {
    return Promise.resolve(true);
  }

  async write(id: string, files: Record<PictureSize, Buffer>): Promise<void> {
    const work = this.last.then(() =>
      this.online.put(
        SIZES.map((size) => ({
          sql: `INSERT OR REPLACE INTO "${PICTURES}" (id, size, bytes, addedAt) VALUES (?, ?, ?, ?)`,
          args: [id, size, files[size], Date.now()],
        })),
        PATIENCE_MS,
      ),
    );
    this.last = work.catch(() => {});
    await work;
  }

  async read(id: string, size: PictureSize): Promise<Buffer | null> {
    const [{ rows }] = await this.online.ask(
      [
        {
          sql: `SELECT bytes FROM "${PICTURES}" WHERE id = ? AND size = ?`,
          args: [id, size],
        },
      ],
      PATIENCE_MS,
    );
    return rows.length > 0 ? Buffer.from(rows[0][0] as Uint8Array) : null;
  }

  async remove(id: string): Promise<void> {
    await this.delete([id]);
  }

  async sweep(alive: Set<string>, now = Date.now()): Promise<number> {
    const [{ rows }] = await this.online.ask([
      {
        sql: `SELECT id, count(*) FROM "${PICTURES}" WHERE addedAt <= ? GROUP BY id`,
        args: [now - YOUNG],
      },
    ]);
    const gone = rows.filter(([id]) => !alive.has(id as string));
    for (let i = 0; i < gone.length; i += AT_ONCE)
      await this.delete(gone.slice(i, i + AT_ONCE).map(([id]) => id as string));
    return gone.reduce((sum, [, files]) => sum + Number(files), 0);
  }

  async sentIn(month: string): Promise<number> {
    const [{ rows }] = await this.online.ask([
      { sql: `SELECT bytes FROM "${SENT}" WHERE month = ?`, args: [month] },
    ]);
    return rows.length > 0 ? Number(rows[0][0]) : 0;
  }

  async addSent(month: string, bytes: number): Promise<void> {
    await this.online.put([
      {
        sql: `INSERT INTO "${SENT}" (month, bytes) VALUES (?, ?) ON CONFLICT (month) DO UPDATE SET bytes = bytes + excluded.bytes`,
        args: [month, bytes],
      },
    ]);
  }

  /**
   * Never one that people see: the rows online have the last word. What this server knows of them may be old by now, or it was
   * told that a row is not saved and it is.
   */
  private async delete(ids: string[]): Promise<void> {
    await this.online.put([
      {
        sql: `DELETE FROM "${PICTURES}" WHERE id IN (${ids.map(() => '?').join()}) AND id NOT IN (SELECT fileId FROM "BackstagePicture" WHERE bytes > 0)`,
        args: ids,
      },
    ]);
  }
}
