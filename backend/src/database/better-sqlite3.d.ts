/** The parts of better-sqlite3 that are used here. The package has no types of its own. */
declare module 'better-sqlite3' {
  namespace Database {
    interface Statement {
      /** It answers with rows. */
      reader: boolean;
      readonly: boolean;
      columns(): { name: string; type: string | null }[];
      raw(): Statement;
      pluck(): Statement;
      all(...args: unknown[]): unknown[];
      get(...args: unknown[]): unknown;
      iterate(...args: unknown[]): Iterable<unknown>;
      run(...args: unknown[]): {
        changes: number | bigint;
        lastInsertRowid: number | bigint;
      };
    }
    interface Database {
      open: boolean;
      inTransaction: boolean;
      prepare(sql: string): Statement;
      exec(sql: string): void;
      pragma(text: string): unknown;
      defaultSafeIntegers(on: boolean): void;
      close(): void;
    }
  }
  const Database: new (
    file: string,
    options?: { timeout?: number; readonly?: boolean },
  ) => Database.Database;
  export = Database;
}
