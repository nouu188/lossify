import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants';
import type { Request } from 'express';
import { Observable, finalize } from 'rxjs';

/** Requests of one person that run at the same time. */
const AT_ONCE = 4;

interface Turns {
  running: number;
  waiting: (() => void)[];
}

/**
 * Further requests of a person wait for their own earlier ones, so a script that asks for a hundred things at once
 * slows down only itself. Live updates stay open and do not count. An AI answer does while it is being written, and
 * there is one per person.
 */
@Injectable()
export class FairShareInterceptor implements NestInterceptor {
  private readonly people = new Map<string, Turns>();

  async intercept(
    ctx: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const person = ctx.switchToHttp().getRequest<Request>().viewer?.userId;
    if (!person || Reflect.hasMetadata(SSE_METADATA, ctx.getHandler()))
      return next.handle();

    const turns = this.people.get(person) ?? { running: 0, waiting: [] };
    this.people.set(person, turns);
    if (turns.running < AT_ONCE) turns.running++;
    else await new Promise<void>((start) => turns.waiting.push(start));

    const release = () => {
      const start = turns.waiting.shift();
      if (start) start();
      else if (--turns.running === 0) this.people.delete(person);
    };
    // Not at once: SQLite answers without a pause, so the server would never get to read what other people ask.
    return next.handle().pipe(finalize(() => setImmediate(release)));
  }
}
