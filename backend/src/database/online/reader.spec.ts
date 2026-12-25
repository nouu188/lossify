import { Reader } from './reader';

type Args = ConstructorParameters<typeof Reader>;
const query = (sql: string, ...args: unknown[]) => ({
  sql,
  args,
  argTypes: [],
});

describe('Reader', () => {
  let rows: unknown[][];
  const queryRaw = jest.fn((asked: { sql: string }) =>
    asked.sql === 'broken'
      ? Promise.reject(new Error('no such table'))
      : Promise.resolve({ columnNames: ['a'], columnTypes: [], rows }),
  );
  let reader: Reader;
  beforeEach(() => {
    rows = [[1]];
    queryRaw.mockClear();
    reader = new Reader({ queryRaw } as unknown as Args[0]);
  });

  it('asks once for the same, until something was saved', async () => {
    const one = query('SELECT ?', 'a');
    const [first, second] = await Promise.all([
      reader.queryRaw(one),
      reader.queryRaw({ ...one }),
    ]);
    expect(second).toBe(first);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    reader.forget();
    rows = [[2]];
    expect((await reader.queryRaw(one)).rows).toEqual([[2]]);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('forgets also what was read a moment before', async () => {
    const early = reader.queryRaw(query('SELECT 1'));
    reader.forget();
    rows = [[2]];
    const late = await reader.queryRaw(query('SELECT 1'));
    expect([(await early).rows, late.rows]).toEqual([[[1]], [[2]]]);
    expect((await reader.queryRaw(query('SELECT 1'))).rows).toEqual([[2]]);
  });

  it('takes nothing for the same that is not', async () => {
    for (const args of [['1'], [1], [1n], [null], [true], [], [1, null]])
      await reader.queryRaw(query('SELECT ?', ...args));
    await reader.queryRaw(query('SELECT ? ', 1));
    expect(queryRaw).toHaveBeenCalledTimes(8);
    for (let i = 0; i < 2; i++)
      await reader.queryRaw(query('SELECT ?', Buffer.from('a')));
    expect(queryRaw).toHaveBeenCalledTimes(10);
  });

  it('lets nobody change what others get as well', async () => {
    const { rows } = await reader.queryRaw(query('SELECT 1'));
    expect(() => (rows[0][0] = 5)).toThrow(TypeError);
  });

  it('keeps no failure, nothing large, and not without end', async () => {
    for (let i = 0; i < 2; i++)
      await expect(reader.queryRaw(query('broken'))).rejects.toThrow('table');
    expect(queryRaw).toHaveBeenCalledTimes(2);
    rows = Array.from({ length: 2_001 }, (_, i) => [i]);
    for (let i = 0; i < 2; i++) await reader.queryRaw(query('large'));
    expect(queryRaw).toHaveBeenCalledTimes(4);
    rows = rows.slice(0, 1_999);
    for (let i = 0; i < 11; i++) await reader.queryRaw(query('page ?', i));
    queryRaw.mockClear();
    await reader.queryRaw(query('page ?', 10));
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });
});
