import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import { AppError } from '../../common/app-error';
import { bytesSent } from '../../common/bytes-sent';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import type { PicturesPausedDto } from '../../contracts/api';
import { MINUTE } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { PictureStore } from './picture-store';
import type { PictureSize } from './picture-store';

/**
 * From these parts of the month's bytes on, only small pictures go out, which are a ninth of a large one, and then none, in
 * either direction. The rest is for the app itself: a club that uses it every day needs about a fifth.
 */
const LARGE_UNTIL = 0.7;
const ALL_UNTIL = 0.84;
/** Written down once a minute, and not for less than this. */
const NOTE_MS = MINUTE;
const NOTE_BYTES = 1_000_000;
const SOON_MS = 1_000;

interface Month {
  name: string;
  /** What this process had sent when it began to count in it. */
  start: number;
  /** What it has written down since. */
  noted: number;
  /** What is written down of other processes, and of this one before its last start. */
  others?: Promise<number>;
}

/**
 * How many bytes this server sent in this month, for a host that stops everything once too much was sent (SENT_MAX_MB). All of
 * them count: answers, live updates, and what goes to the database online. The pictures stop before that, and the rest of the
 * app goes on. Months are in UTC, as hosts count.
 */
@Injectable()
export class PictureBudget
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly log = new Logger('Backstage');
  private month = beginning(Date.now());
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly store: PictureStore,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    if (this.max === 0) return;
    this.timer = setInterval(() => {
      const month = this.of(Date.now());
      if (unnoted(month) >= NOTE_BYTES) void this.note(month);
    }, NOTE_MS).unref();
  }

  /** For lists. null: everything is sent, or nobody can say so soon. A list must not wait for that. */
  async paused(now = Date.now()): Promise<PicturesPausedDto | null> {
    if (this.max === 0) return null;
    const soon = sleep(SOON_MS, null, { ref: false });
    const what = await Promise.race([this.what(now), soon]).catch(() => null);
    return what && { what, until: nextMonth(now) };
  }

  /** Fails when a picture of this size must not be sent, or taken: it would go on to the database. */
  async assertOpen(size: PictureSize, now = Date.now()): Promise<void> {
    if (this.max === 0) return;
    const what = await this.what(now);
    if (what === 'all' || (what === 'large' && size === 'picture'))
      throw refusal(what, now);
  }

  /** All of them, or none: half a file helps nobody. */
  async assertRoomFor(bytes: number, now = Date.now()): Promise<void> {
    if (this.max === 0) return;
    const what = await this.what(now, bytes);
    if (what) throw refusal((await this.what(now)) ?? 'large', now);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    if (this.max > 0 && unnoted(this.month) > 0) await this.note(this.month);
  }

  private get max(): number {
    return this.env.SENT_MAX_MB * 1_000_000;
  }

  /** `more`: when so much is sent on top. */
  private async what(
    now: number,
    more = 0,
  ): Promise<PicturesPausedDto['what'] | null> {
    const month = this.of(now);
    const sent = (await this.others(month)) + bytesSent() - month.start + more;
    if (sent < LARGE_UNTIL * this.max) return null;
    return sent < ALL_UNTIL * this.max ? 'large' : 'all';
  }

  private of(now: number): Month {
    if (this.month.name !== nameOf(now)) {
      void this.note(this.month);
      this.month = beginning(now);
    }
    return this.month;
  }

  /** Asked once, and again after it failed. */
  private others(month: Month): Promise<number> {
    if (!month.others) {
      const asked = this.store.sentIn(month.name);
      month.others = asked;
      asked.catch(() => (month.others = undefined));
    }
    return month.others;
  }

  private async note(month: Month): Promise<void> {
    const bytes = unnoted(month);
    month.noted += bytes;
    try {
      // First: afterwards it would be in there twice.
      await this.others(month);
      await this.store.addSent(month.name, bytes);
    } catch (error) {
      month.noted -= bytes;
      this.log.warn(
        `Could not note what was sent: ${(error as Error).message}`,
      );
    }
  }
}

const nameOf = (now: number) => new Date(now).toISOString().slice(0, 7);
const beginning = (now: number): Month => ({
  name: nameOf(now),
  start: bytesSent(),
  noted: 0,
});
const unnoted = ({ start, noted }: Month) => bytesSent() - start - noted;

const nextMonth = (now: number): string => {
  const day = new Date(now);
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1))
    .toISOString()
    .slice(0, 10);
};

const refusal = (what: PicturesPausedDto['what'], now: number) => {
  const from = nextMonth(now);
  return new AppError(
    503,
    'unavailable',
    because(what === 'all' ? 'pictures/paused' : 'pictures/large-paused', {
      from,
    }),
    { retryAfter: Math.ceil((Date.parse(from) - now) / 1_000) },
  );
};
