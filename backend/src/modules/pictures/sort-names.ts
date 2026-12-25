import { Injectable } from '@nestjs/common';
import { setTimeout as wait } from 'node:timers/promises';
import { DriveApi } from './drive-api';
import { FolderWalk } from './folder-walk';
import type { AlbumFolder } from './folder-walk';

/** Somebody waits in front of a button. */
const NAMES_MS = 20_000;

/** By Drive id. */
type Names = ReadonlyMap<string, string>;

/**
 * What pictures are called in Google Drive, for whoever looks for the originals. Read each time, because Google's terms do
 * not allow a copy. People who ask at the same moment share one reading.
 */
@Injectable()
export class SortNames {
  private readonly asking = new Map<string, Promise<Names | null>>();

  constructor(private readonly drive: DriveApi) {}

  /** null: this server has no key, or Google did not answer in time. */
  of(folders: AlbumFolder[]): Promise<Names | null> {
    if (!this.drive.isOn) return Promise.resolve(null);
    const same = JSON.stringify(folders);
    const running = this.asking.get(same);
    if (running) return running;
    const asked = this.read(folders).finally(() => this.asking.delete(same));
    this.asking.set(same, asked);
    return asked;
  }

  private read(folders: AlbumFolder[]): Promise<Names | null> {
    const until = Date.now() + NAMES_MS;
    const walk = new FolderWalk(folders);
    const names = walk
      .run(this.drive, () => Date.now() < until)
      .then(() =>
        walk.isDone
          ? new Map(walk.files.map(({ driveId, name }) => [driveId, name]))
          : null,
      );
    // Not by ending the call: DriveApi would take that for a silent Google, and leave it alone for everybody.
    return Promise.race([names, wait(NAMES_MS, null, { ref: false })]);
  }
}
