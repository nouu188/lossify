import type { Because } from '../contracts/problems';
import { AppError } from './app-error';

/** Refuses to add when `total`, counted with the new rows, is more than the club can hold. */
export function assertRoom(total: number, max: number, why: Because): void {
  if (total > max) throw new AppError(409, 'limit/reached', why);
}
