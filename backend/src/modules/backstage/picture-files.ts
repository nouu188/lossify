import { Logger, OnModuleInit } from '@nestjs/common';
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  statfs,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { PictureStore, SIZES, YOUNG } from './picture-store';
import type { PictureSize } from './picture-store';
import { picturesOf } from './pictures-folder';

const ENDING: Record<PictureSize, string> = {
  picture: '.jpg',
  small: '.small.jpg',
};
/** What this class writes. The clean-up touches nothing else in the folder. */
const OURS =
  /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(\.small)?\.jpg(\.new)?$/;
/** How many bytes were sent in which month. */
const SENT = 'sent.json';
/** The database is on the same disk and has to be able to save. */
const KEEP_FREE = 1024 ** 3;

/** The pictures, as files beside the database, in `<database file>.pictures`. They are not in `yarn db:backup`. */
export class PictureFiles extends PictureStore implements OnModuleInit {
  private readonly log = new Logger('Backstage');
  readonly dir: string;

  constructor(databaseUrl: string) {
    super();
    this.dir = picturesOf(databaseUrl);
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
  }

  async hasRoom(bytes: number): Promise<boolean> {
    const { bavail, bsize } = await statfs(this.dir);
    return bavail * bsize - bytes > KEEP_FREE;
  }

  async write(id: string, files: Record<PictureSize, Buffer>): Promise<void> {
    for (const size of SIZES) {
      const path = this.path(id, size);
      // Never half a picture under the real name.
      await writeFile(`${path}.new`, files[size], { mode: 0o600 });
      await rename(`${path}.new`, path);
    }
  }

  async read(id: string, size: PictureSize): Promise<Buffer | null> {
    try {
      return await readFile(this.path(id, size));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    for (const size of SIZES) await rm(this.path(id, size), { force: true });
  }

  /** One that cannot be deleted stops no other. */
  async sweep(alive: Set<string>, now = Date.now()): Promise<number> {
    let gone = 0;
    for (const name of await readdir(this.dir)) {
      const [, id, , unfinished] = OURS.exec(name) ?? [];
      if (!id || (alive.has(id) && !unfinished)) continue;
      const path = join(this.dir, name);
      try {
        const file = await stat(path);
        if (!file.isFile() || now - file.mtimeMs < YOUNG) continue;
        await rm(path, { force: true });
        gone++;
      } catch (error) {
        this.log.warn(`Could not delete ${name}: ${(error as Error).message}`);
      }
    }
    return gone;
  }

  async sentIn(month: string): Promise<number> {
    return (await this.sent())[month] ?? 0;
  }

  async addSent(month: string, bytes: number): Promise<void> {
    const path = join(this.dir, SENT);
    const sent = await this.sent();
    const all = { ...sent, [month]: (sent[month] ?? 0) + bytes };
    await writeFile(`${path}.new`, JSON.stringify(all), { mode: 0o600 });
    await rename(`${path}.new`, path);
  }

  private async sent(): Promise<Record<string, number>> {
    try {
      const text = await readFile(join(this.dir, SENT), 'utf8');
      return JSON.parse(text) as Record<string, number>;
    } catch {
      return {};
    }
  }

  private path(id: string, size: PictureSize): string {
    const name = id + ENDING[size];
    if (!OURS.test(name)) throw new Error('Not an id');
    return join(this.dir, name);
  }
}
