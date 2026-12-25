import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ThrottlerLimitDetail } from '@nestjs/throttler';
import type { Request } from 'express';
import { because } from '../contracts/problems';
import { AppError } from './app-error';

/** What @SkipThrottle() sets. The library reads it as "skip only the limit with the name default". */
const SKIP = 'THROTTLER:SKIPdefault';
const MINUTE = 60_000;

/** APP_GUARD #2: limits per signed-in person, else per address (an IPv6 home or phone counts as one). */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Request): Promise<string> {
    return req.viewer?.userId ?? (await super.getTracker(req));
  }

  /** @SkipThrottle() means no limit at all, so not one of the shared ones either. */
  protected shouldSkip(ctx: ExecutionContext): Promise<boolean> {
    const skip = this.reflector.getAllAndOverride<boolean | undefined>(SKIP, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    return Promise.resolve(skip ?? false);
  }

  /** The usual answer says "wait a minute", which is not true for a limit per hour. */
  protected throwThrottlingException(
    ctx: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    if (detail.ttl <= MINUTE)
      return super.throwThrottlingException(ctx, detail);
    const minutes = Math.ceil(detail.timeToBlockExpire / 60);
    throw new AppError(
      429,
      'rate-limited',
      because('too-many-tries', { wait: minutes }),
    );
  }
}
