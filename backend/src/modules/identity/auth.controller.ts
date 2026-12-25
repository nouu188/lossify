import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Body$ } from '../../common/zod.pipe';
import { CurrentViewer, Public } from '../../common/request-context';
import type { Viewer } from '../../common/request-context';
import { logSecurity, requestFacts } from '../../common/security-log';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { devLoginSchema, googleLoginSchema } from '../../contracts/api';
import type {
  AuthConfigDto,
  DevLoginInput,
  GoogleLoginInput,
  MeDto,
} from '../../contracts/api';
import { because } from '../../contracts/problems';
import { AppError } from '../../common/app-error';
import { AuthService } from './auth.service';
import type { SignedIn } from './auth.service';
import { SessionsService } from './sessions.service';
import { timingSafeEqual } from 'node:crypto';

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get('config')
  @Public()
  @SkipThrottle()
  config(): AuthConfigDto {
    return {
      googleClientId: this.auth.googleClientId,
      devLogin: this.auth.devLoginEnabled,
      clubSignUp: this.auth.clubSignUp,
      privacyContact: this.auth.privacyContact,
    };
  }

  @Post('google')
  @Public()
  @HttpCode(200)
  async google(
    @Body$(googleLoginSchema) body: GoogleLoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeDto> {
    const signedIn = await this.auth.googleSignIn(body.credential);
    return this.startSession(req, res, signedIn);
  }

  @Post('dev-login')
  @Public()
  @HttpCode(200)
  async devLogin(
    @Body$(devLoginSchema) body: DevLoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeDto> {
    if (!this.auth.devLoginEnabled) {
      throw new AppError(
        404,
        'auth/dev-login-disabled',
        because('sign-in/dev-off'),
      );
    }
    if (!sameText(body.code, this.env.DEV_LOGIN_CODE ?? '')) {
      throw new AppError(
        401,
        'auth/invalid-credential',
        because('sign-in/wrong-code'),
      );
    }
    return this.startSession(req, res, await this.auth.devSignIn(body.email));
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.endCurrent(req);
    this.sessions.clearCookie(res);
    forgetPictures(res);
  }

  @Post('logout-everywhere')
  @HttpCode(204)
  async logoutEverywhere(
    @CurrentViewer() viewer: Viewer,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessions.endAll(viewer.userId);
    this.sessions.clearCookie(res);
    forgetPictures(res);
    logSecurity('signed-out-everywhere', requestFacts(req));
  }

  /** The browser keeps only the new cookie, so the session it came with ends. */
  private async startSession(
    req: Request,
    res: Response,
    { token, me }: SignedIn,
  ): Promise<MeDto> {
    await this.endCurrent(req);
    this.sessions.setCookie(res, token);
    logSecurity('signed-in', { ...requestFacts(req), userId: me.user.id });
    return me;
  }

  private async endCurrent(req: Request): Promise<void> {
    const token = this.sessions.readToken(req);
    if (token) await this.sessions.end(token);
  }
}

/** Backstage pictures are the one thing of the API that a browser keeps. On a shared computer they go with the person. */
const forgetPictures = (res: Response) =>
  res.setHeader('Clear-Site-Data', '"cache"');
