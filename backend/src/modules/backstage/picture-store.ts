import { MINUTE } from '../../contracts/logic';

export type PictureSize = 'picture' | 'small';
export const SIZES = ['picture', 'small'] as const;

/** Written before its row, so a new one without a row may still get it. */
export const YOUNG = 10 * MINUTE;

/**
 * Where the pictures themselves are: files beside a database that is a file (picture-files.ts), or a table of one that is
 * online (picture-table.ts). Only the row in BackstagePicture makes one visible. Their names are made here and never come from
 * a request.
 */
export abstract class PictureStore {
  /** Whether the place itself has room. PICTURES_MAX_MB is counted by the rows. */
  abstract hasRoom(bytes: number): Promise<boolean>;
  abstract write(id: string, files: Record<PictureSize, Buffer>): Promise<void>;
  abstract read(id: string, size: PictureSize): Promise<Buffer | null>;
  abstract remove(id: string): Promise<void>;
  /**
   * Deletes every picture whose row is gone: with its show, its club or its person, or because the server stopped between
   * picture and row. So nothing else has to think of the pictures when it deletes rows. Answers how many files went.
   */
  abstract sweep(alive: Set<string>, now?: number): Promise<number>;

  /** Bytes that were sent in this month ("2026-12"), as far as it is noted. */
  abstract sentIn(month: string): Promise<number>;
  /** So many more. */
  abstract addSent(month: string, bytes: number): Promise<void>;
}
