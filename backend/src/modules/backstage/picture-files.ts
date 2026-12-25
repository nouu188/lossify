import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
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
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { MINUTE } from '../../contracts/logic';
import { picturesOf } from './pictures-folder';

export type PictureSize = 'picture' | 'small';
const ENDING: Record<PictureSize, string> = {
  picture: '.jpg',
  small: '.small.jpg',
};
/** What this class writes. The clean-up touches nothing else in the folder. */
const OURS =
  /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(\.small)?\.jpg(\.new)?$/;
/** A file is written before its row, so a new one without a row may still get it. */
const YOUNG = 10 * MINUTE;
/** The database is on the same disk and has to be able to save. */
const KEEP_FREE = 1024 ** 3;

/**
 * The pictures, as files beside the database, in `<database file>.pictures`: only the row in the database makes one
 * visible. Their names are made here and never come from a request. They are not in `yarn db:backup`.
 */
@Injectable()
export class PictureFiles implements OnModuleInit {
  private readonly log = new Logger('Backstage');
  readonly dir: string;

  constructor(@Inject(ENV) env: Env) {
    this.dir = picturesOf(env.DATABASE_URL);
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
  }

  async hasRoom(bytes: number): Promise<boolean> {
    const { bavail, bsize } = await statfs(this.dir);
    return bavail * bsize - bytes > KEEP_FREE;
  }

  async write(id: string, files: Record<PictureSize, Buffer>): Promise<void> {
    for (const size of ['picture', 'small'] as const) {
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
    for (const size of ['picture', 'small'] as const)
      await rm(this.path(id, size), { force: true });
  }

  /**
   * Deletes every picture whose row is gone: with its show, its club or its person, or because the server stopped between
   * file and row. So nothing else has to think of the files when it deletes rows. One that cannot be deleted stops no other.
   */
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

  private path(id: string, size: PictureSize): string {
    const name = id + ENDING[size];
    if (!OURS.test(name)) throw new Error('Not an id');
    return join(this.dir, name);
  }
}
