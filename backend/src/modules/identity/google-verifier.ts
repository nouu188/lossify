import { Inject, Injectable } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { AppError } from '../../common/app-error';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { because } from '../../contracts/problems';
import { cleanName } from '../../contracts/logic';

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

/** Verifies a Google Identity Services ID token. Replaced by a fake in e2e tests. */
@Injectable()
export class GoogleVerifier {
  private readonly client = new OAuth2Client();

  constructor(@Inject(ENV) private readonly env: Env) {}

  async verify(credential: string): Promise<GoogleProfile> {
    const fail = () =>
      new AppError(401, 'auth/invalid-credential', because('sign-in/google'));
    let payload;
    try {
      const ticket = await this.client.verifyIdToken({
        idToken: credential,
        audience: this.env.GOOGLE_CLIENT_ID ?? undefined,
      });
      payload = ticket.getPayload();
    } catch {
      throw fail();
    }
    if (!payload?.sub || !payload.email || payload.email_verified !== true)
      throw fail();
    return {
      sub: payload.sub,
      email: payload.email,
      // Google allows names that nobody can see.
      name: cleanName(payload.name ?? '') || payload.email.split('@')[0],
      picture: payload.picture ?? null,
    };
  }
}
