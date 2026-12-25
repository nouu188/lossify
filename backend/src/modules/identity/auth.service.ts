import { Inject, Injectable } from '@nestjs/common';
import { notOver } from '../../common/access.service';
import { AppError, notFound } from '../../common/app-error';
import { invitationsOf } from '../../common/invitations';
import { waitingRequestsOf } from '../../common/join-requests';
import { toMembershipDto } from '../../common/mappers';
import { ENV, isDevLoginAllowed } from '../../config/env';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import type { Db, Tx } from '../../database/prisma.service';
import type { User } from '../../generated/prisma/client';
import type { MeDto, UpdateMeInput, UserDto } from '../../contracts/api';
import { isLanguage } from '../../contracts/language';
import { because } from '../../contracts/problems';
import type { GoogleProfile } from './google-verifier';
import { GoogleVerifier } from './google-verifier';
import { SessionsService } from './sessions.service';

interface SignInProfile {
  googleSub: string | null;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface SignedIn {
  /** Goes into the cookie; only its hash is stored. */
  token: string;
  me: MeDto;
}

export const toUserDto = (u: User): UserDto => ({
  id: u.id,
  name: u.name,
  email: u.email,
  avatarUrl: u.avatarUrl,
  language: isLanguage(u.language) ? u.language : null,
});

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly verifier: GoogleVerifier,
    @Inject(ENV) private readonly env: Env,
  ) {}

  get devLoginEnabled(): boolean {
    return isDevLoginAllowed(this.env);
  }

  get googleClientId(): string | null {
    return this.env.GOOGLE_CLIENT_ID;
  }

  get clubSignUp(): boolean {
    return this.env.CLUB_SIGN_UP === 'open';
  }

  get privacyContact(): string | null {
    return this.env.PRIVACY_CONTACT;
  }

  async googleSignIn(credential: string): Promise<SignedIn> {
    if (!this.env.GOOGLE_CLIENT_ID) throw notFound();
    const profile: GoogleProfile = await this.verifier.verify(credential);
    return this.signIn({
      googleSub: profile.sub,
      email: profile.email.toLowerCase(),
      name: profile.name,
      avatarUrl: profile.picture,
    });
  }

  async devSignIn(email: string): Promise<SignedIn> {
    if (!this.devLoginEnabled)
      throw new AppError(
        404,
        'auth/dev-login-disabled',
        because('sign-in/dev-off'),
      );
    const local = email.split('@')[0];
    return this.signIn({
      googleSub: null,
      email,
      name: local.charAt(0).toUpperCase() + local.slice(1),
      avatarUrl: null,
    });
  }

  /**
   * One transaction: find or create the user, open a session. Clubs that invited the address are in MeDto.invitations;
   * the person joins them with a yes of their own.
   */
  private async signIn(profile: SignInProfile): Promise<SignedIn> {
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      let user = profile.googleSub
        ? await tx.user.findUnique({
            where: { googleSub: profile.googleSub },
          })
        : null;
      if (!user) {
        user = await tx.user.findUnique({ where: { email: profile.email } });
        // An email alone never proves the Google account: refuse rather than attach a different sub.
        if (
          user?.googleSub &&
          profile.googleSub &&
          user.googleSub !== profile.googleSub
        ) {
          throw new AppError(
            401,
            'auth/invalid-credential',
            because('sign-in/other-account'),
          );
        }
      }
      if (!user) {
        user = await tx.user.create({
          data: {
            email: profile.email,
            name: profile.name,
            googleSub: profile.googleSub,
            avatarUrl: profile.avatarUrl,
          },
        });
      }
      const email = await this.newEmail(tx, user, profile.email);
      // Google is the source of truth for name/avatar; dev sign-in only
      // provides a placeholder name, so it must not overwrite real profiles.
      const fromGoogle = profile.googleSub !== null;
      user = await tx.user.update({
        where: { id: user.id },
        data: {
          email,
          ...(fromGoogle
            ? { name: profile.name, avatarUrl: profile.avatarUrl }
            : {}),
          googleSub: user.googleSub ?? profile.googleSub ?? undefined,
          lastLoginAt: now,
        },
      });
      const token = await this.sessions.create(tx, user.id);
      return { token, me: await this.buildMe(tx, user) };
    });
  }

  /**
   * The address of a Google account can change. The clubs of this person get the new one too, except where somebody else,
   * joined or invited, has it. While another account has it, everything stays as it was: that must never keep them out.
   */
  private async newEmail(tx: Tx, user: User, email: string): Promise<string> {
    const taken = await tx.user.count({
      where: { email, id: { not: user.id } },
    });
    if (taken > 0) return user.email;
    await tx.member.updateMany({
      where: {
        userId: user.id,
        email: { not: email },
        workspace: { members: { none: { email } } },
      },
      data: { email },
    });
    return email;
  }

  async me(userId: string): Promise<MeDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    return this.buildMe(this.prisma, user);
  }

  async update(userId: string, { language }: UpdateMeInput): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { language },
    });
  }

  private async buildMe(db: Db, user: User): Promise<MeDto> {
    const rows = await db.member.findMany({
      where: { userId: user.id },
      include: {
        workspace: true,
        spaces: { where: { space: notOver() }, take: 1 },
      },
      orderBy: { joinedAt: 'asc' },
    });
    // The last one opens on a new device: an empty club that was joined later must not hide the show they are in.
    rows.sort((a, b) => a.spaces.length - b.spaces.length);
    return {
      user: toUserDto(user),
      memberships: await Promise.all(
        rows.map((m) => toMembershipDto(db, m, m.workspace)),
      ),
      invitations: await invitationsOf(db, {
        userId: user.id,
        email: user.email,
      }),
      joinRequests: await waitingRequestsOf(db, user.id),
      canStartClub: rows.length === 0 && this.clubSignUp,
    };
  }
}
