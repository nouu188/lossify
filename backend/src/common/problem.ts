import type { Response } from 'express';
import type { ProblemCode, ProblemDto } from '../contracts/api';
import type { Because } from '../contracts/problems';
import { inEnglish } from './app-error';
import type { ProblemExtras } from './app-error';

export const TITLES: Record<ProblemCode, string> = {
  'validation/failed': 'Some details need fixing',
  'auth/required': 'Sign in required',
  'auth/session-expired': 'Your session has ended',
  'auth/invalid-credential': 'Sign-in did not work',
  'auth/dev-login-disabled': 'Developer sign-in is off',
  'origin/forbidden': 'Request blocked',
  forbidden: 'Not allowed',
  'not-found': 'Not found',
  'rate-limited': 'Too many requests',
  'conflict/stale-version': 'Someone else changed this',
  'conflict/duplicate': 'Already exists',
  'song/duplicate': 'Song already proposed',
  'song/already-finalized': 'Song already in the setlist',
  'song/not-finalized': 'Song is not in the setlist',
  'section/duplicate-name': 'Section name already used',
  'section/not-empty': 'Section is not empty',
  'section/not-found': 'Section not found',
  'member/not-in-space': 'Person is not in this show',
  'space/duplicate-name': 'Show name already used',
  'rehearsal/duplicate': 'Rehearsal already exists',
  'poll/closed': 'No time is being chosen any more',
  'poll/time-gone': 'This time is not on the list any more',
  'slot/in-past': 'That time has passed',
  'limit/reached': 'That is as many as fit',
  'workspace/last-admin': 'A club needs at least one admin',
  'workspace/already-in': 'Already in a club',
  'workspace/not-empty': 'Other people are in this club',
  'invite/invalid': 'Invite link not valid',
  'invite/expired': 'Invite link expired',
  'ai/unavailable': 'Lossify AI is off',
  'ai/consent-required': 'Lossify AI needs your agreement',
  'ai/limit-reached': 'No messages left today',
  'ai/busy': 'Lossify AI is still answering',
  'ai/proposal-closed': 'This suggestion is closed',
  internal: 'Something went wrong',
  unavailable: 'Temporarily unavailable',
};

/** Codes whose RFC 9457 type stays "about:blank" (plain HTTP errors). */
const PLAIN: ProblemCode[] = [
  'auth/required',
  'forbidden',
  'not-found',
  'rate-limited',
  'internal',
];

export interface ProblemInit {
  status: number;
  code: ProblemCode;
  /** The page writes the sentence for it. `detail` says the same in English. */
  because: Because;
  instance?: string;
  traceId?: string;
  extras?: ProblemExtras;
}

export function toProblem(init: ProblemInit): ProblemDto {
  return {
    type: PLAIN.includes(init.code)
      ? 'about:blank'
      : `https://lossify.app/problems/${init.code.replaceAll('/', '-')}`,
    title: TITLES[init.code],
    status: init.status,
    code: init.code,
    detail: inEnglish(init.because),
    reason: init.because.reason,
    values: init.because.values,
    // Whoever asks for something endless does not get it back.
    instance: init.instance?.slice(0, 200),
    traceId: init.traceId,
    errors: init.extras?.errors,
    current: init.extras?.current,
    existing: init.extras?.existing,
    saved: init.extras?.saved,
  };
}

export function sendProblem(res: Response, problem: ProblemDto): void {
  res.status(problem.status).type('application/problem+json').json(problem);
}
