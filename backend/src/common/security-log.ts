import { Logger } from '@nestjs/common';
import type { Request } from 'express';

export type SecurityEvent =
  | 'signed-in'
  | 'sign-in-refused'
  | 'signed-out-everywhere'
  | 'origin-refused'
  | 'access-refused'
  | 'rate-limited'
  | 'club-started'
  | 'club-deleted'
  | 'member-removed'
  | 'role-changed'
  | 'show-role-changed'
  | 'show-member-removed'
  | 'show-deleted'
  | 'invite-changed'
  | 'picture-deleted';

export interface SecurityFacts {
  userId?: string;
  ip?: string;
  path?: string;
  traceId?: string;
  /** The person or thing that was changed. */
  targetId?: string;
  /** The show it happened in. */
  spaceId?: string;
}

/** Of one kind of event. */
const LINES_PER_MINUTE = 60;
/** Ours are shorter. */
const LONGEST_PATH = 200;
const logger = new Logger('Security');
let minute = 0;
const lines = new Map<SecurityEvent, number>();

/**
 * What an admin needs after an incident: who did what, when. Ids only; never a token, code, email or name.
 * A flood of refused requests must not fill the disk, and must not push out what else happens in that minute,
 * so each kind of event has its own number of lines.
 */
export function logSecurity(event: SecurityEvent, facts: SecurityFacts): void {
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) {
    minute = now;
    lines.clear();
  }
  const line = (lines.get(event) ?? 0) + 1;
  lines.set(event, line);
  if (line > LINES_PER_MINUTE) return;
  logger.log({ event, ...facts });
  if (line === LINES_PER_MINUTE)
    logger.warn(`More of "${event}" this minute is not written.`);
}

export function requestFacts(req: Request): SecurityFacts {
  return {
    userId: req.viewer?.userId,
    ip: req.ip,
    path: withoutSecrets(req.originalUrl),
    traceId: req.traceId,
  };
}

/** Calendar addresses and invite links carry their secret in the path. */
export function withoutSecrets(url: string): string {
  return url
    .split('?')[0]
    .slice(0, LONGEST_PATH)
    .replace(/\/(calendar|join)\/[^/]+/gi, '/$1/[secret]');
}
