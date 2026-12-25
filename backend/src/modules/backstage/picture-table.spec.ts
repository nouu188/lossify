import { Logger } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { migrated, onlineLab } from '../../../test/helpers/online';
import { DatabaseUnavailable } from '../../database/online/unavailable';
import { MINUTE } from '../../contracts/logic';
import { PictureTable } from './picture-table';

describe('PictureTable', () => {
  let lab: Awaited<ReturnType<typeof onlineLab>>;
  let table: PictureTable;
  beforeAll(() => void migrated(), 60_000);
  beforeEach(async () => {
    for (const how of ['log', 'error'] as const)
      jest.spyOn(Logger.prototype, how).mockImplementation();
    lab = await onlineLab();
    const { online } = lab.open({ patienceMs: 3_000 });
    await online.open();
    table = new PictureTable(online);
  });
  afterEach(async () => {
    await lab.close();
    jest.restoreAllMocks();
  });
  const both = () => ({
    picture: randomBytes(500_000),
    small: randomBytes(60_000),
  });
  const ids = () =>
    lab.turso.db
      .prepare('SELECT DISTINCT id FROM _lossify_pictures ORDER BY id')
      .pluck()
      .all();

  it('gives back what was written, byte by byte, with one request each', async () => {
    const [id, files] = [randomUUID(), both()];
    lab.turso.resetCounts();
    await table.write(id, files);
    expect(lab.turso.counts.requests).toBe(1);
    expect(files.picture.equals((await table.read(id, 'picture'))!)).toBe(true);
    expect(files.small.equals((await table.read(id, 'small'))!)).toBe(true);
    expect(await table.read(randomUUID(), 'small')).toBeNull();
    await table.remove(id);
    expect(await table.read(id, 'picture')).toBeNull();
  });

  it('has a picture once, also when the line broke while it was sent', async () => {
    const id = randomUUID();
    lab.turso.fail('cut-after');
    await table.write(id, both());
    expect(ids()).toEqual([id]);
    lab.turso.fail('blocked');
    await expect(table.write(randomUUID(), both())).rejects.toBeInstanceOf(
      DatabaseUnavailable,
    );
    // The next one is not held up by it.
    await table.write(randomUUID(), both());
    expect(ids()).toHaveLength(2);
  });

  it('clears away what has no row, but nothing new', async () => {
    const [alive, dead] = [randomUUID(), randomUUID()];
    const small = { picture: Buffer.from('a'), small: Buffer.from('b') };
    for (const id of [alive, dead]) await table.write(id, small);
    expect(await table.sweep(new Set([alive]))).toBe(0);
    const later = Date.now() + 11 * MINUTE;
    expect(await table.sweep(new Set([alive]), later)).toBe(2);
    expect(ids()).toEqual([alive]);
    for (let i = 0; i < 450; i++) await table.write(randomUUID(), small);
    expect(await table.sweep(new Set([alive]), later + MINUTE)).toBe(900);
    expect(ids()).toEqual([alive]);
  }, 30_000);

  it('removes nothing that has a row online, whatever this server knows', async () => {
    const [alive, gone] = [randomUUID(), randomUUID()];
    const small = { picture: Buffer.from('a'), small: Buffer.from('b') };
    for (const id of [alive, gone]) await table.write(id, small);
    // Another server has saved this one, and marked that one as deleted.
    lab.turso.db.exec(`
      INSERT INTO "Workspace" (id, name, parts, updatedAt) VALUES ('w', 'w', '[]', '2026-01-01T00:00:00.000+00:00');
      INSERT INTO "Space" (id, workspaceId, name, eventAt, updatedAt, cover, lineup) VALUES ('s', 'w', 's', '2026-01-01T00:00:00.000+00:00', '2026-01-01T00:00:00.000+00:00', '{}', '[]');
      INSERT INTO "BackstagePicture" (id, fileId, spaceId, width, height, bytes, takenAt) VALUES
        ('p1', '${alive}', 's', 1, 1, 2, '2026-01-01T00:00:00.000+00:00'),
        ('p2', '${gone}', 's', 1, 1, 0, '2026-01-01T00:00:00.000+00:00');
    `);
    await table.sweep(new Set(), Date.now() + 11 * MINUTE);
    expect(ids()).toEqual([alive]);
    // It was told that the row is not saved, and it is.
    await table.remove(alive);
    expect(ids()).toEqual([alive]);
  });

  it('remembers how much was sent in which month, of all that count', async () => {
    expect(await table.sentIn('2026-12')).toBe(0);
    await table.addSent('2026-12', 5_000_000_000);
    await table.addSent('2026-12', 3);
    await table.addSent('2027-01', 7);
    expect(await table.sentIn('2026-12')).toBe(5_000_000_003);
    expect(await table.sentIn('2027-01')).toBe(7);
  });
});
