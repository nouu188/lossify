import type { FieldErrorDto, ProblemCode, ProblemDto } from '../contracts/api';
import { PROBLEM_WORDS } from '../contracts/problem-words';
import { because, inWords, readWhy } from '../contracts/problems';
import type { Because } from '../contracts/problems';

/** Made by fieldError(): a page that is not in English has nothing else to show than the reason. */
export type FieldError = FieldErrorDto & Because;

export interface ProblemExtras {
  errors?: FieldError[];
  current?: unknown;
  existing?: unknown;
  /** 503 for a change: ProblemDto.saved. */
  saved?: ProblemDto['saved'];
  /** Seconds, for the header Retry-After. */
  retryAfter?: number;
}

/** The English sentence for `detail`: logs, tests, clients that know no reasons. People read their own language. */
export const inEnglish = (why: Because): string =>
  inWords(PROBLEM_WORDS, why) ?? why.reason;

/** An expected, user-facing failure. Rendered by ProblemDetailsFilter as application/problem+json. */
export class AppError extends Error {
  readonly detail: string;

  constructor(
    readonly status: number,
    readonly code: ProblemCode,
    readonly because: Because,
    readonly extras: ProblemExtras = {},
  ) {
    const detail = inEnglish(because);
    super(detail);
    this.name = 'AppError';
    this.detail = detail;
  }
}

export function notFound(why: Because = because('not-found')) {
  return new AppError(404, 'not-found', why);
}

export function forbidden(why: Because = because('forbidden')) {
  return new AppError(403, 'forbidden', why);
}

export function staleVersion(
  current: unknown,
  why: Because = because('changed-meanwhile'),
): AppError {
  return new AppError(409, 'conflict/stale-version', why, { current });
}

/** A message of a schema for whoever reads English: a script on the server, the model behind Lossify AI. */
export function englishOf(message: string): string {
  const why = readWhy(message);
  return why ? inEnglish(why) : message;
}

/** What is wrong with one field. `message` is what zod carries: a reason from why(…), or a sentence of zod itself. */
export function fieldError(path: string, message: string): FieldError {
  const why = readWhy(message);
  return why
    ? { path, message: inEnglish(why), ...why }
    : { path, message, reason: 'field/wrong' };
}

export function validation(
  errors: FieldError[],
  code: ProblemCode = 'validation/failed',
): AppError {
  return new AppError(422, code, because('check-fields'), { errors });
}
