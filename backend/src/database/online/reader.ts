import type { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

type Adapter = Awaited<ReturnType<PrismaBetterSqlite3['connect']>>;
type Query = Parameters<Adapter['queryRaw']>[0];
type Answer = Awaited<ReturnType<Adapter['queryRaw']>>;

/** Rows that are kept, all answers together, and of one answer. */
const ROWS = 20_000;
const ROWS_OF_ONE = 2_000;

/**
 * Reads from the copy, and remembers every answer until something is saved. After a change all open pages ask at the same
 * moment, mostly for the same rows, and the server may have a tenth of a processor for them.
 */
export class Reader {
  private readonly known = new Map<string, Map<string, Promise<Answer>>>();
  private rows = 0;

  constructor(private readonly adapter: Adapter) {}

  queryRaw(query: Query): Promise<Answer> {
    const args = keyOf(query.args);
    if (args === null) return this.adapter.queryRaw(query);
    let same = this.known.get(query.sql);
    if (!same) {
      same = new Map<string, Promise<Answer>>();
      this.known.set(query.sql, same);
    }
    const before = same.get(args);
    if (before) return before;
    // SQLite has answered when this comes back. Whatever is saved later forgets it: see forget().
    const answer = this.adapter.queryRaw(query);
    same.set(args, answer);
    void answer.then(
      ({ rows }) => {
        // Many get the same rows. If Prisma ever changes them, it must not go unseen.
        for (const row of rows) Object.freeze(row);
        if (rows.length > ROWS_OF_ONE) return void same.delete(args);
        this.rows += rows.length + 1;
        if (this.rows > ROWS) this.forget();
      },
      () => same.delete(args),
    );
    return answer;
  }

  /** Right after anything was saved in the copy, before anybody else has a turn. */
  forget(): void {
    this.known.clear();
    this.rows = 0;
  }

  dispose(): Promise<void> {
    this.forget();
    return this.adapter.dispose();
  }
}

/** null: one of them can not be told apart by its text. */
function keyOf(args: readonly unknown[]): string | null {
  for (const arg of args)
    if (arg !== null && typeof arg === 'object') return null;
  return JSON.stringify(args, (_, arg: unknown) =>
    typeof arg === 'bigint' ? `${arg}n` : arg,
  );
}
