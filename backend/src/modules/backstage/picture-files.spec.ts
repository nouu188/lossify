import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import * as disk from 'node:fs/promises';
import { join } from 'node:path';
import { envSchema } from '../../config/env';
import { MINUTE } from '../../contracts/logic';
import { PictureFiles } from './picture-files';

jest.mock('node:fs/promises', () => ({
  ...jest.requireActual<typeof disk>('node:fs/promises'),
  statfs: jest.fn(),
}));

describe('PictureFiles', () => {
  let folder: string;
  let files: PictureFiles;
  const both = { picture: Buffer.from('large'), small: Buffer.from('small') };
  /** Written by something that stopped before there was a row, or left over. */
  const put = (name: string, minutesAgo = 11) => {
    const path = join(files.dir, name);
    writeFileSync(path, 'x');
    const then = new Date(Date.now() - minutesAgo * MINUTE);
    utimesSync(path, then, then);
    return name;
  };
  const here = () => readdirSync(files.dir).sort();

  beforeEach(async () => {
    folder = mkdtempSync(join(__dirname, 'files-'));
    const DATABASE_URL = `file:${join(folder, 'club.db')}`;
    files = new PictureFiles({ ...envSchema.parse({}), DATABASE_URL });
    await files.onModuleInit();
  });
  afterEach(() => {
    rmSync(folder, { recursive: true });
    jest.restoreAllMocks();
  });

  it('lie beside the database, for this account only', async () => {
    const id = randomUUID();
    await files.write(id, both);
    expect(files.dir).toBe(join(folder, 'club.db.pictures'));
    expect(statSync(files.dir).mode & 0o777).toBe(0o700);
    expect(here()).toEqual([`${id}.jpg`, `${id}.small.jpg`]);
    for (const name of here())
      expect(statSync(join(files.dir, name)).mode & 0o777).toBe(0o600);
    expect(await files.read(id, 'picture')).toEqual(both.picture);
    expect(await files.read(id, 'small')).toEqual(both.small);

    await files.remove(id);
    expect(here()).toEqual([]);
    expect(await files.read(id, 'picture')).toBeNull();
  });

  it('have no other name than an id', async () => {
    writeFileSync(join(folder, 'secret.jpg'), 'x');
    for (const id of ['../secret', '', 'secret', `${randomUUID()}/../x`]) {
      await expect(files.read(id, 'picture')).rejects.toThrow('Not an id');
      await expect(files.write(id, both)).rejects.toThrow('Not an id');
      await expect(files.remove(id)).rejects.toThrow('Not an id');
    }
    expect(existsSync(join(folder, 'secret.jpg'))).toBe(true);
  });

  it('go when they have no row, except the ones that may still get it', async () => {
    const [alive, dead, young] = [randomUUID(), randomUUID(), randomUUID()];
    const stay = [put(`${alive}.jpg`), put(`${alive}.small.jpg`)];
    stay.push(put(`${young}.jpg`, 9));
    put(`${dead}.jpg`);
    put(`${dead}.small.jpg`);
    // Never finished, also under a name that is alive.
    put(`${alive}.jpg.new`);
    expect(await files.sweep(new Set([alive]))).toBe(3);
    expect(here()).toEqual(stay.sort());
  });

  it('are the only thing that the clean-up touches', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const foreign = ['holiday.jpg', 'notes.txt', `${randomUUID()}.png`];
    for (const name of foreign) put(name);
    const folders = ['backup', 'lost+found', `${randomUUID()}.jpg`];
    for (const name of folders) mkdirSync(join(files.dir, name));
    const later = Date.now() + 60 * MINUTE;
    expect(await files.sweep(new Set(), later)).toBe(0);
    expect(here()).toEqual([...foreign, ...folders].sort());
    expect(readFileSync(join(files.dir, 'notes.txt'), 'utf8')).toBe('x');
    expect(warn).not.toHaveBeenCalled();
  });

  it('leave a gigabyte of the disk to the database', async () => {
    const free = (bavail: number) =>
      jest
        .mocked(disk.statfs)
        .mockResolvedValue({ bavail, bsize: 1024 } as Awaited<
          ReturnType<typeof disk.statfs>
        >);
    free(1024 ** 2 + 1);
    expect(await files.hasRoom(1023)).toBe(true);
    expect(await files.hasRoom(1024)).toBe(false);
  });
});
