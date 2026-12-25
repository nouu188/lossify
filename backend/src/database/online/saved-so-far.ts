import { AsyncLocalStorage } from 'node:async_hooks';
import type { RequestHandler } from 'express';

/** How often the request that runs now has saved something. */
const requests = new AsyncLocalStorage<{ saves: number }>();

/** For every request: whether "nothing was saved" is true for all of it. */
export const countSaves: RequestHandler = (_req, _res, next) =>
  requests.run({ saves: 0 }, next);

export function noteSave(): void {
  const request = requests.getStore();
  if (request) request.saves++;
}

export const hasSaved = (): boolean => (requests.getStore()?.saves ?? 0) > 0;
