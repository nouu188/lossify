import {
  BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Request, Response } from 'express';
import { ENV, SESSION_SLIDE_MS } from '../../config/env';
import type { Env } from '../../config/env';
import { DAY } from '../../contracts/logic';
import { DatabaseUnavailable } from '../../database/online/unavailable';
import { PrismaService } from '../../database/prisma.service';
import type { Db } from '../../database/prisma.service';
import type { Session, User } from '../../generated/prisma/client';
import { RealtimeHub } from '../realtime/realtime.hub';

/** However often it is used, a session ends this long after the sign-in. */
export const SESSION_MAX_MS = 180 * DAY;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** Whoever only wants to read something does not wait longer than this for a save. */
const BESIDES_MS = 1_000;
/** Whoever signs out waits this long for it to be saved. */
const END_MS = 3_000;
/** The pauses until it is tried again: the first, and the longest. */
const SAVE_ENDS_MS = [3_000, 60_000];
/** More than people can leave while nothing can be saved. */
const MAX_ENDED = 1_000;

/** Browsers refuse a `__Host-` cookie that another site under the same domain tries to set. */
export const sessionCookieName = (env: Pick<Env, 'COOKIE_SECURE'>): string =>
  env.COOKIE_SECURE ? '__Host-lossify_sid' : 'lossify_sid';

export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/** Opaque, revocable sessions. Only sha256(token) is stored. */
@Injectable()
export class SessionsService implements BeforeApplicationShutdown {
  private readonly log = new Logger('Sessions');
  /** Those whose end is not saved yet. Nobody gets in with one of them. */
  private readonly ended = new Set<string>();
  private timer?: NodeJS.Timeout;
  private pauseMs = SAVE_ENDS_MS[0];

  constructor(
    private readonly prisma: PrismaService,
    private readonly hub: RealtimeHub,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private get ttlMs(): number {
    return this.env.SESSION_TTL_DAYS * DAY;
  }

  /** The session token of this request. cookie-parser turns `j:` values into objects, so anything odd is null. */
  readToken(req: Request): string | null {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const value = cookies?.[sessionCookieName(this.env)];
    return typeof value === 'string' && TOKEN.test(value) ? value : null;
  }

  /** Creates a session row and returns the raw token for the cookie. */
  async create(db: Db, userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await db.session.create({
      data: {
        id: hashToken(token),
        userId,
        expiresAt: new Date(Date.now() + this.ttlMs),
      },
    });
    return token;
  }

  /**
   * Returns the user for a live session. Expired rows are deleted; rows close to expiry slide forward. Neither can fail the
   * request, because reading goes on while nothing can be saved. It is done with the next one.
   */
  async resolve(
    token: string,
  ): Promise<{ user: User; session: Session; slid: boolean } | null> {
    const id = hashToken(token);
    if (this.ended.has(id)) return null;
    const row = await this.prisma.session.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!row) return null;
    const now = Date.now();
    const expiresAt = row.expiresAt.getTime();
    const lastEnd = row.createdAt.getTime() + SESSION_MAX_MS;
    if (Math.min(expiresAt, lastEnd) <= now) {
      await this.besides(this.remove(id));
      return null;
    }
    const { user, ...session } = row;
    const next = Math.min(now + this.ttlMs, lastEnd);
    const slid = expiresAt - now < SESSION_SLIDE_MS && next > expiresAt;
    if (slid) {
      session.expiresAt = new Date(next);
      // updateMany: the person may have logged out in another tab since the row was read.
      await this.besides(
        this.prisma.session.updateMany({
          where: { id },
          data: { expiresAt: session.expiresAt },
        }),
      );
    }
    return { user, session, slid };
  }

  private async besides(work: Promise<unknown>): Promise<void> {
    const done = work.catch((error: unknown) => {
      if (!(error instanceof DatabaseUnavailable))
        this.log.error('A session could not be changed', error);
    });
    await Promise.race([done, sleep(BESIDES_MS, null, { ref: false })]);
  }

  /**
   * Ends one session and its event streams. On a shared computer people must be able to leave, also on a day on which nothing
   * can be saved: then this server remembers it, and saves it as soon as it can.
   */
  async end(token: string): Promise<void> {
    const id = hashToken(token);
    const removed = this.remove(id);
    try {
      const soon = sleep(END_MS, 'not yet', { ref: false });
      if ((await Promise.race([removed, soon])) !== 'not yet') return;
      if (this.ended.size >= MAX_ENDED) return await removed;
    } catch (error) {
      // While it only starts, or another process saves now, the page asks again by itself.
      if (
        !(error instanceof DatabaseUnavailable) ||
        error.problem.because.reason === 'server-waking' ||
        this.ended.size >= MAX_ENDED
      )
        throw error;
    }
    removed.catch(() => {});
    this.ended.add(id);
    this.saveEndsLater();
    this.hub.disconnectSession(id);
  }

  private async remove(id: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id } });
    this.hub.disconnectSession(id);
  }

  /** Until it works, also when nobody asks this server for anything else. */
  private saveEndsLater(): void {
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      void this.saveEnds();
    }, this.pauseMs).unref();
    this.pauseMs = Math.min(this.pauseMs * 2, SAVE_ENDS_MS[1]);
  }

  private async saveEnds(): Promise<void> {
    if (this.ended.size === 0) return;
    const ids = [...this.ended];
    try {
      await this.prisma.session.deleteMany({ where: { id: { in: ids } } });
      for (const id of ids) this.ended.delete(id);
      this.pauseMs = SAVE_ENDS_MS[0];
    } catch (error) {
      if (!(error instanceof DatabaseUnavailable))
        this.log.error('Who has signed out could not be saved', error);
      this.saveEndsLater();
    }
  }

  /** The last chance: with this process goes what it remembers. */
  async beforeApplicationShutdown(): Promise<void> {
    await this.saveEnds();
    clearTimeout(this.timer);
  }

  /** Ends every session of a person and their event streams. */
  async endAll(userId: string): Promise<void> {
    const [sessions] = await this.prisma.$transaction([
      this.prisma.session.findMany({ where: { userId } }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
    for (const { id } of sessions) this.hub.disconnectSession(id);
  }

  setCookie(res: Response, token: string): void {
    res.cookie(
      sessionCookieName(this.env),
      token,
      this.cookieOptions(this.ttlMs),
    );
  }

  clearCookie(res: Response): void {
    res.clearCookie(sessionCookieName(this.env), this.cookieOptions(undefined));
  }

  private cookieOptions(maxAge: number | undefined) {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      path: '/',
      secure: this.env.COOKIE_SECURE,
      ...(maxAge === undefined ? {} : { maxAge }),
    };
  }
}
