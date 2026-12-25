import { AppError } from '../../common/app-error';
import { because } from '../../contracts/problems';
import type { Because } from '../../contracts/problems';
import { hasSaved } from './saved-so-far';

/**
 * The database can't be read or can't save right now. It goes through Prisma, which would make an error of its own out of
 * everything with a `code`. ProblemDetailsFilter answers with `problem`.
 */
export class DatabaseUnavailable extends Error {
  readonly problem: AppError;

  /**
   * `isUnclear`: it may be saved all the same. So it is when the same request has saved something before. `cause`: what the
   * database said, only for the log.
   */
  constructor(
    why: (maybeSaved: boolean) => Because,
    isUnclear: boolean,
    cause?: unknown,
  ) {
    const maybeSaved = isUnclear || hasSaved();
    const problem = new AppError(503, 'unavailable', why(maybeSaved), {
      saved: maybeSaved ? 'unknown' : 'no',
    });
    super(problem.message, { cause });
    this.name = 'DatabaseUnavailable';
    this.problem = problem;
  }

  /** Nobody knows whether it is saved. */
  get maybeSaved(): boolean {
    return this.problem.extras.saved === 'unknown';
  }
}

/** Another process saves now, or everything is being fetched again. */
export const waking = (isUnclear = false, cause?: unknown) =>
  new DatabaseUnavailable(() => because('server-waking'), isUnclear, cause);
/** It gives no answer, or one that helps nobody. */
export const away = (isUnclear = false, cause?: unknown) =>
  new DatabaseUnavailable(
    (maybeSaved) => because('database-away', { maybeSaved }),
    isUnclear,
    cause,
  );
/** A limit of the plan is reached. */
export const full = (isUnclear = false, cause?: unknown) =>
  new DatabaseUnavailable(() => because('database-full'), isUnclear, cause);
