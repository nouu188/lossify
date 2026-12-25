import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Inject,
  Logger,
  Optional,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { LogicError } from '../contracts/logic';
import { ENV, isOnline } from '../config/env';
import type { Env } from '../config/env';
import type { ProblemCode } from '../contracts/api';
import { because } from '../contracts/problems';
import type { Because } from '../contracts/problems';
import { DatabaseUnavailable, away } from '../database/online/unavailable';
import { Prisma } from '../generated/prisma/client';
import { AppError, ProblemExtras } from './app-error';
import { SAFE_METHODS } from './http-middleware';
import { sendProblem, toProblem } from './problem';
import { logSecurity, requestFacts } from './security-log';
import type { SecurityEvent } from './security-log';

interface Mapped {
  status: number;
  code: ProblemCode;
  because: Because;
  extras?: ProblemExtras;
}

/** Worth a line in the security log. An ordinary 401 or 404 is not: it would hide the rest. */
const LOGGED: Partial<Record<ProblemCode, SecurityEvent>> = {
  'auth/invalid-credential': 'sign-in-refused',
  forbidden: 'access-refused',
  'rate-limited': 'rate-limited',
};

/** What multer says when a phone loses its network while it sends a picture. It will try again. */
const BROKEN_OFF = ['Request aborted', 'Request closed'];

/** After a "no" for now. Whoever knows better says it in the extras. */
const TRY_AGAIN_SECONDS = 3;

function mapException(exception: unknown): Mapped {
  if (exception instanceof DatabaseUnavailable)
    return mapException(exception.problem);
  if (exception instanceof AppError) {
    return {
      status: exception.status,
      code: exception.code,
      because: exception.because,
      extras: exception.extras,
    };
  }
  if (exception instanceof LogicError) {
    return {
      status: exception.code === 'section/not-found' ? 404 : 409,
      code: exception.code,
      because: exception.because,
    };
  }
  if (exception instanceof ThrottlerException) {
    return {
      status: 429,
      code: 'rate-limited',
      because: because('too-many-requests'),
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    if (status === 400)
      return {
        status,
        code: 'validation/failed',
        because: because('unreadable'),
      };
    if (status === 401)
      return { status, code: 'auth/required', because: because('sign-in') };
    if (status === 403)
      return {
        status,
        code: 'forbidden',
        because: because('forbidden'),
      };
    // Only a picture gets here, bodyErrors() answers for everything else.
    if (status === 413)
      return {
        status,
        code: 'validation/failed',
        because: because('backstage/not-a-picture'),
      };
    if (status === 404)
      return { status, code: 'not-found', because: because('not-found') };
    return { status, code: 'internal', because: because('internal') };
  }
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    if (exception.code === 'P2002')
      return {
        status: 409,
        code: 'conflict/duplicate',
        because: because('already-exists'),
      };
    if (exception.code === 'P2025' || exception.code === 'P2003') {
      return {
        status: 404,
        code: 'not-found',
        because: because('not-found'),
      };
    }
  }
  if (exception instanceof Error && BROKEN_OFF.includes(exception.message))
    return {
      status: 400,
      code: 'validation/failed',
      because: because('unreadable'),
    };
  return { status: 500, code: 'internal', because: because('internal') };
}

/** Online others can save for so long that a transaction runs out of time. One that never began has saved nothing. */
const withoutTimeouts = (exception: unknown): unknown =>
  exception instanceof Prisma.PrismaClientKnownRequestError &&
  exception.code === 'P2028'
    ? away(!exception.message.includes('Unable to start'))
    : exception;

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  constructor(@Optional() @Inject(ENV) private readonly env?: Env) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const mapped = mapException(
      this.env && isOnline(this.env.DATABASE_URL)
        ? withoutTimeouts(exception)
        : exception,
    );

    if (mapped.code === 'internal') {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
        req.traceId,
      );
    }
    const event = LOGGED[mapped.code];
    if (event) logSecurity(event, requestFacts(req));
    if (res.headersSent) {
      // Already streaming (SSE): nothing more can be sent.
      if (!res.writableEnded) res.end();
      return;
    }
    // Not for ai/limit-reached: those messages come back at midnight, not in a minute.
    // The guard may know a longer wait than a minute.
    if (mapped.code === 'rate-limited' && !res.hasHeader('Retry-After'))
      res.setHeader('Retry-After', '60');
    if (mapped.status === 503)
      res.setHeader(
        'Retry-After',
        mapped.extras?.retryAfter ?? TRY_AGAIN_SECONDS,
      );
    sendProblem(
      res,
      toProblem({
        status: mapped.status,
        code: mapped.code,
        because: mapped.because,
        extras: SAFE_METHODS.has(req.method)
          ? { ...mapped.extras, saved: undefined }
          : mapped.extras,
        instance: req.originalUrl.split('?')[0],
        traceId: req.traceId,
      }),
    );
  }
}
