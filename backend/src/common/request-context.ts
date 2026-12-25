import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import { CLIENT_ID_HEADER } from '../contracts/constants';
import { because } from '../contracts/problems';
import { AppError } from './app-error';

export interface Viewer {
  userId: string;
  email: string;
  name: string;
  sessionId: string;
}

export interface RequestContext {
  viewer: Viewer;
  clientId?: string;
  traceId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      viewer?: Viewer;
      traceId?: string;
    }
  }
}

export const IS_PUBLIC = 'isPublic';
/** Route needs no session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** The signed-in viewer; 401 when there is none. */
export const CurrentViewer = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Viewer => {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (!req.viewer)
      throw new AppError(401, 'auth/required', because('sign-in'));
    return req.viewer;
  },
);

/** The viewer if signed in, otherwise null. */
export const OptionalViewer = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Viewer | null => {
    return ctx.switchToHttp().getRequest<Request>().viewer ?? null;
  },
);

/** Compared with that of every open stream, so only something that looks like an id is taken. */
const CLIENT_ID = /^[A-Za-z0-9-]{1,64}$/;

function readClientId(req: Request): string | undefined {
  const id = req.header(CLIENT_ID_HEADER);
  return id && CLIENT_ID.test(id) ? id : undefined;
}

/** Viewer + request metadata for services that publish realtime events. */
export const Ctx = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestContext => {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (!req.viewer)
      throw new AppError(401, 'auth/required', because('sign-in'));
    return {
      viewer: req.viewer,
      clientId: readClientId(req),
      traceId: req.traceId ?? '',
    };
  },
);
