import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { because } from '../contracts/problems';
import { AppError } from './app-error';
import { IS_PUBLIC } from './request-context';
import { SessionsService } from '../modules/identity/sessions.service';

/** APP_GUARD #1: resolves the session cookie into req.viewer and enforces sign-in on non-public routes. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const http = ctx.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const token = this.sessions.readToken(req);

    if (token) {
      const resolved = await this.sessions.resolve(token);
      if (resolved) {
        req.viewer = {
          userId: resolved.user.id,
          email: resolved.user.email,
          name: resolved.user.name,
          sessionId: resolved.session.id,
        };
        if (resolved.slid) this.sessions.setCookie(res, token);
      }
    }
    if (req.viewer) return true;

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;
    throw new AppError(
      401,
      token ? 'auth/session-expired' : 'auth/required',
      because('sign-in'),
    );
  }
}
